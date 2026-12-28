import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { vendorBrand } from "@code-proxy/assets";
import type { MaskSummary } from "@code-proxy/api-client";
import { ShieldCheck } from "@code-proxy/ui/icons";
import { useKindLabel } from "../KindChip";
import { CATEGORY_STYLE, clientMeta, maskCategory, type MaskCategory } from "../maskKinds";
import type { FlowFocus, FlowScene, FlowToken, Rgb } from "./engine";
import { FlowNodeButton, type FlowSide } from "./FlowNodeButton";
import { REST, toNodes, type FlowNode } from "./nodes";
import { useFlowCanvas } from "./useFlowCanvas";
import "../masking.css";
import "./masking-flow.css";

/** 横排时一行的高度、一侧最多几个；竖排（手机）时一侧几列、画布多高。 */
const ROW = 50;
const ROWS = 5;
const COLUMNS = 4;
const TALL = 232;
/** 整张图比这窄就竖着排。 */
const NARROW = 560;

const hexToRgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** 标签上的字最多这么长：再长就盖住旁边的带子。 */
const TOKEN_CHARS = 9;
const clip = (text: string) =>
  text.length > TOKEN_CHARS ? `${text.slice(0, TOKEN_CHARS - 1)}…` : text;

/** 路上走的是哪些标签：每种类型一个，开头几个字符认得出来的写成「sk-…」，认不出的写类型名。 */
function toTokens(summary: MaskSummary, kindLabel: (kind: string) => string): FlowToken[] {
  return summary.kinds
    .filter((kind) => kind.places > 0)
    .map((kind) => {
      const head = summary.values.find((value) => value.kind === kind.kind)?.head ?? "";
      const category = maskCategory(kind.kind);
      return {
        text: head.length > 1 ? `${head}…` : clip(kindLabel(kind.kind)),
        color: hexToRgb(CATEGORY_STYLE[category].stroke),
        category,
        weight: kind.places,
      };
    });
}

/** 黑白的 logo（OpenCode、Grok……）用青色，别让带子变成一道灰；收在一起的那些用石板蓝。 */
const MONO: [Rgb, Rgb] = [hexToRgb("#22b0c8"), hexToRgb("#3fc3da")];
const REST_TINT: [Rgb, Rgb] = [hexToRgb("#7c93c4"), hexToRgb("#7f97d2")];

/** 带子的颜色跟着图标：一眼看得出哪条是谁的。 */
function tintOf(node: FlowNode, side: FlowSide): [Rgb, Rgb] {
  if (node.rest) return REST_TINT;
  // Codex 的 logo 归在 OpenAI 名下，颜色用它自己的蓝紫。
  const vendor =
    node.id === "codex" ? "codex" : side === "client" ? clientMeta(node.id).vendor : node.vendor;
  const brand = vendor ? vendorBrand(vendor) : null;
  if (!brand || /^#(?:[0-3][0-9a-f]){3}$/i.test(brand.color)) return MONO;
  return [hexToRgb(brand.color), hexToRgb(brand.colorDark)];
}

/**
 * 流向图：客户端发出的值从左边走来，穿过中间那条磨砂玻璃就只剩一排圆点，再去右边的上游。带子的
 * 粗细是多少、颜色是谁，标签上的颜色是类别。指着一个节点只看它那条线，点一下按它筛选下面的
 * 记录；点玻璃看脱敏怎么做的。
 */
export function MaskingFlow({
  summary,
  selectedClient,
  selectedChannel,
  category,
  onSelect,
  channelsSelectable = true,
  explaining,
  onExplain,
}: {
  summary: MaskSummary;
  selectedClient?: string;
  selectedChannel?: string;
  /** 只看这一类：别的标签淡下去。 */
  category: MaskCategory | null;
  onSelect: (side: FlowSide, id: string) => void;
  /** false：右边的节点只显示、不能点（门户里是上游厂商，不是渠道）。 */
  channelsSelectable?: boolean;
  explaining: boolean;
  onExplain: () => void;
}) {
  const { t } = useTranslation();
  const kindLabel = useKindLabel();
  const figure = useRef<HTMLElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<{ side: FlowSide; id: string } | null>(null);

  useLayoutEffect(() => {
    const element = figure.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const vertical = width > 0 && width < NARROW;
  const shown = vertical ? COLUMNS : ROWS;
  const more = (count: number) => t("privacy_masking.flow.more", { count });
  const clients = toNodes(
    summary.clients,
    shown,
    (item) => clientMeta(item.name).label ?? t("privacy_masking.client.other"),
    more,
    selectedClient,
  );
  const channels = toNodes(summary.channels, shown, (item) => item.name, more, selectedChannel);
  const height = vertical ? TALL : Math.max(clients.length, channels.length, 4) * ROW;

  const spots = (nodes: FlowNode[], side: FlowSide) => {
    const step = vertical ? width / nodes.length : ROW;
    const lead = vertical ? 0 : (height - nodes.length * ROW) / 2;
    return nodes.map((node, index) => ({
      id: node.id,
      weight: node.places,
      at: lead + (index + 0.5) * step,
      tint: tintOf(node, side),
    }));
  };
  const scene: FlowScene = {
    vertical,
    inputs: spots(clients, "client"),
    outputs: spots(channels, "channel"),
    tokens: toTokens(summary, kindLabel),
  };
  const pointed = (side: FlowSide, selected?: string) =>
    hover?.side === side ? hover.id : selected || null;
  const focus: FlowFocus = {
    input: pointed("client", selectedClient),
    output: pointed("channel", selectedChannel),
    category,
  };

  useFlowCanvas(canvas, scene, focus);

  const column = (nodes: FlowNode[], side: FlowSide) => {
    const selected = side === "client" ? selectedClient : selectedChannel;
    return (
      <div
        className="pm-flow-side"
        data-side={side}
        style={{ "--n": nodes.length } as CSSProperties}
      >
        {nodes.map((node) => (
          <FlowNodeButton
            key={node.id}
            node={node}
            side={side}
            selected={!!selected && selected === node.id}
            pickable={side === "client" || channelsSelectable}
            onPick={(id) => onSelect(side, id === REST ? "" : id)}
            onHover={(id) => setHover(id === null ? null : { side, id })}
          />
        ))}
      </div>
    );
  };

  return (
    <figure ref={figure} className="pm-flow" data-vertical={vertical ? "" : undefined}>
      {column(clients, "client")}
      <div className="pm-flow-stage" style={{ height }}>
        <canvas ref={canvas} aria-hidden="true" />
        <button
          type="button"
          className="pm-glass"
          aria-expanded={explaining}
          aria-label={t("privacy_masking.explain.title")}
          data-tip={vertical ? undefined : t("privacy_masking.explain.title")}
          onClick={onExplain}
        >
          <ShieldCheck size={20} aria-hidden="true" />
          {vertical ? <span aria-hidden="true">{t("privacy_masking.flow.swap")}</span> : null}
        </button>
      </div>
      {column(channels, "channel")}
      <figcaption className="sr-only">{t("privacy_masking.flow.caption")}</figcaption>
    </figure>
  );
}
