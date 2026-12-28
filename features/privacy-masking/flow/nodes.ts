import type { MaskCount } from "@code-proxy/api-client";

export interface FlowNode {
  id: string;
  label: string;
  places: number;
  /** 占这一侧的百分比。 */
  share: number;
  vendor?: string;
  /** 「还有 N 个」：收着的那些，点开是一份列表。 */
  rest?: FlowNode[];
}

/** `rest` 合成的那个节点的 id：不会和真的客户端、渠道重名。 */
export const REST = "\u0000rest";

/**
 * 一侧摆哪几个：按处数从多到少，放不下的收进「还有 N 个」。正在筛选的那个就算排在后面也要露出来，
 * 不然看不出筛的是谁。
 */
export function toNodes(
  items: MaskCount[],
  shown: number,
  label: (item: MaskCount) => string,
  moreLabel: (count: number) => string,
  selected?: string,
): FlowNode[] {
  const total = items.reduce((sum, item) => sum + item.places, 0) || 1;
  const all: FlowNode[] = [...items]
    .sort((a, b) => b.places - a.places)
    .map((item) => ({
      id: item.name,
      label: label(item),
      places: item.places,
      share: (100 * item.places) / total,
      vendor: item.vendor,
    }));
  if (all.length <= shown) return all;
  const visible = all.slice(0, shown - 1);
  const rest = all.slice(shown - 1);
  const picked = selected ? rest.findIndex((node) => node.id === selected) : -1;
  if (picked >= 0) {
    const [node] = rest.splice(picked, 1);
    rest.unshift(...visible.splice(visible.length - 1, 1));
    visible.push(node);
  }
  const places = rest.reduce((sum, node) => sum + node.places, 0);
  return [
    ...visible,
    { id: REST, label: moreLabel(rest.length), places, share: (100 * places) / total, rest },
  ];
}

/** 占比：不到 1% 的写「<1%」，不写成 0%。 */
export const formatShare = (share: number): string =>
  share > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`;
