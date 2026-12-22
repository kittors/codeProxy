import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Pencil, Plus, Trash2 } from "@code-proxy/ui/icons";
import {
  identityApi,
  type MenuIdentity,
  type MenuType,
  type MenuWriteBody,
} from "@code-proxy/api-client";
import {
  Button,
  GRID_WIDTH,
  DataGrid,
  GRID_ROW_ACTIONS_COLUMN,
  GridRowActions,
  OverflowTooltip,
  PageHeader,
  StatusTag,
  Tag,
  resolveMenuIcon,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import { useAuth } from "@app/providers/AuthProvider";
import { MenuDeleteConfirm } from "./MenuDeleteConfirm";
import { MenuFormDrawer } from "./MenuFormDrawer";
import { emptyMenuForm, parentPathPrefix, toMenuWriteBody } from "./menuForm";

type DrawerMode = "create" | "edit";

/** Display helper: never collapse real empty metadata to a blank cell without meaning. */
const displayCell = (value: string | null | undefined, fallback = "—") => {
  const text = (value ?? "").trim();
  return text || fallback;
};

/**
 * 多彩风格下按菜单类型叠一层语义色（目录蓝 / 按钮红 / 内嵌绿 / 外链琥珀，普通菜单保持中性）。
 */
const TYPE_TAG_HUE: Partial<Record<MenuType, string>> = {
  directory: "colorful:bg-blue-500/15 colorful:text-blue-600 colorful:dark:text-blue-300",
  button: "colorful:bg-rose-500/15 colorful:text-rose-600 colorful:dark:text-rose-300",
  embed: "colorful:bg-emerald-500/15 colorful:text-emerald-600 colorful:dark:text-emerald-300",
  link: "colorful:bg-amber-500/15 colorful:text-amber-700 colorful:dark:text-amber-300",
};

export function MenuManagementPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { can } = useAuth();
  const canUpdate = can("platform.menus.update");
  const [menus, setMenus] = useState<MenuIdentity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const expansionInitialized = useRef(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>("create");
  const [editing, setEditing] = useState<MenuIdentity | null>(null);
  const [form, setForm] = useState<MenuWriteBody>(emptyMenuForm);
  const [deleteTarget, setDeleteTarget] = useState<MenuIdentity | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setMenus((await identityApi.menus()).items ?? []);
      setLoadError(null);
    } catch (error) {
      // 读不到列表时表格显示出错态和「重试」，而不是一张看起来「没有数据」的空表。
      setLoadError(error instanceof Error ? error.message : "");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const childrenByParent = useMemo(() => {
    const children = new Map<string, MenuIdentity[]>();
    for (const menu of menus) {
      const parent = menu.parent_code ?? "";
      children.set(parent, [...(children.get(parent) ?? []), menu]);
    }
    for (const siblings of children.values()) {
      siblings.sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));
    }
    return children;
  }, [menus]);

  useEffect(() => {
    if (expansionInitialized.current || menus.length === 0) return;
    expansionInitialized.current = true;
    setExpanded(
      new Set(
        menus
          .filter((menu) => (childrenByParent.get(menu.code)?.length ?? 0) > 0)
          .map((menu) => menu.code),
      ),
    );
  }, [childrenByParent, menus]);

  const rows = useMemo(() => {
    const result: Array<MenuIdentity & { depth: number; hasChildren: boolean }> = [];
    const append = (parentCode: string, depth: number) => {
      for (const menu of childrenByParent.get(parentCode) ?? []) {
        const hasChildren = (childrenByParent.get(menu.code)?.length ?? 0) > 0;
        result.push({ ...menu, depth, hasChildren });
        if (hasChildren && expanded.has(menu.code)) append(menu.code, depth + 1);
      }
    };
    append("", 0);
    return result;
  }, [childrenByParent, expanded]);

  const parentOptions = useMemo(
    () => [
      {
        value: "",
        label: t("identity_admin.menu_parent_none"),
        searchText: t("identity_admin.menu_parent_none"),
      },
      ...menus
        .filter((menu) => menu.type === "directory" || menu.type === "menu")
        .filter((menu) => menu.code !== editing?.code)
        .map((menu) => {
          const label = t(menu.label_key, { defaultValue: menu.title || menu.code });
          return {
            value: menu.code,
            label: `${label} (${menu.code})`,
            searchText: `${label} ${menu.code}`,
          };
        }),
    ],
    [editing?.code, menus, t],
  );

  const openCreate = (parentCode = "") => {
    setDrawerMode("create");
    setEditing(null);
    const prefix = parentPathPrefix(menus, parentCode);
    setForm({
      ...emptyMenuForm(),
      parent_code: parentCode,
      // Nested create under a directory defaults to secondary route under parent path.
      path: prefix ? `${prefix}/` : "",
      type: "menu",
      component: "",
    });
    setDrawerOpen(true);
  };

  const openEdit = (menu: MenuIdentity) => {
    setDrawerMode("edit");
    setEditing(menu);
    setForm(toMenuWriteBody(menu));
    setDrawerOpen(true);
  };

  const saveDrawer = async () => {
    if (!canUpdate) return;
    setBusy(true);
    try {
      if (drawerMode === "create") {
        await identityApi.createMenu({
          ...form,
          code: form.code?.trim() || undefined,
        });
        notify({ type: "success", message: t("identity_admin.menu_created") });
      } else if (editing) {
        await identityApi.updateMenu(editing.code, { ...form, version: editing.version });
        notify({ type: "success", message: t("identity_admin.menu_updated") });
      }
      setDrawerOpen(false);
      await load();
    } catch (error) {
      notify({
        type: "error",
        message: error instanceof Error ? error.message : t("identity_admin.operation_failed"),
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !canUpdate) return;
    setBusy(true);
    try {
      await identityApi.deleteMenu(deleteTarget.code, deleteTarget.version);
      notify({ type: "success", message: t("identity_admin.menu_deleted") });
      setDeleteTarget(null);
      await load();
    } catch (error) {
      notify({
        type: "error",
        message: error instanceof Error ? error.message : t("identity_admin.operation_failed"),
      });
    } finally {
      setBusy(false);
    }
  };

  const typeLabel = (type: MenuType) => {
    switch (type) {
      case "directory":
        return t("identity_admin.menu_directory");
      case "menu":
        return t("identity_admin.menu_page");
      case "button":
        return t("identity_admin.menu_button");
      case "embed":
        return t("identity_admin.menu_embed");
      case "link":
        return t("identity_admin.menu_link");
      default:
        return type;
    }
  };

  const columns = useMemo<DataGridColumn<(typeof rows)[number]>[]>(
    () => [
      {
        id: "menu",
        header: t("identity_admin.menu"),
        width: 248,
        minWidth: 180,
        grow: 1.5,
        cell: (menu) => {
          const isExpanded = expanded.has(menu.code);
          const label = t(menu.label_key, { defaultValue: menu.title || menu.code });
          const Icon = resolveMenuIcon(menu.icon);
          return (
            <div
              className="flex min-w-0 items-start gap-2"
              style={{ paddingLeft: menu.depth * 24 }}
            >
              {menu.hasChildren ? (
                <span className="flex h-5 w-6 shrink-0 items-center justify-center">
                  <Button
                    size="xs"
                    variant="ghost"
                    tooltip={
                      isExpanded ? t("identity_admin.tree_collapse") : t("identity_admin.tree_expand")
                    }
                    aria-expanded={isExpanded}
                    onClick={() => {
                      setExpanded((current) => {
                        const next = new Set(current);
                        if (isExpanded) next.delete(menu.code);
                        else next.add(menu.code);
                        return next;
                      });
                    }}
                  >
                    <ChevronRight
                      size={16}
                      className={`transition-[rotate] duration-200 ease-sn-strong ${isExpanded ? "rotate-90" : ""}`}
                    />
                  </Button>
                </span>
              ) : (
                <span className="h-5 w-6 shrink-0" aria-hidden="true" />
              )}
              <span className="inline-flex h-5 shrink-0 items-center text-sn-label3" aria-hidden="true">
                <Icon size={16} />
              </span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate leading-5 font-medium text-sn-label">{label}</span>
                  {menu.badge_content ? (
                    <Tag className="colorful:bg-sky-500/12 colorful:text-sky-700 colorful:dark:bg-sky-400/18 colorful:dark:text-sky-200">
                      {menu.badge_content}
                    </Tag>
                  ) : null}
                </span>
                <span className="block truncate text-xs leading-4 text-sn-label3">{menu.code}</span>
              </span>
            </div>
          );
        },
      },
      {
        id: "type",
        header: t("identity_admin.menu_type"),
        width: 92,
        minWidth: 80,
        cell: (menu) => (
          <Tag className={TYPE_TAG_HUE[menu.type]}>{typeLabel(menu.type)}</Tag>
        ),
      },
      {
        id: "permission",
        header: t("identity_admin.permission_code"),
        width: GRID_WIDTH.badgeStacked,
        minWidth: 116,
        grow: 1,
        cell: (menu) => {
          const text = displayCell(menu.permission_code);
          return (
            <OverflowTooltip content={text} className="block min-w-0">
              <span className="block truncate text-xs text-sn-label2">
                {menu.permission_code?.trim() ? (
                  <span className="font-mono leading-none">{text}</span>
                ) : (
                  text
                )}
              </span>
            </OverflowTooltip>
          );
        },
      },
      {
        id: "route",
        header: t("identity_admin.route_address"),
        width: GRID_WIDTH.badgeStacked,
        minWidth: 116,
        grow: 1,
        cell: (menu) => {
          const pathText = displayCell(menu.path);
          return (
            <div className="min-w-0 text-xs">
              <OverflowTooltip content={pathText} className="block min-w-0">
                <div className="truncate leading-5 text-sn-label2">
                  {menu.path?.trim() ? (
                    <span className="font-mono leading-none">{pathText}</span>
                  ) : (
                    pathText
                  )}
                </div>
              </OverflowTooltip>
              {menu.link_url ? (
                <OverflowTooltip content={menu.link_url} className="block min-w-0">
                  <div className="truncate leading-4 text-sn-label3">
                    <span className="font-mono leading-none">{menu.link_url}</span>
                  </div>
                </OverflowTooltip>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "component",
        header: t("identity_admin.page_component"),
        width: GRID_WIDTH.timestamp,
        minWidth: 124,
        grow: 1,
        cell: (menu) => {
          const text =
            menu.type === "directory"
              ? displayCell(menu.component, "Layout")
              : displayCell(menu.component);
          return (
            <OverflowTooltip content={text} className="block min-w-0">
              <span className="block truncate text-xs text-sn-label2">
                {text !== "—" ? <span className="font-mono leading-none">{text}</span> : text}
              </span>
            </OverflowTooltip>
          );
        },
      },
      {
        id: "status",
        header: t("identity_admin.status"),
        width: 88,
        minWidth: 76,
        cell: (menu) => (
          <StatusTag tone={menu.enabled ? "ok" : "neutral"}>
            {menu.enabled
              ? t("identity_admin.menu_status_enabled")
              : t("identity_admin.menu_status_disabled")}
          </StatusTag>
        ),
      },
      {
        id: "actions",
        header: t("identity_admin.actions"),
        ...GRID_ROW_ACTIONS_COLUMN,
        cell: (menu) => (
          <GridRowActions
            actions={[
              {
                key: "add-child",
                label: t("identity_admin.menu_add_child"),
                icon: <Plus />,
                disabled: !canUpdate || menu.type === "button" || menu.type === "link",
                onClick: () => openCreate(menu.code),
              },
              {
                key: "edit",
                label: t("identity_admin.edit"),
                icon: <Pencil />,
                disabled: !canUpdate,
                onClick: () => openEdit(menu),
              },
              {
                key: "delete",
                label: t("identity_admin.delete"),
                icon: <Trash2 />,
                destructive: true,
                disabled: !canUpdate || menu.system_protected,
                onClick: () => setDeleteTarget(menu),
              },
            ]}
          />
        ),
      },
    ],
    [canUpdate, expanded, t],
  );

  return (
    <section data-page-fill="always" className="flex flex-1 flex-col">
      {/* 不再包一层卡片：外壳内容区就是这一页的面板，标题和表格直接落在上面（同请求日志页）。 */}
      <div className="flex min-h-0 flex-1 flex-col">
        <PageHeader
          title={t("shell.nav_menu_management")}
          description={t("identity_admin.menu_management_description")}
          actions={
            canUpdate ? (
              <Button variant="primary" onClick={() => openCreate("")}>
                <Plus size={16} />
                {t("identity_admin.menu_create")}
              </Button>
            ) : null
          }
        />
        {/* 表格 fill 铺满页面剩余高度、再多就内部滚动：加载、空、行少、行多都是同一个框，分页条和横向滚动条不随行数移动；不设最小高度保底——页面高度被窗口钉死，保底只会在矮窗口下把表格挤出页面（见请求日志页）。 */}
        <div className="flex min-h-0 flex-1 flex-col">
          <DataGrid<(typeof rows)[number]>
            fill
            fitColumns
            id="identity-menus"
            label={t("identity_admin.menu_management_title")}
            rows={rows}
            columns={columns}
            rowKey={(menu) => menu.code}
            loading={loading}
            error={loadError === null ? null : loadError || t("identity_admin.operation_failed")}
            onRetry={() => void load()}
            empty={{ title: t("identity_admin.no_menus") }}
            // 树形菜单：行的先后就是层级关系，列也不让拖乱。
            columnReorder={false}
          />
        </div>
      </div>

      <MenuFormDrawer
        open={drawerOpen}
        mode={drawerMode}
        editing={editing}
        form={form}
        setForm={setForm}
        menus={menus}
        parentOptions={parentOptions}
        busy={busy}
        onSubmit={() => void saveDrawer()}
        onClose={() => setDrawerOpen(false)}
      />

      <MenuDeleteConfirm
        menu={deleteTarget}
        name={
          deleteTarget
            ? t(deleteTarget.label_key, { defaultValue: deleteTarget.title || deleteTarget.code })
            : ""
        }
        typeLabel={deleteTarget ? typeLabel(deleteTarget.type) : ""}
        childCount={deleteTarget ? (childrenByParent.get(deleteTarget.code)?.length ?? 0) : 0}
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </section>
  );
}
