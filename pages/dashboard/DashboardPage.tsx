import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import {
  usageApi,
  type DashboardSummary,
} from "@code-proxy/api-client/endpoints/usage";
import { useAuth } from "@app/providers/AuthProvider";
import { SystemMonitorSection } from "./SystemMonitorSection";
import { ClusterNodesSection } from "./ClusterNodesSection";
import { useSystemStats } from "./useSystemStats";
import {
  cacheRatePercent,
  preparePageSnapshot,
  readCacheRate,
  readPageSnapshot,
} from "@code-proxy/domain";
import { AnimatedNumber } from "@code-proxy/ui";
import { Button } from "@code-proxy/ui";
import { EmptyState } from "@code-proxy/ui";
import { PageHeader } from "@code-proxy/ui";
import { Skeleton } from "@code-proxy/ui";
import { Tabs, TabsList, TabsTrigger } from "@code-proxy/ui";
import { useToast } from "@code-proxy/ui";
import { useInterval } from "@code-proxy/ui";
import { chartPalette, chartUsesIdentityColors, useChartAppearanceKey, useTheme } from "@code-proxy/ui";
import { DashboardKpiCard } from "./DashboardKpiCard";
import {
  DashboardMetricValue,
  renderDashboardHint,
  formatRate,
  createSparklineOption,
} from "./DashboardMetrics";
import { ThroughputTrendChart } from "./ThroughputTrendChart";

type DashboardRange = 1 | 7 | 30;

const RANGE_KEYS: Record<DashboardRange, string> = {
  1: "dashboard.today",
  7: "dashboard.last_7_days",
  30: "dashboard.last_30_days",
};

const DEFAULT_RANGE: DashboardRange = 7;
const summarySnapshotKey = (days: DashboardRange) => `dashboard-summary:${days}`;
const readSummarySnapshot = (days: DashboardRange) =>
  readPageSnapshot<DashboardSummary>(summarySnapshotKey(days))?.data ?? null;

export function DashboardPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const {
    can,
    state: { principal },
  } = useAuth();
  // Host-level system monitor is gated by platform permission (and thus menus/roles).
  // Throughput: platform super-admins see all tenants; others stay tenant-scoped.
  const canViewSystemMonitor = can("system.status.read");
  const [pageVisible, setPageVisible] = useState(() =>
    typeof document === "undefined" ? true : !document.hidden,
  );
  const { stats, connected } = useSystemStats(15, canViewSystemMonitor && pageVisible);
  const [summary, setSummary] = useState(() => readSummarySnapshot(DEFAULT_RANGE));
  const summaryRef = useRef(summary);
  const [range, setRange] = useState<DashboardRange>(DEFAULT_RANGE);
  // 当前选中的范围。连着点几个范围时，先发的请求可能后到，不能让它盖掉现在选中的那个。
  const rangeRef = useRef(range);
  rangeRef.current = range;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    async (days: DashboardRange, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
        // 看过的范围先换上它自己上次的数据，不用上一个范围的数字顶着。
        const cached = readSummarySnapshot(days);
        if (cached) {
          summaryRef.current = cached;
          setSummary(cached);
        }
      }
      const saveSnapshot = preparePageSnapshot<DashboardSummary>(summarySnapshotKey(days));
      try {
        const data = await usageApi.getDashboardSummary(days);
        saveSnapshot(data);
        if (rangeRef.current !== days) return;
        summaryRef.current = data;
        setSummary(data);
        setError(null);
      } catch (err: unknown) {
        if (rangeRef.current !== days) return;
        const message = err instanceof Error ? err.message : t("dashboard.load_failed");
        const hasSummary = summaryRef.current !== null;
        if (!silent || !hasSummary) {
          setError(message);
        }
        if (!silent) {
          notify({ type: "error", message });
        }
      } finally {
        if (!silent && rangeRef.current === days) {
          setLoading(false);
        }
      }
    },
    [notify, t],
  );

  useEffect(() => {
    const handleVisibilityChange = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (pageVisible) void refresh(range);
  }, [pageVisible, refresh, range]);

  // Backend caches dashboard-summary for ~15s; poll slightly above that so
  // multi-tab remounts do not re-stampede request_logs aggregation.
  useInterval(
    () => {
      void refresh(range, true);
    },
    pageVisible ? 20_000 : null,
  );

  const kpi = summary?.kpi;
  const trends = summary?.trends;
  const meta = summary?.meta ?? {};
  const generatedAt = meta.generated_at
    ? new Date(meta.generated_at).toLocaleString()
    : t("dashboard.updated_fallback");
  const throughputSeries = useMemo(
    () => trends?.throughput_series ?? [],
    [trends?.throughput_series],
  );
  // Latest point is a rolling last-60s window from the API (not an empty new calendar minute).
  const latestThroughput = throughputSeries[throughputSeries.length - 1];
  const tenantRpm = latestThroughput?.rpm ?? 0;
  const tenantTpm = latestThroughput?.tpm ?? 0;
  const throughputAllTenants =
    meta.throughput_scope === "all_tenants" || Boolean(principal?.platform_admin);
  const tenantBreakdown = trends?.tenants ?? [];

  // 每格迷你趋势线的颜色跟随「外观 → 图表配色」：多彩时用该指标的身份色（chartTheme.metric：
  // 请求蓝、成功绿、Token 紫、费用琥珀、缓存青），标题前的图标块同色，与监控中心、账号详情是
  // 同一组颜色；强调色时都用强调色。失败请求始终是错误红。
  const {
    state: { mode },
  } = useTheme();
  // 订阅外观：图表配色变了要重新生成 option（颜色写在 option 里，不跟 CSS 变量走）。
  useChartAppearanceKey();
  const isDark = mode === "dark";
  const palette = chartPalette(isDark);
  const sparkColor = (identity: string) => (chartUsesIdentityColors() ? identity : palette.primary);
  const requestColor = sparkColor(palette.metric.requests);
  const successColor = sparkColor(palette.metric.success);
  const tokenColor = sparkColor(palette.metric.tokens);
  const costColor = sparkColor(palette.metric.cost);
  const cacheColor = sparkColor(palette.metric.cache);
  const totalRequestOption = useMemo(
    () => createSparklineOption(trends?.request_volume ?? [], requestColor, isDark),
    [isDark, requestColor, trends?.request_volume],
  );
  const successRateOption = useMemo(
    () => createSparklineOption(trends?.success_rate ?? [], successColor, isDark),
    [isDark, successColor, trends?.success_rate],
  );
  const totalTokenOption = useMemo(
    () => createSparklineOption(trends?.total_tokens ?? [], tokenColor, isDark),
    [isDark, tokenColor, trends?.total_tokens],
  );
  const totalCostOption = useMemo(
    () => createSparklineOption(trends?.total_cost ?? [], costColor, isDark),
    [isDark, costColor, trends?.total_cost],
  );
  const failedRequestOption = useMemo(
    () => createSparklineOption(trends?.failed_requests ?? [], palette.err, isDark),
    [isDark, palette.err, trends?.failed_requests],
  );
  const cacheRateOption = useMemo(
    () => createSparklineOption([], cacheColor, isDark),
    [isDark, cacheColor],
  );
  // Newer backends report a hit rate (reads over the prompt of the requests
  // that reported their cache use); older ones a share of cached tokens.
  const cacheView = readCacheRate(kpi);
  const cacheRate = cacheRatePercent(cacheView, (kpi?.input_tokens ?? 0) > 0);
  // 首次真正无数据时在数字槽位显示等高 Satin 行内微骨架（不显示 — / -- 或假 0）；
  // 已有数据时切今天 / 7 天 / 30 天或刷新维持 stale-while-revalidate，原地由 NumberFlow 平滑滚动。
  const kpiPending = loading && summary === null;
  const kpiSkeleton = <Skeleton data-dashboard-kpi-skeleton="true" className="h-7 w-24" rounded="lg" />;

  return (
    <div>
      <PageHeader
        title={t("shell.nav_dashboard")}
        description={t("dashboard.overview_hint", { time: generatedAt })}
        actions={
          <>
            <Tabs
              value={String(range)}
              onValueChange={(next) => setRange(Number(next) as DashboardRange)}
              size="default"
            >
              <TabsList>
                {([1, 7, 30] as DashboardRange[]).map((val) => (
                  <TabsTrigger key={val} value={String(val)}>
                    {t(RANGE_KEYS[val])}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Button
              variant="secondary"
              size="md"
              onClick={() => void refresh(range)}
              disabled={loading}
            >
              <Icon name="refresh-cw" size={16} className={loading ? "animate-spin" : ""} />
              {t("dashboard.refresh")}
            </Button>
          </>
        }
      />
      <div className="space-y-4">

      {error ? (
        <EmptyState
          scene="error"
          title={t("dashboard.load_failed")}
          description={error}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refresh(range)}
              disabled={loading}
            >
              <Icon name="refresh-cw" size={14} className={loading ? "animate-spin" : ""} />
              {t("dashboard.retry")}
            </Button>
          }
        />
      ) : null}

      {/*
        六格指标各是一张卡片，用间距分开，不再挤在一张卡里用分隔线隔开——和下面系统监控的
        网格是同一种结构，整页只有一层卡片。
      */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <DashboardKpiCard
          title={t("dashboard.total_requests")}
          value={kpiPending ? kpiSkeleton : <DashboardMetricValue value={kpi?.total_requests ?? 0} animated />}
          hint={
            range === 1
              ? t("dashboard.total_hint_today")
              : t("dashboard.total_hint_days", { count: range })
          }
          icon="activity"
          hue="blue"
          option={totalRequestOption}
        />
        <DashboardKpiCard
          title={t("dashboard.success_rate")}
          value={kpiPending ? kpiSkeleton : <AnimatedNumber value={kpi?.success_rate ?? 0} format={formatRate} />}
          hint={renderDashboardHint(
            "dashboard.success_hint",
            <DashboardMetricValue key="success" value={kpi?.success_requests ?? 0} />,
            <DashboardMetricValue key="failed" value={kpi?.failed_requests ?? 0} />,
          )}
          icon="circle-check"
          hue="emerald"
          option={successRateOption}
        />
        <DashboardKpiCard
          title={t("dashboard.total_tokens")}
          value={kpiPending ? kpiSkeleton : <DashboardMetricValue value={kpi?.total_tokens ?? 0} animated />}
          hint={renderDashboardHint(
            "dashboard.token_hint",
            <DashboardMetricValue key="input" value={kpi?.input_tokens ?? 0} />,
            <DashboardMetricValue key="output" value={kpi?.output_tokens ?? 0} />,
          )}
          icon="cpu"
          hue="violet"
          option={totalTokenOption}
        />
        <DashboardKpiCard
          title={t("dashboard.total_cost")}
          value={
            kpiPending ? (
              kpiSkeleton
            ) : (
              <DashboardMetricValue value={kpi?.total_cost ?? 0} variant="currency" animated />
            )
          }
          hint={t("dashboard.total_cost_hint")}
          icon="credit-card"
          hue="amber"
          option={totalCostOption}
        />
        <DashboardKpiCard
          title={t("dashboard.failed_requests")}
          value={kpiPending ? kpiSkeleton : <DashboardMetricValue value={kpi?.failed_requests ?? 0} animated />}
          hint={t("dashboard.failed_hint")}
          icon="triangle-alert"
          hue="rose"
          option={failedRequestOption}
        />
        <DashboardKpiCard
          title={t(
            cacheView.kind === "hit_rate" ? "dashboard.cache_hit_rate" : "dashboard.cache_rate",
          )}
          value={
            kpiPending ? (
              kpiSkeleton
            ) : cacheRate === null ? (
              <span
                aria-label={t("dashboard.cache_hit_rate_unknown")}
                className="inline-block min-h-[1em]"
              />
            ) : (
              <AnimatedNumber value={cacheRate} format={formatRate} />
            )
          }
          hint={
            cacheView.kind === "hit_rate"
              ? renderDashboardHint(
                  "dashboard.cache_hit_hint",
                  <DashboardMetricValue key="read" value={cacheView.readTokens} />,
                  <DashboardMetricValue key="write" value={cacheView.writeTokens} />,
                )
              : renderDashboardHint(
                  "dashboard.cache_hint",
                  <DashboardMetricValue key="cached" value={kpi?.cached_tokens ?? 0} />,
                  <DashboardMetricValue key="input" value={kpi?.input_tokens ?? 0} />,
                )
          }
          icon="layers"
          hue="teal"
          option={cacheRateOption}
        />
      </div>

      {canViewSystemMonitor ? (
        <SystemMonitorSection
          stats={stats}
          connected={connected}
          apiKeyCount={summary?.counts?.api_keys ?? 0}
        />
      ) : null}

      {/* 每台服务器的资源快照；GET /cluster 与系统监控同属 system.status.read。旧后端不显示。 */}
      {canViewSystemMonitor ? <ClusterNodesSection enabled={pageVisible} /> : null}

      <ThroughputTrendChart
        title={t("dashboard.throughput_title")}
        points={throughputSeries}
        rpm={tenantRpm}
        tpm={tenantTpm}
        // Series from dashboard-summary polling; latest point is rolling 60s RPM/TPM.
        connected={false}
        allTenantsScope={throughputAllTenants}
        tenants={tenantBreakdown}
      />
      </div>
    </div>
  );
}
