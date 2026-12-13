import type { ReactElement, ReactNode } from "react";
import { Trans } from "react-i18next";
import type { ECBasicOption } from "echarts/types/dist/shared";
import type { DashboardTrendPoint } from "@code-proxy/api-client/endpoints/usage";
import {
  formatCompactNumber,
  formatCompactUsd,
  formatFixedNumber,
  formatUsd,
  getCompactNumberParts,
  type CompactNumberOptions,
} from "@code-proxy/domain";
import {
  HoverTooltip,
  NumberFlow,
  chartGradient,
  chartTooltipStyle,
  escapeChartHtml,
} from "@code-proxy/ui";

export const DASHBOARD_COMPACT_OPTIONS = {
  threshold: 10_000,
  maximumFractionDigits: 1,
  standardMaximumFractionDigits: 0,
} satisfies CompactNumberOptions;

export const DASHBOARD_COST_COMPACT_OPTIONS = {
  threshold: 10_000,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  standardMinimumFractionDigits: 4,
  standardMaximumFractionDigits: 4,
} satisfies CompactNumberOptions;

export const formatDashboardNumber = (value: number) =>
  formatCompactNumber(value, DASHBOARD_COMPACT_OPTIONS);
export const formatDashboardTooltipNumber = (value: number) =>
  formatFixedNumber(value, { fractionDigits: 2 });
export const formatDashboardCost = (value: number) =>
  formatCompactUsd(value, DASHBOARD_COST_COMPACT_OPTIONS);
export const formatDashboardTooltipCost = (value: number) =>
  formatUsd(value, { fractionDigits: 4 });

export function DashboardMetricValue({
  value,
  variant = "number",
  animated = true,
  className,
}: {
  value: number;
  variant?: "number" | "currency";
  animated?: boolean;
  className?: string;
}) {
  const compactOptions =
    variant === "currency" ? DASHBOARD_COST_COMPACT_OPTIONS : DASHBOARD_COMPACT_OPTIONS;
  const format = variant === "currency" ? formatDashboardCost : formatDashboardNumber;
  const tooltip =
    variant === "currency"
      ? formatDashboardTooltipCost(value)
      : formatDashboardTooltipNumber(value);
  const compact = getCompactNumberParts(value, compactOptions).compact;
  const content = animated ? (
    <NumberFlow value={value} format={format} className={className} />
  ) : (
    <span className={["inline-block tabular-nums", className].filter(Boolean).join(" ")}>
      {format(value)}
    </span>
  );

  return (
    <HoverTooltip
      content={tooltip}
      disabled={!compact}
      placement="top"
      className={[animated ? "align-[-0.22em]" : null, compact ? "cursor-help" : null]
        .filter(Boolean)
        .join(" ") || undefined}
    >
      {content}
    </HoverTooltip>
  );
}

export const renderDashboardHint = (
  i18nKey: string,
  first: ReactElement,
  second: ReactElement,
): ReactNode => {
  return <Trans i18nKey={i18nKey} components={[first, second]} />;
};

export const throughputNumberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});
export const formatThroughputValue = (value: number) =>
  throughputNumberFormatter.format(Number.isFinite(value) ? value : 0);
export const formatRate = (rate: number) => `${rate.toFixed(2)}%`;

export const formatThroughputTooltip = (params: any) => {
  const items = Array.isArray(params) ? params : [params];
  const title = escapeChartHtml(items[0]?.axisValueLabel ?? "");
  const lines = items.map(
    (item) =>
      `${item?.marker ?? ""}${escapeChartHtml(item?.seriesName ?? "")} ${escapeChartHtml(formatThroughputValue(Number(item?.data ?? 0)))}`,
  );
  return [title, ...lines].join("<br/>");
};

export function createSparklineOption(
  points: DashboardTrendPoint[],
  color: string,
  isDark = false,
): ECBasicOption {
  const labels = points.map((point) => point.label);
  const values = points.map((point) => point.value);
  const tooltipStyle = chartTooltipStyle(isDark);

  return {
    animationDuration: 320,
    animationDurationUpdate: 240,
    grid: { left: 0, right: 0, top: 6, bottom: 0 },
    tooltip: {
      ...tooltipStyle,
      trigger: "axis",
      renderMode: "html",
      appendToBody: true,
      confine: true,
      extraCssText: `${tooltipStyle.extraCssText} z-index: 10000;`,
      formatter: (params: any) => {
        const first = Array.isArray(params) ? params[0] : params;
        return `${escapeChartHtml(first?.axisValueLabel ?? "")}<br/>${escapeChartHtml(formatDashboardTooltipNumber(Number(first?.data ?? 0)))}`;
      },
    },
    xAxis: {
      type: "category",
      data: labels,
      show: false,
      boundaryGap: false,
    },
    yAxis: {
      type: "value",
      show: false,
      min: (value: { min: number }) => Math.min(0, value.min),
    },
    series: [
      {
        id: "sparkline",
        name: "trend",
        type: "line",
        data: values,
        smooth: true,
        symbol: "none",
        lineStyle: { color, width: 2 },
        // 同色渐隐面积：以前 8% 起步几乎看不见，一排趋势线像没加载完的细线。
        areaStyle: { color: chartGradient(color, 0.24, 0) },
      },
    ],
  };
}
