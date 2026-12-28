import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "@code-proxy/ui/icons";
import {
  Button,
  Callout,
  EmptyState,
  surface,
  useChartAppearanceKey,
  useTheme,
} from "@code-proxy/ui";
import { useAuth } from "@app/providers/AuthProvider";
import { ActivityHeatmapCard, FlowSankeyCard } from "./components/FlowHeatmapCards";
import { FailureCard } from "./components/FailureCard";
import { InFlightCard } from "./components/InFlightCard";
import { LatencyCard } from "./components/LatencyCard";
import { MonitorSkeleton } from "./components/MonitorSkeleton";
import { MonitorToolbar } from "./components/MonitorToolbar";
import { NowCard } from "./components/NowCard";
import { RankingsCard } from "./components/RankingsCard";
import { TrendCard } from "./components/TrendCard";
import { useMonitorInFlight } from "./hooks/useMonitorInFlight";
import { useMonitorOverview } from "./hooks/useMonitorOverview";
import { useMonitorQueryState } from "./hooks/useMonitorQueryState";
import { useMonitorRealtime } from "./hooks/useMonitorRealtime";
import { isLegacyRangeSupported } from "./model/legacyOverview";
import { computeMonitorHealth } from "./model/monitorHealth";
import "./monitor.css";

/**
 * 监控中心：自上而下回答三个问题——现在正常吗（健康评分与实时流量一张卡、在途请求），
 * 哪里出了问题（六个指标带趋势一张卡、耗时分布、失败分析），量和钱花在哪（模型 / 渠道 /
 * 门户用户排行一张卡、流向、活跃时段）。排行里点任意一行即按它筛选整页，地址栏同步，链接可直接分享。
 */
export function MonitorPage() {
  const { t } = useTranslation();
  const {
    state: { mode: themeMode },
  } = useTheme();
  const isDark = themeMode === "dark";
  // 图表颜色写在 echarts option 里，外观的图表配色变了（另一个标签页里改的）要整组重建。
  const chartAppearanceKey = useChartAppearanceKey();
  const { can } = useAuth();
  const view = useMonitorQueryState();
  const { query } = view;
  const data = useMonitorOverview(query, view.refreshSeconds);
  const legacy = data.mode === "legacy";
  const realtime = useMonitorRealtime(
    { consumers: query.consumers, models: query.models, channels: query.channels },
    !legacy,
  );
  // 面板跟随最新发布、不跟随后端：只有后端在概览里声明了在途列表，才去取、才显示这张卡。
  const inFlight = useMonitorInFlight(
    !legacy && data.overview?.capabilities.inFlightRequests === true,
  );

  // 旧后端只能按天聚合：地址栏里若是分钟 / 小时级范围，切到「今天」。
  const { setRange } = view;
  useEffect(() => {
    if (legacy && !isLegacyRangeSupported(query.range)) setRange("today");
  }, [legacy, query.range, setRange]);

  const overview = data.overview;
  const health = useMemo(() => (overview ? computeMonitorHealth(overview) : null), [overview]);
  // 已有数据时切范围 / 切筛选 / 自动刷新严格保持 stale-while-revalidate：绝不盖毛玻璃加载遮罩或闪半透明，
  // 顶部工具栏「更新中」与刷新旋转图标给出轻量反馈，新数据落盘后由 NumberFlow / ShareBar / Sparkline 原地平滑过渡。
  const shared = { legacy, isDark };
  const activeFilters = useMemo(
    () => ({
      consumers: query.consumers,
      models: query.models,
      channels: query.channels,
    }),
    [query.channels, query.consumers, query.models],
  );

  return (
    <div>
      <MonitorToolbar
        query={query}
        overview={overview}
        legacy={legacy}
        refreshing={data.refreshing}
        error={data.error}
        updatedAt={data.updatedAt}
        refreshSeconds={view.refreshSeconds}
        onRangeChange={view.setRange}
        onFilterChange={view.setFilter}
        onClearFilters={view.clearFilters}
        onRefreshSecondsChange={view.setRefreshSeconds}
        onRefresh={data.refresh}
      />

      {legacy ? (
        <Callout tone="info" className="mb-4">
          {t("monitor_center.legacy_notice")}
        </Callout>
      ) : null}

      {overview && health ? (
        <div key={chartAppearanceKey} className="mc-page">
          <NowCard
            report={health}
            legacy={legacy}
            realtime={realtime.realtime}
            unavailable={legacy || realtime.unavailable}
            isDark={isDark}
          />
          {inFlight.unavailable ? null : (
            <InFlightCard
              inFlight={inFlight.inFlight}
              receivedAt={inFlight.receivedAt}
              error={inFlight.error}
            />
          )}
          <TrendCard overview={overview} {...shared} />
          <div className="mc-pair">
            <LatencyCard overview={overview} {...shared} />
            <FailureCard
              overview={overview}
              legacy={legacy}
              canViewDetail={can("request_logs.content.read")}
              activeFilters={activeFilters}
              onSelect={view.toggleFilter}
            />
          </div>
          <RankingsCard
            overview={overview}
            {...shared}
            selected={activeFilters}
            onSelect={view.toggleFilter}
          />
          <div className="mc-pair" data-ratio="3-2">
            <FlowSankeyCard overview={overview} {...shared} />
            <ActivityHeatmapCard overview={overview} {...shared} />
          </div>
        </div>
      ) : data.error ? (
        <section className={surface({ radius: "xl" })} role="alert">
          <EmptyState
            fill
            scene="error"
            title={t("monitor_center.load_failed")}
            description={data.error}
            action={
              <Button size="sm" variant="secondary" onClick={data.refresh}>
                <RefreshCw size={14} aria-hidden="true" />
                {t("monitor_center.retry")}
              </Button>
            }
          />
        </section>
      ) : (
        <MonitorSkeleton />
      )}
    </div>
  );
}
