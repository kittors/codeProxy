import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, RefreshCw, Timer, UserRound } from "@code-proxy/ui/icons";
import {
  MONITOR_RANGE_KEYS,
  type MonitorFilterOption,
  type MonitorOverview,
  type MonitorRangeKey,
} from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import {
  Button,
  FilterBar,
  PageHeader,
  Select,
  StatusTag,
  Tabs,
  TabsList,
  TabsTrigger,
  iconHueClass,
  type FilterField,
} from "@code-proxy/ui";
import { isLegacyRangeSupported } from "../model/legacyOverview";
import { formatMonitorAgo, formatMonitorStamp } from "../model/monitorFormat";
import {
  MONITOR_REFRESH_SECONDS,
  type MonitorFilterDimension,
  type MonitorRefreshSeconds,
  type MonitorViewQuery,
} from "../model/monitorQueryState";

type Translate = (key: string, options?: Record<string, unknown>) => string;

const DIMENSIONS: MonitorFilterDimension[] = ["consumers", "models", "channels"];

export interface MonitorToolbarProps {
  query: MonitorViewQuery;
  overview: MonitorOverview | null;
  legacy: boolean;
  refreshing: boolean;
  error: string | null;
  updatedAt: number | null;
  refreshSeconds: MonitorRefreshSeconds;
  onRangeChange: (range: MonitorRangeKey) => void;
  onFilterChange: (dimension: MonitorFilterDimension, values: string[]) => void;
  onClearFilters: () => void;
  onRefreshSecondsChange: (value: MonitorRefreshSeconds) => void;
  onRefresh: () => void;
}

/**
 * 页头：标题、实时状态、自动刷新；下面一行是时间范围与三个维度的筛选。
 *
 * 页头直接落在外壳内容区上，不再包一张卡片：内容区本身就是页面的面板，页头再套一层卡、
 * 行与行之间再画分隔线，下面的指标卡就成了「卡片里的卡片」。行之间靠留白分开。
 */
export function MonitorToolbar(props: MonitorToolbarProps) {
  const { t } = useTranslation();
  const { query, overview, legacy } = props;

  return (
    <PageHeader
      title={t("shell.nav_monitor")}
      meta={<LiveStatus {...props} t={t} />}
      description={rangeCaption(overview, legacy, t)}
      actions={
        <>
          <div className="w-32">
            <Select
              size="default"
              value={String(props.refreshSeconds)}
              onChange={(value) =>
                props.onRefreshSecondsChange(Number(value) as MonitorRefreshSeconds)
              }
              aria-label={t("monitor_center.auto_refresh")}
              options={MONITOR_REFRESH_SECONDS.map((seconds) => ({
                value: String(seconds),
                label: t(`monitor_center.auto_refresh_${seconds}`),
                triggerLabel: (
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Timer size={14} className={`shrink-0 text-sn-label3 ${iconHueClass(Timer)}`} aria-hidden="true" />
                    <span className="truncate">
                      {t(`monitor_center.auto_refresh_short_${seconds}`)}
                    </span>
                  </span>
                ),
              }))}
            />
          </div>
          <Button variant="secondary" size="md" onClick={props.onRefresh} disabled={props.refreshing}>
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={props.refreshing ? "motion-safe:animate-spin" : undefined}
            />
            {t("monitor_center.refresh")}
          </Button>
        </>
      }
    >
      <FilterBar
        leading={
          <Tabs
            value={query.range}
            onValueChange={(value) => props.onRangeChange(value as MonitorRangeKey)}
          >
            <TabsList aria-label={t("monitor_center.range_label")}>
              {MONITOR_RANGE_KEYS.map((range) => (
                <TabsTrigger
                  key={range}
                  value={range}
                  disabled={legacy && !isLegacyRangeSupported(range)}
                  className="disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {t(`monitor_center.range.${range}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
        filters={
          legacy
            ? []
            : DIMENSIONS.map<FilterField>((dimension) => ({
                id: dimension,
                label: t(`monitor_center.filter.${dimension}`),
                values: query[dimension],
                onChange: (values) => props.onFilterChange(dimension, values),
                options: (overview?.filters[dimension] ?? []).map((option) => ({
                  value: option.value,
                  label: option.label || (dimension === "consumers" ? t("monitor_center.unnamed_consumer") : option.value),
                  searchText: option.value,
                  icon: optionIcon(dimension, option),
                  count: option.requests,
                })),
              }))
        }
        onClear={props.onClearFilters}
      />
    </PageHeader>
  );
}

function rangeCaption(overview: MonitorOverview | null, legacy: boolean, t: Translate): string {
  if (!overview) return t("monitor_center.subtitle");
  const range = overview.range;
  if (legacy || !range.start || !range.end) return t("monitor_center.subtitle");
  const step =
    range.step_seconds >= 86_400
      ? t("monitor_center.step_day")
      : range.step_seconds >= 3_600
        ? t("monitor_center.step_hours", { count: range.step_seconds / 3_600 })
        : t("monitor_center.step_minutes", { count: range.step_seconds / 60 });
  const span = `${formatMonitorStamp(range.start)} – ${formatMonitorStamp(range.end)}`;
  return t("monitor_center.range_caption", { span, step, timezone: range.timezone });
}

function LiveStatus({
  refreshing,
  error,
  updatedAt,
  refreshSeconds,
  legacy,
  t,
}: MonitorToolbarProps & { t: Translate }) {
  // 「N 秒前更新」每 5 秒走一次就够了，不必每秒重渲染整个页头。
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => setNow(Date.now()), [updatedAt]);

  const ago = updatedAt ? formatMonitorAgo(updatedAt, now, t) : "";
  const state = refreshing
    ? "updating"
    : error
      ? "failed"
      : refreshSeconds === 0 || legacy
        ? "paused"
        : "live";
  const tagTone = {
    updating: "run",
    failed: "bad",
    paused: "neutral",
    live: "ok",
  }[state] as "run" | "bad" | "neutral" | "ok";
  const label = {
    updating: t("monitor_center.status_updating"),
    failed: t("monitor_center.status_failed"),
    paused: ago
      ? t("monitor_center.status_paused", { ago })
      : t("monitor_center.status_paused_idle"),
    live: ago ? t("monitor_center.status_live", { ago }) : t("monitor_center.status_live_idle"),
  }[state];

  return (
    <StatusTag
      role="status"
      aria-live="polite"
      title={error ?? undefined}
      tone={tagTone}
    >
      {label}
    </StatusTag>
  );
}

function optionIcon(dimension: MonitorFilterDimension, option: MonitorFilterOption) {
  if (dimension === "consumers") {
    const Icon = option.kind === "end_user" ? UserRound : KeyRound;
    return <Icon size={14} className={`text-sn-label3 ${iconHueClass(Icon)}`} aria-hidden="true" />;
  }
  if (dimension === "channels" && option.provider) {
    return <VendorIcon modelId={option.provider} size={14} />;
  }
  return undefined;
}
