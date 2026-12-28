import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  CircleDollarSign,
  Cpu,
  Hash,
  ShieldCheck,
  Timer,
  Zap,
  type SatinIconComponent,
} from "@code-proxy/ui/icons";
import type { MonitorOverview } from "@code-proxy/api-client";
import { chartPalette, chartUsesIdentityColors } from "@code-proxy/ui";
import type { MonitorHue } from "@features/monitor-widgets/monitorVisuals";
import type { TrendView } from "../charts/trafficTrendOption";
import { computePointDelta, computeRelativeDelta, type MonitorDelta } from "../model/monitorDelta";
import {
  formatMonitorCacheRate,
  formatMonitorCompact,
  formatMonitorCost,
  formatMonitorCount,
  formatMonitorDuration,
  formatMonitorPercent,
  formatMonitorRate,
  formatMonitorStamp,
  monitorCacheRate,
} from "../model/monitorFormat";
import { carryForward, elapsedWindowMinutes, seriesValues } from "../model/monitorSeries";
import { METRIC_HUE, sparkColor, successHue, successLevel } from "./monitorTheme";

export interface TrendMetric {
  /** 同时是下面趋势图的视图：点哪格，图就画哪个指标。 */
  key: TrendView;
  /** 比率与耗时从序列最小值起画（见 MonitorSparkline）。 */
  sparkBaseline?: "zero" | "auto";
  label: string;
  icon: SatinIconComponent;
  /** 图标块的分类色（图标着色为多彩时显示）。 */
  hue: MonitorHue;
  /**
   * 迷你趋势线的颜色：多彩图表用指标身份色，强调色图表用强调色；成功率出问题时换成对应的
   * 状态色。
   */
  color: string;
  value: number;
  format: (value: number) => string;
  valueClassName?: string;
  delta: MonitorDelta;
  /** 环比的两端各是多少，悬停时看。 */
  deltaHint: string;
  hint: string;
  spark: number[];
  sparkFailed?: number[];
  /** 旧后端给不出、或这段时间一个样本都没有：不写数字，也不能切过去。 */
  unavailable?: string;
}

/** 六个指标：请求、成功率、P95 耗时、首字时间、Token、费用。 */
export function useTrendMetrics(
  overview: MonitorOverview,
  legacy: boolean,
  isDark: boolean,
): TrendMetric[] {
  const { t } = useTranslation();
  return useMemo(() => buildTrendMetrics(overview, legacy, isDark, t), [isDark, legacy, overview, t]);
}

function buildTrendMetrics(
  overview: MonitorOverview,
  legacy: boolean,
  isDark: boolean,
  t: ReturnType<typeof useTranslation>["t"],
): TrendMetric[] {
  const current = overview.summary.current;
  const previous = overview.summary.previous;
  const series = overview.series;
  const latency = overview.latency;
  const palette = chartPalette(isDark);
  const minutes = elapsedWindowMinutes(overview);
  const previousSpan =
    overview.range.previous_start && overview.range.previous_end
      ? `${formatMonitorStamp(overview.range.previous_start)} – ${formatMonitorStamp(overview.range.previous_end)}`
      : "";
  const deltaHint = (from: string, to: string) =>
    previousSpan
      ? t("monitor_center.tiles.delta_hint", { span: previousSpan, from, to })
      : t("monitor_center.tiles.delta_none");

  const rate = current.success_rate;
  // 零请求空闲态下成功率为 0 并非服务故障，保持中性色避免与上方「空闲」状态语义冲突。
  const rateLevel = current.requests > 0 ? successLevel(rate) : "ok";
  const hasLatencySamples = latency.total.samples > 0;
  const hasFirstTokenSamples = latency.first_token.samples > 0;
  const streamingShare = current.requests > 0 ? (current.streaming / current.requests) * 100 : 0;

  const upgrade = t("monitor_center.needs_upgrade");
  const metrics: Omit<TrendMetric, "deltaHint">[] = [
    {
      key: "requests",
      label: t("monitor_center.tiles.requests"),
      icon: Hash,
      hue: METRIC_HUE.requests,
      color: sparkColor("requests", isDark),
      value: current.requests,
      format: formatMonitorCount,
      delta: computeRelativeDelta(current.requests, previous.requests, "neutral"),
      hint: legacy
        ? t("monitor_center.tiles.requests_hint_legacy", {
            rpm: formatMonitorRate(current.requests / minutes),
          })
        : t("monitor_center.tiles.requests_hint", {
            rpm: formatMonitorRate(current.requests / minutes),
            streaming: formatMonitorPercent(streamingShare, 0),
          }),
      spark: seriesValues(series, (point) => point.requests),
      sparkFailed: seriesValues(series, (point) => point.failed),
    },
    {
      key: "success",
      label: t("monitor_center.tiles.success_rate"),
      icon: ShieldCheck,
      hue: successHue(rate),
      color:
        rateLevel === "critical"
          ? palette.err
          : rateLevel === "warn"
            ? palette.warn
            : chartUsesIdentityColors()
              ? palette.ok
              : palette.primary,
      value: rate,
      // 一个请求都没有时谈不上成功率，写 0.00% 像是全挂了。
      format: (value) => (current.requests > 0 ? formatMonitorPercent(value) : "—"),
      valueClassName:
        rateLevel === "critical"
          ? "text-rose-600 dark:text-rose-300"
          : rateLevel === "warn"
            ? "text-amber-600 dark:text-amber-300"
            : undefined,
      delta: computePointDelta(
        rate,
        previous.success_rate,
        previous.requests > 0,
        "higher-is-better",
      ),
      hint: t("monitor_center.tiles.success_hint", {
        failed: formatMonitorCount(current.failed),
      }),
      spark: carryForward(
        series,
        (point) => point.success_rate,
        (point) => point.requests > 0,
        100,
      ),
      sparkBaseline: "auto",
    },
    {
      key: "latency",
      label: hasLatencySamples
        ? t("monitor_center.tiles.latency_p95")
        : t("monitor_center.tiles.latency_avg"),
      icon: Timer,
      hue: METRIC_HUE.latency,
      color: sparkColor("latency", isDark),
      value: hasLatencySamples ? latency.total.p95_ms : current.latency_avg_ms,
      format: formatMonitorDuration,
      delta: computeRelativeDelta(
        current.latency_avg_ms,
        previous.latency_avg_ms,
        "lower-is-better",
      ),
      hint: hasLatencySamples
        ? t("monitor_center.tiles.latency_hint", {
            avg: formatMonitorDuration(current.latency_avg_ms),
            p50: formatMonitorDuration(latency.total.p50_ms),
          })
        : t("monitor_center.tiles.latency_hint_avg_only"),
      spark: carryForward(
        series,
        (point) => point.latency_avg_ms,
        (point) => point.latency_avg_ms > 0,
        0,
      ),
      sparkBaseline: "auto",
      unavailable: legacy
        ? upgrade
        : current.latency_avg_ms <= 0
          ? t("monitor_center.latency.empty_total")
          : undefined,
    },
    {
      key: "first_token",
      label: hasFirstTokenSamples
        ? t("monitor_center.tiles.first_token_p50")
        : t("monitor_center.tiles.first_token_avg"),
      icon: Zap,
      hue: METRIC_HUE.latency,
      color: sparkColor("latency", isDark),
      value: hasFirstTokenSamples ? latency.first_token.p50_ms : current.first_token_avg_ms,
      format: formatMonitorDuration,
      delta: computeRelativeDelta(
        current.first_token_avg_ms,
        previous.first_token_avg_ms,
        "lower-is-better",
      ),
      hint: hasFirstTokenSamples
        ? t("monitor_center.tiles.first_token_hint", {
            p95: formatMonitorDuration(latency.first_token.p95_ms),
            streaming: formatMonitorPercent(streamingShare, 0),
          })
        : t("monitor_center.tiles.first_token_hint_none"),
      spark: carryForward(
        series,
        (point) => point.first_token_avg_ms,
        (point) => point.first_token_avg_ms > 0,
        0,
      ),
      sparkBaseline: "auto",
      unavailable: legacy
        ? upgrade
        : current.first_token_avg_ms <= 0
          ? t("monitor_center.tiles.first_token_hint_none")
          : undefined,
    },
    {
      key: "tokens",
      label: t("monitor_center.tiles.tokens"),
      icon: Cpu,
      hue: METRIC_HUE.tokens,
      color: sparkColor("tokens", isDark),
      value: current.total_tokens,
      format: formatMonitorCount,
      delta: computeRelativeDelta(current.total_tokens, previous.total_tokens, "neutral"),
      hint:
        legacy || monitorCacheRate(current) === null
          ? t("monitor_center.tiles.tokens_hint_legacy", {
              output: formatMonitorCompact(current.output_tokens),
            })
          : t("monitor_center.tiles.tokens_hint", {
              cache: formatMonitorCacheRate(current),
              output: formatMonitorCompact(current.output_tokens),
            }),
      spark: seriesValues(series, (point) => point.total_tokens),
    },
    {
      key: "cost",
      label: t("monitor_center.tiles.cost"),
      icon: CircleDollarSign,
      hue: METRIC_HUE.cost,
      color: sparkColor("cost", isDark),
      value: current.cost,
      format: formatMonitorCost,
      delta: computeRelativeDelta(current.cost, previous.cost, "neutral"),
      hint:
        current.requests > 0
          ? t("monitor_center.tiles.cost_hint", {
              perThousand: formatMonitorCost((current.cost / current.requests) * 1_000),
            })
          : t("monitor_center.tiles.cost_hint_none"),
      spark: seriesValues(series, (point) => point.cost),
      unavailable: legacy ? upgrade : undefined,
    },
  ];

  return metrics.map((metric) => ({
    ...metric,
    deltaHint: deltaHint(
      metric.format(pickDeltaValue(metric.key, previous)),
      metric.format(pickDeltaValue(metric.key, current)),
    ),
  }));
}

/** 环比用的两端数值：耗时类按平均值比（上一周期没有分位数），其余与大数字同口径。 */
function pickDeltaValue(key: TrendView, totals: MonitorOverview["summary"]["current"]): number {
  switch (key) {
    case "requests":
      return totals.requests;
    case "success":
      return totals.success_rate;
    case "latency":
      return totals.latency_avg_ms;
    case "first_token":
      return totals.first_token_avg_ms;
    case "tokens":
      return totals.total_tokens;
    default:
      return totals.cost;
  }
}
