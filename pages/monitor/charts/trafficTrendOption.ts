import type { ECBasicOption } from "echarts/types/dist/shared";
import type { MonitorOverview, MonitorSeriesPoint } from "@code-proxy/api-client";
import { chartGradient } from "@code-proxy/ui";
import { readCacheRate } from "@code-proxy/domain";
import {
  formatMonitorAxis,
  formatMonitorAxisDuration,
  formatMonitorBucketLabel,
  formatMonitorBucketRange,
  formatMonitorCacheRate,
  formatMonitorCompact,
  formatMonitorCost,
  formatMonitorDuration,
  formatMonitorPercent,
} from "../model/monitorFormat";
import {
  firstParam,
  monitorAxis,
  monitorPalette,
  monitorTooltip,
  stackedDatum,
  tooltipHtml,
  withAlpha,
  type TooltipRow,
} from "./chartBase";

/** 趋势图能看的六个指标，和图上方那排指标一一对应。 */
export type TrendView = "requests" | "success" | "latency" | "first_token" | "tokens" | "cost";

export type TrendSeriesKey =
  | "success"
  | "failed"
  | "success_rate"
  | "input"
  | "output"
  | "latency_avg"
  | "first_token_avg"
  | "cost";

/**
 * 每个视图画哪几条。同一张图里只放同一种单位的数：成功率、缓存命中率和累计费用各有各的
 * 刻度，和柱子叠在一起时线的高低没有意义，所以要么自己占一个视图，要么写进提示框。
 */
export const TREND_SERIES: Record<TrendView, TrendSeriesKey[]> = {
  requests: ["success", "failed"],
  success: ["success_rate"],
  latency: ["latency_avg", "first_token_avg"],
  first_token: ["first_token_avg"],
  tokens: ["input", "output"],
  cost: ["cost"],
};

export function trendSeriesColor(key: TrendSeriesKey, isDark: boolean): string {
  const palette = monitorPalette(isDark);
  switch (key) {
    case "success":
      return palette.metric.requests;
    case "failed":
      return palette.err;
    case "success_rate":
      return palette.ok;
    case "input":
      // 深色底上 45% 的紫偏灰，提高一档才看得出是紫色。
      return withAlpha(palette.metric.tokens, isDark ? 0.62 : 0.45);
    case "output":
      return palette.metric.tokens;
    case "latency_avg":
      return palette.metric.latency;
    case "first_token_avg":
      return withAlpha(palette.metric.latency, 0.55);
    case "cost":
      return palette.metric.cost;
    default:
      return palette.primary;
  }
}

/**
 * 柱子的同色渐变：上实下淡，比平涂的色块轻；悬停时下端也变实，像亮了一档。
 * 输入 Token 与输出 Token 堆在一起，输入用淡一档的紫（与图例、提示框里的色块一致）。
 */
function barFill(key: TrendSeriesKey, isDark: boolean) {
  const palette = monitorPalette(isDark);
  const solid = (color: string) => ({
    color: chartGradient(color, 1, 0.6),
    hover: chartGradient(color, 1, 0.88),
  });
  switch (key) {
    case "failed":
      return solid(palette.err);
    case "input":
      return {
        color: chartGradient(palette.metric.tokens, isDark ? 0.66 : 0.5, isDark ? 0.4 : 0.3),
        hover: chartGradient(palette.metric.tokens, isDark ? 0.8 : 0.65, isDark ? 0.55 : 0.45),
      };
    case "output":
      return solid(palette.metric.tokens);
    case "cost":
      return solid(palette.metric.cost);
    default:
      return solid(palette.metric.requests);
  }
}

export type TrendLabels = Record<
  | TrendSeriesKey
  | "requests"
  | "tokens"
  | "reasoning"
  | "cached"
  | "cache_read"
  | "cache_write"
  | "cache_rate"
  | "cumulative_cost",
  string
>;

/**
 * 提示框里的缓存 token。新后端把读取和写入分开记（写入不算在「其中缓存」里，
 * 它是写进缓存、按写入价计费的部分）；旧后端只有一个缓存数，读取或写入不分。
 */
function cacheTokenRows(point: MonitorSeriesPoint, labels: TrendLabels) {
  const view = readCacheRate(point);
  if (view.kind === "hit_rate") {
    return [
      { label: labels.cache_read, value: formatMonitorCompact(view.readTokens), muted: true },
      { label: labels.cache_write, value: formatMonitorCompact(view.writeTokens), muted: true },
    ];
  }
  return [{ label: labels.cached, value: formatMonitorCompact(point.cached_tokens), muted: true }];
}

/**
 * 主趋势图。后端给的是连续、补零的时间轴，所以空档就是真实的「没有请求」，不会再出现
 * 旧图那种 03:00 直接跳到 08:00 的压缩。比率类线（成功率、耗时）在空档处断开不画，
 * 而不是掉到 0。
 */
export function createTrafficTrendOption(
  overview: MonitorOverview,
  view: TrendView,
  isDark: boolean,
  labels: TrendLabels,
  hidden: Partial<Record<TrendSeriesKey, boolean>>,
): ECBasicOption {
  const palette = monitorPalette(isDark);
  const axis = monitorAxis(isDark);
  const points = overview.series;
  const step = overview.range.step_seconds;
  const color = (key: TrendSeriesKey) => trendSeriesColor(key, isDark);
  const visible = (key: TrendSeriesKey) => !hidden[key];

  const bar = (key: TrendSeriesKey, values: number[], extra: Record<string, unknown> = {}) => {
    const fill = barFill(key, isDark);
    return {
      id: key,
      name: key,
      type: "bar",
      data: visible(key) ? values : [],
      barMaxWidth: 24,
      barCategoryGap: "24%",
      itemStyle: { color: fill.color, borderRadius: [3, 3, 0, 0] },
      emphasis: { itemStyle: { color: fill.hover } },
      ...extra,
    };
  };
  /** 两段叠成一根柱子：只有最上面那段是圆角，中间不留豁口。 */
  const stacked = (lower: TrendSeriesKey, upper: TrendSeriesKey, pick: (point: MonitorSeriesPoint) => [number, number]) => {
    const pairs = points.map(pick);
    return [
      bar(lower, [], {
        stack: "total",
        data: visible(lower)
          ? pairs.map(([value, above]) => stackedDatum(value, visible(upper) && above > 0))
          : [],
      }),
      bar(
        upper,
        pairs.map(([, value]) => value),
        { stack: "total" },
      ),
    ];
  };
  const line = (
    key: TrendSeriesKey,
    pick: (point: MonitorSeriesPoint) => number,
    has: (point: MonitorSeriesPoint) => boolean,
    extra: Record<string, unknown> = {},
  ) => ({
    id: key,
    name: key,
    type: "line",
    data: visible(key) ? points.map((point) => (has(point) ? pick(point) : null)) : [],
    smooth: 0.35,
    smoothMonotone: "x",
    showSymbol: false,
    connectNulls: true,
    lineStyle: { width: 2, color: color(key) },
    itemStyle: { color: color(key) },
    ...extra,
  });
  const area = (key: TrendSeriesKey) => ({ color: chartGradient(color(key), 0.24, 0) });
  const valueAxis = (
    formatter: (value: number) => string,
    extra: Record<string, unknown> = {},
  ) => ({
    type: "value",
    splitNumber: 4,
    axisLabel: { ...axis.axisLabel, formatter },
    splitLine: axis.splitLine,
    ...extra,
  });

  const duration = (ms: number) => (ms > 0 ? formatMonitorDuration(ms) : "—");
  const latencyRow = (point: MonitorSeriesPoint): TooltipRow => ({
    color: color("latency_avg"),
    label: labels.latency_avg,
    value: duration(point.latency_avg_ms),
  });
  const firstTokenRow = (point: MonitorSeriesPoint): TooltipRow => ({
    color: color("first_token_avg"),
    label: labels.first_token_avg,
    value: duration(point.first_token_avg_ms),
  });
  const requestsRow = (point: MonitorSeriesPoint): TooltipRow => ({
    label: labels.requests,
    value: formatMonitorCompact(point.requests),
    muted: true,
  });
  const requestRows = (point: MonitorSeriesPoint): TooltipRow[] => [
    { color: color("success"), label: labels.success, value: formatMonitorCompact(point.success) },
    { color: color("failed"), label: labels.failed, value: formatMonitorCompact(point.failed) },
    {
      color: color("success_rate"),
      label: labels.success_rate,
      value: point.requests > 0 ? formatMonitorPercent(point.success_rate) : "—",
    },
  ];

  let series: Record<string, unknown>[];
  let yAxis: Record<string, unknown>;
  let rows: (point: MonitorSeriesPoint, index: number) => TooltipRow[];

  switch (view) {
    case "success": {
      const lowest = Math.min(
        100,
        ...points.filter((point) => point.requests > 0).map((point) => point.success_rate),
      );
      series = [
        line(
          "success_rate",
          (point) => point.success_rate,
          (point) => point.requests > 0,
          { areaStyle: area("success_rate") },
        ),
      ];
      yAxis = valueAxis((value) => `${Number(value.toFixed(1))}%`, {
        min: successAxisFloor(lowest),
        max: 100,
      });
      rows = requestRows;
      break;
    }
    case "latency":
      series = [
        line(
          "latency_avg",
          (point) => point.latency_avg_ms,
          (point) => point.latency_avg_ms > 0,
          { areaStyle: area("latency_avg") },
        ),
        line(
          "first_token_avg",
          (point) => point.first_token_avg_ms,
          (point) => point.first_token_avg_ms > 0,
          { lineStyle: { width: 2, type: "dashed", color: color("first_token_avg") } },
        ),
      ];
      yAxis = valueAxis(formatMonitorAxisDuration);
      rows = (point) => [latencyRow(point), firstTokenRow(point), requestsRow(point)];
      break;
    case "first_token":
      series = [
        line(
          "first_token_avg",
          (point) => point.first_token_avg_ms,
          (point) => point.first_token_avg_ms > 0,
          {
            lineStyle: { width: 2, color: palette.metric.latency },
            itemStyle: { color: palette.metric.latency },
            areaStyle: { color: chartGradient(palette.metric.latency, 0.24, 0) },
          },
        ),
      ];
      yAxis = valueAxis(formatMonitorAxisDuration);
      rows = (point) => [
        { ...firstTokenRow(point), color: palette.metric.latency },
        requestsRow(point),
      ];
      break;
    case "tokens":
      series = stacked("input", "output", (point) => [point.input_tokens, point.output_tokens]);
      yAxis = valueAxis(formatMonitorAxis);
      rows = (point) => [
        { color: color("input"), label: labels.input, value: formatMonitorCompact(point.input_tokens) },
        ...cacheTokenRows(point, labels),
        { label: labels.cache_rate, value: formatMonitorCacheRate(point), muted: true },
        {
          color: color("output"),
          label: labels.output,
          value: formatMonitorCompact(point.output_tokens),
        },
        { label: labels.reasoning, value: formatMonitorCompact(point.reasoning_tokens), muted: true },
        { label: labels.tokens, value: formatMonitorCompact(point.total_tokens) },
      ];
      break;
    case "cost": {
      let running = 0;
      const cumulative = points.map((point) => (running += point.cost));
      series = [
        bar(
          "cost",
          points.map((point) => point.cost),
        ),
      ];
      yAxis = valueAxis((value) => formatMonitorCost(value).replace(/\.0+$/, ""));
      rows = (point, index) => [
        { color: color("cost"), label: labels.cost, value: formatMonitorCost(point.cost) },
        { label: labels.cumulative_cost, value: formatMonitorCost(cumulative[index] ?? 0) },
        requestsRow(point),
      ];
      break;
    }
    default:
      series = stacked("success", "failed", (point) => [point.success, point.failed]);
      yAxis = valueAxis(formatMonitorAxis, { minInterval: 1 });
      rows = requestRows;
  }

  const isLine = series[0]?.type === "line";
  return {
    animationDuration: 480,
    animationDurationUpdate: 320,
    grid: { left: 4, right: 4, top: 14, bottom: 4, containLabel: true },
    tooltip: {
      ...monitorTooltip(isDark),
      trigger: "axis",
      axisPointer: { type: isLine ? "line" : "shadow" },
      formatter: (params: unknown) => {
        const hit = firstParam(params);
        const point = hit ? points[hit.dataIndex] : undefined;
        if (!hit || !point) return "";
        return tooltipHtml(formatMonitorBucketRange(point.start, step), rows(point, hit.dataIndex));
      },
    },
    xAxis: {
      type: "category",
      data: points.map((point) => formatMonitorBucketLabel(point.start, step)),
      boundaryGap: !isLine,
      axisTick: axis.axisTick,
      axisLine: axis.axisLine,
      axisLabel: { ...axis.axisLabel, hideOverlap: true },
    },
    yAxis,
    series,
    color: [palette.primary],
  };
}

/**
 * 成功率的纵轴从哪起：都在 99% 以上时从 0 画只看得到一条贴顶的直线，按最低点往下留一点；
 * 最低不低于 0。
 */
function successAxisFloor(lowest: number): number {
  const span = Math.max(0.5, (100 - lowest) * 1.25);
  const step = span <= 1 ? 0.5 : span <= 5 ? 1 : span <= 20 ? 5 : 10;
  return Math.max(0, Math.floor((100 - span) / step) * step);
}
