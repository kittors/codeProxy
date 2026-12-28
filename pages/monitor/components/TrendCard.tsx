import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChartNoAxesCombined } from "@code-proxy/ui/icons";
import type { MonitorOverview } from "@code-proxy/api-client";
import { Card, ChartLegend, EChart, EmptyState } from "@code-proxy/ui";
import {
  TREND_SERIES,
  createTrafficTrendOption,
  trendSeriesColor,
  type TrendLabels,
  type TrendSeriesKey,
  type TrendView,
} from "../charts/trafficTrendOption";
import { MetricStrip } from "./MetricStrip";
import { MonitorCardTitle } from "./MonitorCardTitle";
import { useTrendMetrics } from "./useTrendMetrics";

/** 流量与可靠性：上面一排总数，点哪个，下面的图就看哪个；六个视图共用一条连续时间轴。 */
export function TrendCard({
  overview,
  legacy,
  isDark,
}: {
  overview: MonitorOverview;
  legacy: boolean;
  isDark: boolean;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<TrendView>("requests");
  const [hidden, setHidden] = useState<Partial<Record<TrendSeriesKey, boolean>>>({});
  const metrics = useTrendMetrics(overview, legacy, isDark);
  // 换到没有这个指标的时间段或旧后端时退回请求数。
  const view = metrics.some((metric) => metric.key === picked && !metric.unavailable)
    ? picked
    : "requests";

  const labels = useMemo<TrendLabels>(
    () => ({
      success: t("monitor_center.series.success"),
      failed: t("monitor_center.series.failed"),
      success_rate: t("monitor_center.series.success_rate"),
      input: t("monitor_center.series.input"),
      output: t("monitor_center.series.output"),
      cache_rate: t("monitor_center.series.cache_rate"),
      latency_avg: t("monitor_center.series.latency_avg"),
      first_token_avg: t("monitor_center.series.first_token_avg"),
      cost: t("monitor_center.series.cost"),
      cumulative_cost: t("monitor_center.series.cumulative_cost"),
      requests: t("monitor_center.series.requests"),
      tokens: t("monitor_center.series.tokens"),
      reasoning: t("monitor_center.series.reasoning"),
      cached: t("monitor_center.series.cached"),
      cache_read: t("monitor_center.series.cache_read"),
      cache_write: t("monitor_center.series.cache_write"),
    }),
    [t],
  );
  const hasTraffic = overview.series.some((point) => point.requests > 0);
  const option = useMemo(
    () => createTrafficTrendOption(overview, view, isDark, labels, hidden),
    [hidden, isDark, labels, overview, view],
  );
  const series = TREND_SERIES[view];

  return (
    <Card
      title={
        <MonitorCardTitle icon={ChartNoAxesCombined} label={t("monitor_center.trend.title")} />
      }
    >
      <MetricStrip metrics={metrics} active={view} onChange={setPicked} />
      <div className="mt-4 flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-xs text-sn-label3">{t(`monitor_center.trend.note_${view}`)}</p>
        {/* 只有一条线时名字已经写在上面选中的那格里，不再出图例。 */}
        {hasTraffic && series.length > 1 ? (
          <ChartLegend
            className="-mr-2"
            items={series.map((key) => ({
              key,
              label: labels[key],
              colorHex: trendSeriesColor(key, isDark),
              enabled: !hidden[key],
              onToggle: (toggled) =>
                setHidden((prev) => ({
                  ...prev,
                  [toggled]: !prev[toggled as TrendSeriesKey],
                })),
            }))}
          />
        ) : null}
      </div>
      {hasTraffic ? (
        <EChart option={option} className="mt-2 h-64" notMerge />
      ) : (
        <EmptyState
          compact
          scene="chart"
          title={t("monitor_center.empty.title")}
          description={t("monitor_center.empty.description")}
          className="min-h-64"
        />
      )}
    </Card>
  );
}
