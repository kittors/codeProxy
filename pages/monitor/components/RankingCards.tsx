import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Boxes, KeyRound, Network, UserRound, Users } from "@code-proxy/ui/icons";
import type { MonitorBreakdownRow, MonitorOverview } from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import {
  Card,
  GridTwoLineCell,
  NumberFlow,
  NumberFlowText,
  chartUsesIdentityColors,
  iconHueClass,
} from "@code-proxy/ui";
import { ChannelIdentityLabel } from "@features/request-log-viewer";
import { LevelDot } from "@features/monitor-widgets/monitorVisuals";
import {
  formatMonitorCompact,
  formatMonitorCost,
  formatMonitorCount,
  formatMonitorDuration,
  formatMonitorPercent,
  formatMonitorStamp,
} from "../model/monitorFormat";
import { MONITOR_CHANNEL_MIN_REQUESTS } from "../model/monitorHealth";
import { modelPerformanceCoverage } from "../model/modelPerformance";
import type { MonitorFilterDimension } from "../model/monitorQueryState";
import { MonitorCardTitle, MonitorInlineNotice } from "./MonitorCardTitle";
import { useModelPerformanceColumns } from "./ModelPerformanceColumns";
import {
  MonitorRankingTable,
  ShareBar,
  type RankingBreakpoint,
  type RankingColumn,
} from "./MonitorRankingTable";
import { MonitorSparkline } from "./MonitorSparkline";
import { metricColor, successLevel, successTextClass } from "./monitorTheme";

interface RankingCardProps {
  overview: MonitorOverview;
  legacy: boolean;
  loading: boolean;
  isDark: boolean;
  selected: readonly string[];
  onSelect: (dimension: MonitorFilterDimension, value: string) => void;
}

/** 窄屏按重要性收起次要列，而不是让表格横向滚出卡片：成功率、请求、耗时最后才收。 */
const fromBreakpoint = (column: RankingColumn, minBreakpoint: RankingBreakpoint): RankingColumn => ({
  ...column,
  minBreakpoint,
});

const shareOf = (row: MonitorBreakdownRow, totalRequests: number) =>
  totalRequests > 0 ? (row.requests / totalRequests) * 100 : 0;

const formatSharePercent = (value: number) => formatMonitorPercent(value, 1);
const formatSuccessPercent = (value: number) => formatMonitorPercent(value, value >= 99.995 ? 0 : 2);

/** 两列布局里的渠道 / 门户用户表按最长值给紧凑列宽，避免首位数字或单位被裁切。 */
function useCommonColumns(totalRequests: number, legacy: boolean, compact = false) {
  const { t } = useTranslation();
  return useMemo(() => {
    const width = compact ? 80 : 96;
    const requests: RankingColumn = {
      key: "requests",
      header: t("monitor_center.ranking.requests"),
      align: "right",
      width,
      render: (row) => (
        <GridTwoLineCell
          align="end"
          className="tabular-nums"
          primary={
            <span className="font-medium text-sn-label">
              <NumberFlow value={row.requests} format={formatMonitorCompact} />
            </span>
          }
          secondary={
            <span className="text-2xs text-sn-label3">
              <NumberFlow value={shareOf(row, totalRequests)} format={formatSharePercent} />
            </span>
          }
        />
      ),
    };
    const success: RankingColumn = {
      key: "success",
      header: t("monitor_center.ranking.success_rate"),
      align: "right",
      width: compact ? 80 : width,
      render: (row) =>
        legacy ? null : (
          <GridTwoLineCell
            align="end"
            className="h-9"
            primary={
              <span
                className={`font-medium tabular-nums ${successTextClass(row.success_rate, row.requests)}`}
                title={t("monitor_center.ranking.failed_count", { count: row.failed })}
              >
                <NumberFlow value={row.success_rate} format={formatSuccessPercent} />
              </span>
            }
          />
        ),
    };
    const latency: RankingColumn = {
      key: "latency",
      header: t("monitor_center.ranking.latency_avg"),
      align: "right",
      width: compact ? 84 : width,
      render: (row) =>
        row.latency_avg_ms > 0 ? (
          <GridTwoLineCell
            align="end"
            className="h-9"
            primary={
              <span className="tabular-nums text-sn-label2">
                <NumberFlow value={row.latency_avg_ms} format={formatMonitorDuration} />
              </span>
            }
          />
        ) : null,
    };
    const tokens: RankingColumn = {
      key: "tokens",
      header: t("monitor_center.ranking.tokens"),
      align: "right",
      width: compact ? 80 : width,
      render: (row) => (
        <GridTwoLineCell
          align="end"
          className="h-9"
          primary={
            <span className="tabular-nums text-sn-label2">
              <NumberFlow value={row.total_tokens} format={formatMonitorCompact} />
            </span>
          }
        />
      ),
    };
    const cost: RankingColumn = {
      key: "cost",
      header: t("monitor_center.ranking.cost"),
      align: "right",
      width: compact ? 96 : 104,
      render: (row) =>
        legacy ? null : (
          <GridTwoLineCell
            align="end"
            className="h-9"
            primary={
              <span className="tabular-nums text-sn-label2">
                <NumberFlow value={row.cost} format={formatMonitorCost} />
              </span>
            }
          />
        ),
    };
    return { requests, success, latency, tokens, cost };
  }, [compact, legacy, t, totalRequests]);
}

function trendColumn(header: string, color: string, compact = false): RankingColumn {
  return {
    key: "trend",
    header,
    align: "right",
    width: compact ? 56 : 112,
    render: (row) =>
      row.trend.length > 0 ? (
        <MonitorSparkline
          values={row.trend}
          failed={row.trend_failed}
          color={color}
          className={`ml-auto h-7 ${compact ? "w-10" : "w-24"}`}
        />
      ) : null,
  };
}

/** 模型性能榜：哪个模型用得多、哪个慢、哪个贵、哪个在出错。 */
export const ModelLeaderboardCard = memo(function ModelLeaderboardCard({
  overview,
  legacy,
  loading,
  isDark,
  selected,
  onSelect,
}: RankingCardProps) {
  const { t } = useTranslation();
  const totalRequests = overview.summary.current.requests;
  const columns = useCommonColumns(totalRequests, legacy);
  const performance = useModelPerformanceColumns();
  const requestsColor = metricColor("requests", isDark);
  const rows = overview.models.rows;
  const coverage = modelPerformanceCoverage(overview);
  const coverageNote = coverage
    ? t("monitor_center.ranking.performance_coverage", { since: formatMonitorStamp(coverage) })
    : null;

  const handleSelect = useCallback(
    (key: string) => onSelect("models", key),
    [onSelect],
  );

  const renderPrimary = useCallback(
    (row: MonitorBreakdownRow) => (
      <GridTwoLineCell
        primary={
          <span className="flex w-full min-w-0 items-center gap-2">
            <span className="grid size-5 shrink-0 place-items-center" aria-hidden="true">
              <VendorIcon modelId={row.label} size={16} />
            </span>
            <span className="truncate font-medium text-sn-label">{row.label}</span>
          </span>
        }
        primaryClassName="w-full"
        secondary={<ShareBar share={shareOf(row, totalRequests)} color={requestsColor} />}
        secondaryClassName="w-full"
      />
    ),
    [requestsColor, totalRequests],
  );

  const tableColumns = useMemo<RankingColumn[]>(
    () => [
      {
        key: "model",
        header: t("monitor_center.models.model"),
        width: 160,
        widthAt: { xl: 224 },
        render: () => null,
      },
      columns.requests,
      columns.success,
      fromBreakpoint(columns.latency, "sm"),
      performance.firstToken,
      performance.speed,
      performance.firstTokenPer1k,
      fromBreakpoint(columns.tokens, "lg"),
      fromBreakpoint(columns.cost, "md"),
      fromBreakpoint(trendColumn(t("monitor_center.ranking.trend"), requestsColor), "md"),
    ],
    [columns, performance, requestsColor, t],
  );

  return (
    <Card
      title={
        <MonitorCardTitle
          icon={Boxes}
          label={t("monitor_center.models.title")}
          note={
            <>
              <NumberFlowText
                effect="fade"
                template={t("monitor_center.ranking.count_models", {
                  count: overview.models.total,
                  skipInterpolation: true,
                })}
                tokens={{ count: { value: overview.models.total, format: formatMonitorCount } }}
              />
              {coverageNote ? ` · ${coverageNote}` : null}
            </>
          }
        />
      }
      loading={loading}
    >
      {rows.length === 0 ? (
        <MonitorInlineNotice
          icon={Boxes}
          title={t("monitor_center.empty.title")}
          className="py-8"
        />
      ) : (
        <MonitorRankingTable
          rows={rows}
          total={overview.models.total}
          selected={selected}
          onSelect={legacy ? undefined : handleSelect}
          primary={renderPrimary}
          columns={tableColumns}
        />
      )}
    </Card>
  );
});

/** 渠道健康：每个渠道（AI 账号 / 供应商）的成功率与耗时，坏渠道一眼可见。 */
export const ChannelHealthCard = memo(function ChannelHealthCard({
  overview,
  legacy,
  loading,
  isDark,
  selected,
  onSelect,
}: RankingCardProps) {
  const { t } = useTranslation();
  const totalRequests = overview.summary.current.requests;
  const columns = useCommonColumns(totalRequests, legacy, true);
  const requestsColor = metricColor("requests", isDark);
  const rows = overview.channels.rows;

  const handleSelect = useCallback(
    (key: string) => onSelect("channels", key),
    [onSelect],
  );

  const renderPrimary = useCallback(
    (row: MonitorBreakdownRow) => {
      const level = successLevel(row.success_rate);
      const idle = row.requests < MONITOR_CHANNEL_MIN_REQUESTS;
      return (
        <GridTwoLineCell
          className="h-9"
          primary={
            <span className="flex w-full min-w-0 items-center gap-2">
              {/* 空闲点与 LevelDot 一样：多彩风格加一圈淡光晕，简约风格只有实心点。 */}
              {idle ? (
                <span
                  className="size-2 shrink-0 rounded-full bg-sn-label-off colorful:ring-4 colorful:ring-sn-label-off/15"
                  role="img"
                  aria-label={t("monitor_center.channels.status_idle")}
                  title={t("monitor_center.channels.status_idle")}
                />
              ) : (
                <LevelDot level={level} label={t(`monitor_center.channels.status_${level}`)} />
              )}
              <ChannelIdentityLabel
                name={row.label || t("monitor_center.unknown_channel")}
                provider={row.provider}
                authType={row.auth_type}
                apiLabel={t("request_logs.auth_type_api")}
                oauthLabel={t("request_logs.auth_type_oauth")}
                nameClassName="text-sm font-medium text-sn-label"
              />
            </span>
          }
          primaryClassName="w-full"
        />
      );
    },
    [t],
  );

  const tableColumns = useMemo<RankingColumn[]>(
    () => [
      {
        key: "channel",
        header: t("monitor_center.channels.channel"),
        width: 224,
        widthAt: { sm: 268 },
        render: () => null,
      },
      columns.requests,
      columns.success,
      fromBreakpoint(columns.latency, "sm"),
      fromBreakpoint(trendColumn(t("monitor_center.ranking.trend"), requestsColor, true), "sm"),
    ],
    [columns, requestsColor, t],
  );

  return (
    <Card
      title={
        <MonitorCardTitle
          icon={Network}
          label={t("monitor_center.channels.title")}
          note={
            legacy ? undefined : (
              <NumberFlowText
                effect="fade"
                template={t("monitor_center.ranking.count_channels", {
                  count: overview.channels.total,
                  skipInterpolation: true,
                })}
                tokens={{ count: { value: overview.channels.total, format: formatMonitorCount } }}
              />
            )
          }
        />
      }
      loading={loading}
      className="h-full"
    >
      {legacy ? (
        <MonitorInlineNotice
          icon={Network}
          title={t("monitor_center.needs_upgrade")}
          description={t("monitor_center.channels.upgrade_hint")}
        />
      ) : rows.length === 0 ? (
        <MonitorInlineNotice
          icon={Network}
          title={t("monitor_center.empty.title")}
          className="py-8"
        />
      ) : (
        <MonitorRankingTable
          rows={rows}
          total={overview.channels.total}
          selected={selected}
          onSelect={handleSelect}
          initialLimit={8}
          primary={renderPrimary}
          columns={tableColumns}
        />
      )}
    </Card>
  );
});

/** 门户用户排行：谁在用、用了多少、花了多少。按门户用户合并名下所有 API Key。 */
export const ConsumerLeaderboardCard = memo(function ConsumerLeaderboardCard({
  overview,
  legacy,
  loading,
  isDark,
  selected,
  onSelect,
}: RankingCardProps) {
  const { t } = useTranslation();
  const totalRequests = overview.summary.current.requests;
  const columns = useCommonColumns(totalRequests, legacy, true);
  const rows = overview.consumers.rows;
  // 占比细条：多彩图表沿用 Token 紫（这张表的身份色），强调色图表和模型榜一样用请求色（即强调色）。
  const shareColor = metricColor(chartUsesIdentityColors() ? "tokens" : "requests", isDark);

  const handleSelect = useCallback(
    (key: string) => onSelect("consumers", key),
    [onSelect],
  );

  const renderPrimary = useCallback(
    (row: MonitorBreakdownRow) => {
      const Icon = row.kind === "end_user" ? UserRound : KeyRound;
      return (
        <GridTwoLineCell
          primary={
            <span className="flex w-full min-w-0 items-center gap-2">
              <Icon
                size={14}
                className={`shrink-0 text-sn-label3 ${iconHueClass(Icon)}`}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-sn-label">
                {row.label || t("monitor_center.unnamed_consumer")}
              </span>
              {row.key_hint ? (
                <span className="shrink-0 text-2xs text-sn-label3">
                  <span className="font-mono leading-none">{row.key_hint}</span>
                </span>
              ) : null}
            </span>
          }
          primaryClassName="w-full"
          secondary={<ShareBar share={shareOf(row, totalRequests)} color={shareColor} />}
          secondaryClassName="w-full"
        />
      );
    },
    [shareColor, t, totalRequests],
  );

  const tableColumns = useMemo<RankingColumn[]>(
    () => [
      {
        key: "consumer",
        header: t("monitor_center.consumers.consumer"),
        width: 144,
        widthAt: { sm: 176 },
        render: () => null,
      },
      columns.requests,
      fromBreakpoint(columns.success, "sm"),
      fromBreakpoint(columns.tokens, "md"),
      columns.cost,
    ],
    [columns, t],
  );

  return (
    <Card
      title={
        <MonitorCardTitle
          icon={Users}
          label={t("monitor_center.consumers.title")}
          note={
            <NumberFlowText
              effect="fade"
              template={t("monitor_center.ranking.count_consumers", {
                count: overview.consumers.total,
                skipInterpolation: true,
              })}
              tokens={{ count: { value: overview.consumers.total, format: formatMonitorCount } }}
            />
          }
        />
      }
      loading={loading}
      className="h-full"
    >
      {rows.length === 0 ? (
        <MonitorInlineNotice
          icon={Users}
          title={t("monitor_center.empty.title")}
          className="py-8"
        />
      ) : (
        <MonitorRankingTable
          rows={rows}
          total={overview.consumers.total}
          selected={selected}
          onSelect={legacy ? undefined : handleSelect}
          initialLimit={8}
          primary={renderPrimary}
          columns={tableColumns}
        />
      )}
    </Card>
  );
});
