import { ArrowDownRight, ArrowUpRight, Minus } from "@code-proxy/ui/icons";
import { HoverTooltip, NumberFlow } from "@code-proxy/ui";
import { formatDelta, type MonitorDelta } from "../model/monitorDelta";

const TONE_CLASS: Record<MonitorDelta["tone"], string> = {
  good: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  bad: "bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  neutral: "bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]",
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
      <span
        className={`inline-flex h-5 items-center gap-0.5 rounded-full px-2 text-2xs leading-4 font-semibold tabular-nums ${TONE_CLASS[delta.tone]}`}
      >
        <Icon size={12} strokeWidth={2} aria-hidden="true" />
        <NumberFlow effect="fade" value={numericValue} format={() => formatDelta(delta)} />
      </span>
    </HoverTooltip>
  );
}
