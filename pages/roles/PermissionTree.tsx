import { useEffect, useMemo, useState } from "react";
import { ChevronRight, FileKey2, Folder, PanelTop } from "@code-proxy/ui/icons";
import { Button, Checkbox, iconHueClass } from "@code-proxy/ui";
import type { MenuIdentity, PermissionIdentity } from "@code-proxy/api-client";

export interface PermissionTreeNode {
  id: string;
  kind: "directory" | "menu" | "button" | "embed" | "link" | "permission";
  label: string;
  description: string;
  /** 给出去的后果，只有高危权限有。 */
  risk?: string;
  permissionCodes: string[];
  children: PermissionTreeNode[];
}

interface BuildPermissionTreeOptions {
  menus: MenuIdentity[];
  permissions: PermissionIdentity[];
  menuLabel: (menu: MenuIdentity) => string;
  permissionLabel: (permission: PermissionIdentity) => string;
  permissionRisk: (permission: PermissionIdentity) => string;
  resourceLabel: (resource: string) => string;
}

export function buildPermissionTree({
  menus,
  permissions,
  menuLabel,
  permissionLabel,
  permissionRisk,
  resourceLabel,
}: BuildPermissionTreeOptions): PermissionTreeNode[] {
  const menuByCode = new Map(menus.map((menu) => [menu.code, menu]));
  const childMenus = new Map<string, MenuIdentity[]>();
  for (const menu of menus) {
    childMenus.set(menu.parent_code, [...(childMenus.get(menu.parent_code) ?? []), menu]);
  }
  for (const children of childMenus.values()) {
    children.sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));
  }

  const permissionsByMenu = new Map<string, PermissionIdentity[]>();
  const unmatched: PermissionIdentity[] = [];
  for (const permission of permissions) {
    if (permission.menu_code && menuByCode.has(permission.menu_code)) {
      permissionsByMenu.set(permission.menu_code, [
        ...(permissionsByMenu.get(permission.menu_code) ?? []),
        permission,
      ]);
    } else {
      unmatched.push(permission);
    }
  }

  const permissionNode = (permission: PermissionIdentity): PermissionTreeNode => ({
    id: `permission:${permission.code}`,
    kind: "permission",
    label: permissionLabel(permission),
    description: permission.code,
    risk: permissionRisk(permission),
    permissionCodes: [permission.code],
    children: [],
  });

  const buildMenuNode = (menu: MenuIdentity): PermissionTreeNode | null => {
    const mapped = permissionsByMenu.get(menu.code) ?? [];
    const direct = mapped.filter((permission) => permission.code === menu.permission_code);
    const actions = mapped
      .filter((permission) => permission.code !== menu.permission_code)
      .map(permissionNode);
    const children = (childMenus.get(menu.code) ?? [])
      .map(buildMenuNode)
      .filter((node): node is PermissionTreeNode => node !== null);
    if (direct.length === 0 && actions.length === 0 && children.length === 0) return null;
    return {
      id: `menu:${menu.code}`,
      kind: menu.type === "directory" ? "directory" : menu.type === "button" ? "button" : "menu",
      label: menuLabel(menu),
      description: menu.path || menu.permission_code || menu.code,
      permissionCodes: direct.map((permission) => permission.code),
      children: [...children, ...actions],
    };
  };

  const roots = (childMenus.get("") ?? [])
    .map(buildMenuNode)
    .filter((node): node is PermissionTreeNode => node !== null);

  const unmatchedByResource = new Map<string, PermissionIdentity[]>();
  for (const permission of unmatched) {
    unmatchedByResource.set(permission.resource, [
      ...(unmatchedByResource.get(permission.resource) ?? []),
      permission,
    ]);
  }
  for (const [resource, resourcePermissions] of unmatchedByResource) {
    roots.push({
      id: `resource:${resource}`,
      kind: "directory",
      label: resourceLabel(resource),
      description: resource,
      permissionCodes: [],
      children: resourcePermissions.map(permissionNode),
    });
  }
  return roots;
}

function collectPermissionCodes(node: PermissionTreeNode): string[] {
  return [node.permissionCodes, ...node.children.map(collectPermissionCodes)].flat();
}

function collectExpandableIds(nodes: PermissionTreeNode[]): string[] {
  return nodes.flatMap((node) => [
    ...(node.children.length > 0 ? [node.id] : []),
    ...collectExpandableIds(node.children),
  ]);
}

interface PermissionTreeProps {
  nodes: PermissionTreeNode[];
  selected: Set<string>;
  disabled?: boolean;
  onChange: (selected: Set<string>) => void;
  expandLabel: string;
  collapseLabel: string;
}

export function PermissionTree({
  nodes,
  selected,
  disabled = false,
  onChange,
  expandLabel,
  collapseLabel,
}: PermissionTreeProps) {
  const expandableIds = useMemo(() => collectExpandableIds(nodes), [nodes]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(expandableIds));

  useEffect(() => {
    setExpanded((current) => new Set([...current, ...expandableIds]));
  }, [expandableIds]);

  const renderNode = (node: PermissionTreeNode, depth: number) => {
    const codes = collectPermissionCodes(node);
    const selectedCount = codes.filter((code) => selected.has(code)).length;
    const checked = codes.length > 0 && selectedCount === codes.length;
    const indeterminate = selectedCount > 0 && !checked;
    const hasChildren = node.children.length > 0;
    const isExpanded = expanded.has(node.id);
    const Icon =
      node.kind === "directory" ? Folder : node.kind === "permission" ? FileKey2 : PanelTop;

    return (
      <li
        key={node.id}
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={hasChildren ? isExpanded : undefined}
      >
        <div
          className="flex min-h-11 items-start gap-2 rounded-lg px-3 py-2 transition-colors hover:bg-sn-hover"
          style={{ paddingLeft: 12 + depth * 24 }}
        >
          <span className="inline-flex h-6 shrink-0 items-center gap-2">
            {hasChildren ? (
              <Button
                size="xs"
                variant="ghost"
                tooltip={isExpanded ? collapseLabel : expandLabel}
                onClick={() => {
                  setExpanded((current) => {
                    const next = new Set(current);
                    if (isExpanded) next.delete(node.id);
                    else next.add(node.id);
                    return next;
                  });
                }}
              >
                <ChevronRight
                  size={16}
                  className={`transition-[rotate] duration-200 ease-sn-strong ${isExpanded ? "rotate-90" : ""}`}
                />
              </Button>
            ) : (
              <span className="h-6 w-6" aria-hidden="true" />
            )}
            <Checkbox
              checked={checked}
              indeterminate={indeterminate}
              disabled={disabled || codes.length === 0}
              aria-label={node.label}
              onCheckedChange={(nextChecked) => {
                const next = new Set(selected);
                for (const code of codes) {
                  if (nextChecked) next.add(code);
                  else next.delete(code);
                }
                onChange(next);
              }}
            />
            <Icon size={16} className={`shrink-0 text-sn-label3 ${iconHueClass(Icon)}`} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm leading-6 font-medium text-sn-label">
              {node.label}
            </span>
            <span className="block truncate font-mono text-xs leading-4 text-sn-label3">{node.description}</span>
            {node.risk ? (
              <span className="mt-0.5 block text-xs leading-4 text-sn-warning">{node.risk}</span>
            ) : null}
          </span>
        </div>
        {hasChildren ? (
          // 收起时留在页面里、只把高度收到 0：下面的行一路滑上来，不会一下跳走。
          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-sn-open motion-reduce:transition-none ${isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`}
          >
            <ul role="group" className="min-h-0 overflow-hidden" inert={!isExpanded}>
              {node.children.map((child) => renderNode(child, depth + 1))}
            </ul>
          </div>
        ) : null}
      </li>
    );
  };

  // 弹窗本身就是一层面板：树直接排在里面，不再套一个描边盒子；行与行靠留白和悬停底色分开。
  return <ul role="tree">{nodes.map((node) => renderNode(node, 0))}</ul>;
}
