import { useTranslation } from "react-i18next";
import { VendorIcon, hasVendorIcon } from "@code-proxy/assets";
import { DropdownMenu } from "@code-proxy/ui";
import { Boxes, MoreHorizontal, TerminalSquare } from "@code-proxy/ui/icons";
import { formatCompact } from "../format";
import { clientMeta } from "../maskKinds";
import { formatShare, type FlowNode } from "./nodes";

export type FlowSide = "client" | "channel";

function Mark({ node, side, size = 18 }: { node: FlowNode; side: FlowSide; size?: number }) {
  const vendor = side === "client" ? clientMeta(node.id).vendor : node.vendor;
  const Fallback = node.rest ? MoreHorizontal : side === "client" ? TerminalSquare : Boxes;
  return vendor && hasVendorIcon(vendor) ? (
    <VendorIcon modelId={vendor} size={size} />
  ) : (
    <Fallback size={size === 18 ? 16 : 14} aria-hidden="true" />
  );
}

/** 流向图两侧的一个节点。点一下按它筛选，再点一下取消；「还有 N 个」点开是其余的列表。 */
export function FlowNodeButton({
  node,
  side,
  selected,
  pickable,
  onPick,
  onHover,
}: {
  node: FlowNode;
  side: FlowSide;
  selected: boolean;
  pickable: boolean;
  onPick: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const face = (
    <>
      <span className="pm-node-mark">
        <Mark node={node} side={side} />
      </span>
      <span className="pm-node-text">
        <span className="pm-node-name">{node.label}</span>
        <span className="pm-node-count">
          {formatCompact(node.places)}
          <i>{formatShare(node.share)}</i>
        </span>
      </span>
    </>
  );
  // 不能点的节点（门户里的上游）也要能指着看它那条线，悬停放在外层。
  return (
    <div
      className="pm-node-slot"
      data-side={side}
      onPointerEnter={(event) => event.pointerType === "mouse" && onHover(node.id)}
      onPointerLeave={() => onHover(null)}
    >
      {node.rest ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="pm-node">
              {face}
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align={side === "client" ? "start" : "end"}
              sideOffset={6}
              className="max-h-72 min-w-56 overflow-y-auto"
            >
              {node.rest.map((item) => (
                <DropdownMenu.Item
                  key={item.id}
                  disabled={!pickable}
                  onSelect={() => onPick(item.id)}
                  className="data-[disabled]:opacity-100"
                >
                  <span className="grid size-4 shrink-0 place-items-center text-sn-label3">
                    <Mark node={item} side={side} size={14} />
                  </span>
                  <span className="min-w-0 max-w-56 flex-1 truncate">{item.label}</span>
                  <span className="text-xs text-sn-label3 tabular-nums">
                    {formatCompact(item.places)}
                  </span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : (
        <button
          type="button"
          className="pm-node"
          disabled={!pickable}
          aria-pressed={pickable ? selected : undefined}
          title={
            pickable ? t(`privacy_masking.flow.filter_${side}`, { name: node.label }) : node.label
          }
          onClick={() => onPick(selected ? "" : node.id)}
        >
          {face}
        </button>
      )}
    </div>
  );
}
