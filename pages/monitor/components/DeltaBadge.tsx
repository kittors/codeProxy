import { ArrowDownRight, ArrowUpRight, Minus } from "@code-proxy/ui/icons";
import { HoverTooltip, NumberFlow, Tag } from "@code-proxy/ui";
import { formatDelta, type MonitorDelta } from "../model/monitorDelta";

const DELTA_TONE: Record<MonitorDelta["tone"], "ok" | "bad" | "neutral"> = {
  good: "ok",
  bad: "bad",
  neutral: "neutral",
};

/** 环比小胶囊：箭头 + 变化量，颜色按指标的好坏方向（见 monitorDelta）。 */
export function DeltaBadge({ delta, hint }: { delta: MonitorDelta; hint: string }) {
  if (delta.noBaseline) {
    return null;
  }
  const Icon =
    delta.direction === "up" ? ArrowUpRight : delta.direction === "down" ? ArrowDownRight : Minus;
  const numericValue = delta.points ?? delta.ratio ?? 0;
  return (
    <HoverTooltip content={hint}>
      <Tag tone={DELTA_TONE[delta.tone]} className="gap-0.5 text-2xs font-semibold">
        <Icon size={12} strokeWidth={2} aria-hidden="true" />
        <NumberFlow effect="fade" value={numericValue} format={() => formatDelta(delta)} />
      </Tag>
    </HoverTooltip>
  );
}
