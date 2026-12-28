import { ArrowDown, ArrowUp } from "@code-proxy/ui/icons";
import { HoverTooltip, NumberFlow } from "@code-proxy/ui";
import { formatDelta, type MonitorDelta } from "../model/monitorDelta";

const TONE: Record<MonitorDelta["tone"], string> = {
  good: "text-emerald-700 dark:text-emerald-300",
  bad: "text-rose-600 dark:text-rose-300",
  neutral: "text-sn-label3",
};

/** 环比：箭头 + 变化量，颜色按指标的好坏方向（见 monitorDelta）。没有上一周期可比时不出现。 */
export function DeltaText({ delta, hint }: { delta: MonitorDelta; hint: string }) {
  if (delta.noBaseline) return null;
  const Icon = delta.direction === "up" ? ArrowUp : delta.direction === "down" ? ArrowDown : null;
  return (
    <HoverTooltip content={hint}>
      <span
        className={`inline-flex shrink-0 items-center gap-0.5 text-xs leading-4 font-medium tabular-nums ${TONE[delta.tone]}`}
      >
        {Icon ? <Icon size={12} strokeWidth={2.25} aria-hidden="true" /> : null}
        <NumberFlow
          effect="fade"
          value={delta.points ?? delta.ratio ?? 0}
          format={() => formatDelta(delta)}
        />
      </span>
    </HoverTooltip>
  );
}
