import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { AnimatedNumber } from "@code-proxy/ui";
import { MetricIcon } from "@features/monitor-widgets/monitorVisuals";
import type { TrendView } from "../charts/trafficTrendOption";
import { DeltaText } from "./DeltaText";
import { MonitorSparkline } from "./MonitorSparkline";
import type { TrendMetric } from "./useTrendMetrics";

/**
 * 六个总数，同时也是下面趋势图看哪个指标的开关。每格自带一条迷你趋势，不切过去也看得到
 * 另外几个指标这段时间的起伏。
 */
export function MetricStrip({
  metrics,
  active,
  onChange,
}: {
  metrics: readonly TrendMetric[];
  active: TrendView;
  onChange: (view: TrendView) => void;
}) {
  const { t } = useTranslation();
  const buttons = useRef<Partial<Record<TrendView, HTMLButtonElement | null>>>({});
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const usable = metrics.filter((metric) => !metric.unavailable);
    const at = usable.findIndex((metric) => metric.key === active);
    const next = usable[(at + step + usable.length) % usable.length];
    if (!next) return;
    onChange(next.key);
    buttons.current[next.key]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("monitor_center.trend.view_label")}
      className="mc-metrics"
      onKeyDown={onKeyDown}
    >
      {metrics.map((metric) => {
        const selected = metric.key === active;
        return (
          <button
            key={metric.key}
            ref={(node) => {
              buttons.current[metric.key] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={Boolean(metric.unavailable)}
            tabIndex={selected ? 0 : -1}
            className="mc-metric"
            style={{ "--mc-hue": metric.color } as CSSProperties}
            onClick={() => onChange(metric.key)}
          >
            <span className="flex min-w-0 items-center gap-1.5 text-xs leading-5 font-medium text-sn-label2">
              <MetricIcon icon={metric.icon} hue={metric.hue} />
              <span className="min-w-0 flex-1 truncate">{metric.label}</span>
              {metric.unavailable ? null : <DeltaText delta={metric.delta} hint={metric.deltaHint} />}
            </span>
            <span
              className={`mt-2 truncate text-2xl leading-7 font-semibold tracking-tight tabular-nums ${metric.valueClassName ?? "text-sn-label"}`}
            >
              {metric.unavailable ? (
                <span className="text-sn-label-off" aria-hidden="true">
                  —
                </span>
              ) : (
                <AnimatedNumber value={metric.value} format={metric.format} />
              )}
            </span>
            <span className="mt-1 truncate text-xs leading-4 text-sn-label3" title={metric.unavailable ?? metric.hint}>
              {metric.unavailable ?? metric.hint}
            </span>
            <MonitorSparkline
              values={metric.unavailable ? [] : metric.spark}
              failed={metric.sparkFailed}
              color={metric.color}
              baseline={metric.sparkBaseline}
              className="mt-3 h-7 w-full"
            />
          </button>
        );
      })}
    </div>
  );
}
