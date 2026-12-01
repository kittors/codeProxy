import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "@code-proxy/ui/icons";
import type { AuthFileItem } from "@code-proxy/api-client";
import type { AuthFileTrendResponse } from "@code-proxy/api-client/endpoints/usage";
import {
  Button,
  EChart,
  EmptyState,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  useTheme,
} from "@code-proxy/ui";
import {
  parseAdditionalQuotaWindowLabel,
  translateParameterizedQuotaLabel,
} from "@code-proxy/domain";
import { buildDetailTrendChartOption } from "../detailTrendChartOption";
import { TrendSummaryGrid } from "../TrendSummaryGrid";
import {
  formatLocalDateKey,
  formatLocalHourKey,
  parseBucketKeyMs,
  resolveNearestBucketKey,
} from "../trendBuckets";
import {
  FIVE_HOUR_WINDOW_SECONDS,
  WEEK_WINDOW_SECONDS,
  formatCurrency,
  toQuotaUsedPercent,
} from "../../hooks/trendQuotaSummary";

export type DetailTrendWindow = "5h" | "week";

const TREND_CHART_ANIMATION_MS = 680;
const TREND_CHART_ANIMATION_GUARD_MS = TREND_CHART_ANIMATION_MS + 120;

interface AuthFileDetailUsageTabProps {
  detailFile: AuthFileItem;
  detailOpenKey: string;
  detailProviderKey: string;
  detailTrendWindow: DetailTrendWindow;
  setDetailTrendWindow: Dispatch<SetStateAction<DetailTrendWindow>>;
  detailTrend: AuthFileTrendResponse | null;
  detailTrendLoading: boolean;
  detailTrendError: string | null;
  refreshDetailTrend: (file?: AuthFileItem | null, options?: { silent?: boolean }) => Promise<void>;
}

/**
 * 账号详情「用量」Tab：
 * - 通透统计条带（无灰底卡片堆砌，保留 NumberFlow 动效与零 `--`/`—` 规范）；
 * - 局部「刷新趋势」就近收在时间窗切换旁，保持弹窗底栏跨 Tab 零跳动；
 * - 首次加载采用同构 Satin 骨架屏（无裸字「加载中...」）。
 */
export function AuthFileDetailUsageTab({
  detailFile,
  detailOpenKey,
  detailProviderKey,
  detailTrendWindow,
  setDetailTrendWindow,
  detailTrend,
  detailTrendLoading,
  detailTrendError,
  refreshDetailTrend,
}: AuthFileDetailUsageTabProps) {
  const { t } = useTranslation();
  const {
    state: { mode: themeMode },
  } = useTheme();
  const [animatedTrendKey, setAnimatedTrendKey] = useState("");

  const translateQuotaLabel = useMemo(
    () => (label: string) => {
      if (!label) return label;
      if (label.startsWith("m_quota.")) return t(label);
      if (label.startsWith("claude_quota.")) return translateParameterizedQuotaLabel(t, label);
      const additionalQuota = parseAdditionalQuotaWindowLabel(label);
      if (additionalQuota) {
        return t(`m_quota.additional_${additionalQuota.window}`, { name: additionalQuota.name });
      }
      return label;
    },
    [t],
  );

  const activeQuotaSeries = useMemo(() => {
    const series = detailTrend?.quota_series ?? [];
    return series.filter((item) =>
      detailTrendWindow === "5h"
        ? item.window_seconds === FIVE_HOUR_WINDOW_SECONDS
        : item.window_seconds >= WEEK_WINDOW_SECONDS,
    );
  }, [detailTrend, detailTrendWindow]);

  const trendAnimationKey =
    detailTrend && detailOpenKey ? `${detailOpenKey}:${detailTrend.auth_index}` : "";
  const shouldAnimateTrend = Boolean(trendAnimationKey && animatedTrendKey !== trendAnimationKey);

  const markTrendAnimationDone = useCallback(() => {
    if (!trendAnimationKey) return;
    setAnimatedTrendKey((current) => (current === trendAnimationKey ? current : trendAnimationKey));
  }, [trendAnimationKey]);

  useEffect(() => {
    if (!shouldAnimateTrend) return;
    const timer = window.setTimeout(markTrendAnimationDone, 900);
    return () => window.clearTimeout(timer);
  }, [markTrendAnimationDone, shouldAnimateTrend]);

  const trendChartEvents = useMemo(
    () => (shouldAnimateTrend ? { finished: markTrendAnimationDone } : undefined),
    [markTrendAnimationDone, shouldAnimateTrend],
  );

  const trendChartOption = useMemo(() => {
    const usagePoints =
      detailTrendWindow === "5h"
        ? (detailTrend?.hourly_usage ?? [])
        : (detailTrend?.daily_usage ?? []);
    const xKeys = new Set<string>();
    const requestByKey = new Map<string, number>();
    const costByKey = new Map<string, number>();

    usagePoints.forEach((point) => {
      const key = detailTrendWindow === "5h" ? point.hour : point.date;
      if (!key) return;
      xKeys.add(key);
      requestByKey.set(key, point.requests ?? 0);
      costByKey.set(key, point.cost ?? 0);
    });

    const bucketKeys = Array.from(xKeys);
    const bucketMsByKey = new Map(bucketKeys.map((key) => [key, parseBucketKeyMs(key)]));
    const bucketToleranceMs = detailTrendWindow === "5h" ? 3_600_000 : 86_400_000;
    const quotaBySeries = activeQuotaSeries.map((series) => {
      const values = new Map<string, number | null>();
      series.points.forEach((point) => {
        if (!point.timestamp) return;
        const localKey =
          detailTrendWindow === "5h"
            ? formatLocalHourKey(point.timestamp)
            : formatLocalDateKey(point.timestamp);
        const key =
          localKey && xKeys.has(localKey)
            ? localKey
            : resolveNearestBucketKey(point.timestamp, bucketKeys, bucketMsByKey, bucketToleranceMs);
        if (!key) return;
        values.set(key, toQuotaUsedPercent(point.percent));
      });
      return { series, values };
    });

    const sortedKeys = Array.from(xKeys).sort();
    const compactQuotaLegendLabel = (label: string) => {
      const translated = translateQuotaLabel(label).trim();
      if (translated.length <= 14) return translated;
      const colonIndex = Math.max(translated.lastIndexOf(":"), translated.lastIndexOf("："));
      const suffix = colonIndex >= 0 ? translated.slice(colonIndex + 1).trim() : "";
      if (suffix) return suffix.length > 14 ? `${suffix.slice(0, 14)}...` : suffix;
      return `${translated.slice(0, 14)}...`;
    };

    return buildDetailTrendChartOption({
      isDark: themeMode === "dark",
      categories: sortedKeys.map((key) => key.slice(5)),
      requests: sortedKeys.map((key) => requestByKey.get(key) ?? 0),
      cost: sortedKeys.map((key) => costByKey.get(key) ?? 0),
      quotaSeries: quotaBySeries.map(({ series, values }) => ({
        name: `${compactQuotaLegendLabel(series.quota_label)} ${t("auth_files.trend_quota_used_suffix")}`,
        values: sortedKeys.map((key) => values.get(key) ?? null),
      })),
      labels: { requests: t("auth_files.trend_requests"), cost: t("auth_files.trend_cost") },
      animate: shouldAnimateTrend,
      animationMs: TREND_CHART_ANIMATION_MS,
      formatCurrency,
    });
  }, [
    activeQuotaSeries,
    detailTrend,
    detailTrendWindow,
    shouldAnimateTrend,
    t,
    themeMode,
    translateQuotaLabel,
  ]);

  const isCodex = detailProviderKey === "codex";
  const isClaude = detailProviderKey === "claude" || detailProviderKey === "anthropic";
  const isAnti = detailProviderKey === "antigravity";
  const fiveHourQuotaKey = isCodex
    ? "code_5h"
    : isClaude
      ? "five_hour"
      : isAnti
        ? "antigravity:gemini_5h"
        : null;
  const weeklyQuotaKey = isCodex
    ? "code_week"
    : isClaude
      ? "seven_day"
      : isAnti
        ? "antigravity:gemini_weekly"
        : "weekly_limit";
  const showPredictedWeeklyQuota = isCodex || isClaude || isAnti || detailProviderKey === "xai";
  const summaryGridClassName =
    "grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]";
  const summarySkeletonCount = showPredictedWeeklyQuota ? 7 : 6;

  if (detailTrendLoading && !detailTrend) {
    return (
      <div className="space-y-5" data-testid="auth-file-trend-loading" aria-busy="true" aria-hidden="true">
        <div className={summaryGridClassName}>
          {Array.from({ length: summarySkeletonCount }).map((_, index) => (
            <div
              key={index}
              className="flex h-[4.75rem] flex-col justify-between rounded-lg border border-sn-line px-3 py-2.5"
            >
              <Skeleton className="block h-3 w-20" rounded="sm" />
              <Skeleton className="block h-5 w-16" rounded="sm" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Skeleton className="block h-4 w-32" rounded="sm" />
            <Skeleton className="block h-3 w-52 max-w-full" rounded="sm" />
          </div>
          <Skeleton className="block h-8 w-28" rounded="md" />
        </div>
        <Skeleton className="block h-72 w-full" rounded="md" />
      </div>
    );
  }

  if (detailTrendError) {
    return (
      <EmptyState title={t("auth_files.trend_load_failed")} description={detailTrendError} />
    );
  }

  if (!detailTrend) {
    return (
      <EmptyState
        title={t("auth_files.trend_empty")}
        description={t("auth_files.trend_empty_desc")}
      />
    );
  }

  return (
    <div className="space-y-5">
      <TrendSummaryGrid
        trend={detailTrend}
        fiveHourQuotaKey={fiveHourQuotaKey}
        weeklyQuotaKey={weeklyQuotaKey}
        showPredictedWeeklyQuota={showPredictedWeeklyQuota}
        hideLast7DaysRequests={isCodex}
        className={summaryGridClassName}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sn-line pt-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-sn-label">
            {t("auth_files.trend_window_title")}
          </p>
          <p className="mt-0.5 text-xs text-sn-label3">
            {detailTrendWindow === "5h"
              ? t("auth_files.trend_window_5h_desc")
              : t("auth_files.trend_window_week_desc")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Tabs
            value={detailTrendWindow}
            onValueChange={(next) => setDetailTrendWindow(next as DetailTrendWindow)}
            size="sm"
          >
            <TabsList>
              <TabsTrigger value="5h">{t("auth_files.trend_window_5h")}</TabsTrigger>
              <TabsTrigger value="week">{t("auth_files.trend_window_week")}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void refreshDetailTrend(detailFile)}
            disabled={detailTrendLoading}
            tooltip={t("auth_files.trend_refresh")}
            aria-label={t("auth_files.trend_refresh")}
          >
            <RefreshCw size={14} className={detailTrendLoading ? "animate-spin" : ""} />
          </Button>
        </div>
      </div>

      {/* 图表直接放在弹窗主底色上：无灰底卡片套娃。 */}
      <div className="min-w-0">
        <EChart
          option={trendChartOption}
          className="h-80 min-w-0"
          onEvents={trendChartEvents}
          replaceMerge="series"
          initialAnimationGuardMs={shouldAnimateTrend ? TREND_CHART_ANIMATION_GUARD_MS : 0}
        />
      </div>
    </div>
  );
}
