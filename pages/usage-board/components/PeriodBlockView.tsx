import { Fragment, type CSSProperties, type FocusEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "@code-proxy/ui/icons";
import {
  formatCell,
  formatCost,
  formatCount,
  formatShare,
  formatSuccess,
  momentLabel,
} from "../model/format";
import {
  axisPercent,
  projectedAllowance,
  type PeriodBlock,
  type TimeAxis,
} from "../model/timeline";
import { TipFacts, type TipRow, type Translate } from "./boardParts";

/** 今天的线：画在所有周期上面，圆点再压在线上，见 usage-board.css 的层级。 */
export function TodayLine({ axis }: { axis: TimeAxis }) {
  return (
    <span
      aria-hidden="true"
      className="ub-today"
      style={{ left: `${axisPercent(axis, axis.nowMs)}%` }}
    />
  );
}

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
 * 看 90 天时一行有十几格，每格都画曲线就糊成一片：窄格子改成一块颜色，深浅是用了几成，见 periods.css。
 */
export function PeriodBlockView({
  block,
  axis,
  delayMs,
  accountName,
  selected,
  onPoint,
  onLeave,
  onOpen,
}: {
  block: PeriodBlock;
  axis: TimeAxis;
  /** 进场时排在第几拍；null 是不要进场动画（几百个周期一起动会卡）。 */
  delayMs: number | null;
  accountName: string;
  /** 只在能选中某个周期的地方传。 */
  selected?: boolean;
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

  const cost = block.usage?.cost ?? 0;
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
    <Fragment>
      <button
        type="button"
        className="ub-period"
        data-testid="usage-period"
        data-running={block.running || undefined}
        data-tone={block.running ? block.tone : undefined}
        data-untracked={block.used === null || undefined}
        data-zero={block.used === 0 || undefined}
        data-early={block.early || undefined}
        data-idle={cost <= 0 || undefined}
        data-cut-left={cutLeft > 0 || undefined}
        data-cut-right={block.endMs > axis.endMs || undefined}
        data-still={delayMs === null || undefined}
        aria-pressed={selected}
        style={
          {
            left: `${left}%`,
            width: `${width}%`,
            "--ub-delay": `${delayMs ?? 0}ms`,
            "--ub-used": (block.used ?? 0) / 100,
            "--ub-now": nowX === null ? "100%" : `${nowX}%`,
            // 数字写在今天那根线的哪一边，看哪边宽；两边都放不下就不写，不让线从数字中间穿过去。
            ...(nowX === null
              ? null
              : nowX < 50
                ? { "--ub-text": `calc(${nowX}% + 0.5rem)` }
                : { "--ub-text-end": `calc(${100 - nowX}% + 0.5rem)` }),
          } as CSSProperties
        }
        aria-label={[accountName, title, ...facts.map((f) => `${f.label} ${f.value}`)].join(", ")}
        onPointerEnter={point}
        onPointerLeave={onLeave}
        onFocus={point}
        onBlur={onLeave}
        onClick={onOpen}
      >
        <span className="ub-period-fill" aria-hidden="true">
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
        </span>
        <span className="ub-period-text" aria-hidden="true">
          {block.used === null ? (
            cost > 0 ? (
              <CellCost className="ub-period-share" cost={cost} />
            ) : null
          ) : (
            <span className="ub-period-share ub-fit">
              <span>{formatShare(block.used)}</span>
            </span>
          )}
          {block.used !== null && cost > 0 ? (
            <CellCost className="ub-period-cost" cost={cost} />
          ) : null}
        </span>
        {block.early ? (
          <span className="ub-period-early" aria-hidden="true">
            <RotateCcw size={12} />
          </span>
        ) : null}
      </button>
      {nowX !== null && last && nowX > 0 && nowX < 100 ? (
        // 圆点要压在今天的线上面，不能放进格子里；外面这层和格子一样宽，格子窄到不画曲线时它跟着收起。
        <span
          className="ub-period-over"
          aria-hidden="true"
          style={{ left: `${left}%`, width: `${width}%` }}
        >
          <span
            className="ub-period-now"
            data-tone={block.tone}
            data-still={delayMs === null || undefined}
            style={
              {
                left: `${nowX}%`,
                "--ub-y": y(last.y) / 100,
                "--ub-delay": `${delayMs ?? 0}ms`,
              } as CSSProperties
            }
          />
        </span>
      ) : null}
    </Fragment>
  );
}

/** 格子里的费用：宽格子写全，窄格子写「$1.5K」；还放不下就不写，准确的数在悬停提示里。 */
function CellCost({ className, cost }: { className: string; cost: number }) {
  return (
    <span className={`${className} ub-fit`}>
      <span className="ub-cost-full">{formatCost(cost)}</span>
      <span className="ub-cost-short">{formatCell("cost", cost)}</span>
    </span>
  );
}
