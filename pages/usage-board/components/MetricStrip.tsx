import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { NumberFlow } from "@code-proxy/ui";
import { formatPercent } from "@code-proxy/domain";
import { MetricIcon } from "@features/monitor-widgets/monitorVisuals";
import { BOARD_METRICS, type BoardMetric, type MetricSummary } from "../model/board";
import { formatMetric } from "../model/format";
import { METRIC_LOOK, hueStyle, metricHue } from "./boardParts";

/**
 * 四个总数，同时也是下面图表看哪个指标的开关：点哪个，柱子和格子就换成哪个。
 * 每格带一排小柱，不切过去也看得到另外三个指标这段时间的起伏。
 */
export function MetricStrip({
  summaries,
  metric,
  onMetric,
  successRate,
  isDark,
}: {
  summaries: Record<BoardMetric, MetricSummary>;
  metric: BoardMetric;
  onMetric: (metric: BoardMetric) => void;
  successRate: number | null;
  isDark: boolean;
}) {
  const { t } = useTranslation();
  const buttons = useRef<Partial<Record<BoardMetric, HTMLButtonElement | null>>>({});
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = BOARD_METRICS.indexOf(metric);
    const next = BOARD_METRICS[(at + step + BOARD_METRICS.length) % BOARD_METRICS.length];
    onMetric(next);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("usage_board.metric_aria")}
      className="ub-metrics"
      onKeyDown={onKeyDown}
    >
      {BOARD_METRICS.map((key) => {
        const summary = summaries[key];
        const selected = key === metric;
        const look = METRIC_LOOK[key];
        const hints = [
          summary.today === null
            ? null
            : t("usage_board.today_value", { value: formatMetric(key, summary.today) }),
          key === "requests" && successRate !== null
            ? t("usage_board.success_value", {
                value: formatPercent(successRate, { digits: 1, trimTrailingZero: true }),
              })
            : key !== "share" && summary.dailyAverage !== null
              ? t("usage_board.average_value", { value: formatMetric(key, summary.dailyAverage) })
              : null,
        ].filter(Boolean);
        return (
          <button
            key={key}
            ref={(node) => {
              buttons.current[key] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            className="ub-metric"
            style={hueStyle(metricHue(key, isDark))}
            onClick={() => onMetric(key)}
          >
            <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-sn-label2">
              <MetricIcon icon={look.icon} hue={look.hue} />
              <span className="truncate">{t(`usage_board.summary.${key}`)}</span>
            </span>
            <span className="mt-2 flex min-w-0 items-end justify-between gap-3">
              <span className="min-w-0 text-2xl leading-7 font-semibold tracking-tight text-sn-label tabular-nums">
                {summary.value === null ? (
                  <span className="text-sm font-normal text-sn-label3">
                    {t("usage_board.no_reading")}
                  </span>
                ) : (
                  <NumberFlow value={summary.value} format={(value) => formatMetric(key, value)} />
                )}
              </span>
              <MiniBars values={summary.series} />
            </span>
            <span className="mt-1 flex min-h-4 flex-wrap gap-x-3 text-xs leading-4 text-sn-label3 tabular-nums">
              {hints.map((hint) => (
                <span key={hint}>{hint}</span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 小柱最多画最近 30 天：再多就细得看不出高低了。 */
function MiniBars({ values }: { values: Array<number | null> }) {
  const shown = values.slice(-30);
  const max = Math.max(...shown.map((value) => value ?? 0), 0);
  return (
    <span aria-hidden="true" className="ub-mini">
      {shown.map((value, index) => (
        <span
          key={index}
          data-last={index === shown.length - 1 || undefined}
          style={{ "--h": max > 0 ? (value ?? 0) / max : 0 } as CSSProperties}
        />
      ))}
    </span>
  );
}
