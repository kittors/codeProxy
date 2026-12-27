import type { CSSProperties, FocusEvent, PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "@code-proxy/ui/icons";
import { formatCost, formatCount, formatShare, formatSuccess, momentLabel } from "../model/format";
import {
  axisPercent,
  projectedAllowance,
  type PeriodBlock,
  type TimeAxis,
} from "../model/timeline";
import { TipFacts, type TipRow, type Translate } from "./boardParts";

/** 上下各留一点，用满和没用时线条、圆点都不会被边裁掉。 */
const MARGIN = 9;
const y = (used: number) => 100 - MARGIN - (used * (100 - MARGIN * 2)) / 100;

export function periodSpan(block: PeriodBlock, locale: string): string {
  return `${momentLabel(block.startMs, locale)} – ${momentLabel(block.endMs, locale)}`;
}

export function periodFacts(t: Translate, block: PeriodBlock): TipRow[] {
  const rows: TipRow[] = [];
  if (block.used !== null) {
    rows.push({ label: t("usage_board.used"), value: formatShare(block.used) });
  }
  if (block.usage) {
    const { requests, failures, tokens, cost } = block.usage;
    rows.push(
      { label: t("usage_board.metric.cost"), value: formatCost(cost) },
      { label: t("usage_board.metric.requests"), value: formatCount(requests) },
    );
    if (requests > 0) {
      rows.push({
        label: t("usage_board.success_rate"),
        value: formatSuccess(requests, failures),
      });
    }
    rows.push({ label: t("usage_board.metric.tokens"), value: formatCount(tokens) });
  }
  const whole = projectedAllowance(block);
  if (whole !== null) {
    rows.push({ label: t("usage_board.whole_period"), value: `≈ ${formatCost(whole)}` });
  }
  return rows;
}

/**
 * 时间轴上的一个重置周期：宽是它跑了多久，高是整份额度，里面的曲线是一路用到了多少。
 * 平着走说明那几天没用，早早顶到上边说明额度提前烧完、剩下的日子只能等。
 */
export function PeriodBlockView({
  block,
  axis,
  delayMs,
  accountName,
  onPoint,
  onLeave,
  onOpen,
}: {
  block: PeriodBlock;
  axis: TimeAxis;
  delayMs: number;
  accountName: string;
  onPoint: (anchor: HTMLElement, content: React.ReactNode) => void;
  onLeave: () => void;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  // 只画看得见的那一段：左右超出时间轴的部分从 viewBox 上切掉，文字才能贴着可见的左边放。
  const from = Math.max(block.startMs, axis.startMs);
  const to = Math.min(block.endMs, axis.endMs);
  if (to <= from) return null;
  const span = block.endMs - block.startMs;
  const cutLeft = ((from - block.startMs) / span) * 100;
  const visible = ((to - from) / span) * 100;
  const left = axisPercent(axis, from);
  const width = axisPercent(axis, to) - left;

  const line = block.curve.map((p) => `${(p.x * 100).toFixed(2)},${y(p.y).toFixed(2)}`);
  const last = block.curve.at(-1);
  const area = last ? `M${line[0]} L${line.slice(1).join(" ")} V100 H0 Z` : "";
  const nowX = last && block.running ? ((last.x * 100 - cutLeft) / visible) * 100 : null;

  const title = periodSpan(block, i18n.language);
  const facts = periodFacts(t, block);
  const note = block.early
    ? t("usage_board.early_note", { due: momentLabel(block.dueMs, i18n.language) })
    : block.running
      ? t("usage_board.running_note", { due: momentLabel(block.dueMs, i18n.language) })
      : block.used === null
        ? t("usage_board.untracked_note")
        : undefined;
  const point = (event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) =>
    onPoint(event.currentTarget, <TipFacts title={title} rows={facts} note={note} />);

  return (
    <button
      type="button"
      className="ub-period"
      data-testid="usage-period"
      data-running={block.running || undefined}
      data-tone={block.running ? block.tone : undefined}
      data-untracked={block.used === null || undefined}
      data-cut-left={cutLeft > 0 || undefined}
      data-cut-right={block.endMs > axis.endMs || undefined}
      style={
        {
          left: `${left}%`,
          width: `${width}%`,
          "--ub-delay": `${delayMs}ms`,
          "--ub-now": nowX === null ? "100%" : `${nowX}%`,
        } as CSSProperties
      }
      aria-label={[accountName, title, ...facts.map((f) => `${f.label} ${f.value}`)].join(", ")}
      onPointerEnter={point}
      onPointerLeave={onLeave}
      onFocus={point}
      onBlur={onLeave}
      onClick={onOpen}
    >
      {last ? (
        <svg
          aria-hidden="true"
          className="ub-period-curve"
          viewBox={`${cutLeft} 0 ${visible} 100`}
          preserveAspectRatio="none"
        >
          <path d={area} className="ub-period-area" />
          <polyline
            points={line.join(" ")}
            className="ub-period-line"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}
      <span className="ub-period-text" aria-hidden="true">
        <span className="ub-period-share">
          {block.used === null
            ? block.usage
              ? formatCost(block.usage.cost)
              : null
            : formatShare(block.used)}
        </span>
        {block.used !== null && block.usage ? (
          <span className="ub-period-cost">{formatCost(block.usage.cost)}</span>
        ) : null}
      </span>
      {block.early ? (
        <span className="ub-period-early" aria-hidden="true">
          <RotateCcw size={12} />
        </span>
      ) : null}
      {nowX !== null && last && nowX > 0 && nowX < 100 ? (
        <span
          className="ub-period-now"
          aria-hidden="true"
          style={{ left: `${nowX}%`, top: `${y(last.y)}%` }}
        />
      ) : null}
    </button>
  );
}
