import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { MonitorBreakdownRow } from "@code-proxy/api-client";
import { EmptyState, GridTwoLineCell } from "@code-proxy/ui";
import { ChannelIdentityLabel } from "@features/request-log-viewer";
import { LevelDot } from "@features/monitor-widgets/monitorVisuals";
import { MONITOR_CHANNEL_MIN_REQUESTS } from "../model/monitorHealth";
import { MonitorRankingTable, type RankingColumn } from "./MonitorRankingTable";
import { metricColor, successLevel } from "./monitorTheme";
import { fromBreakpoint, trendColumn, useCommonColumns, type RankingProps } from "./rankingColumns";

/** 渠道健康：每个渠道（AI 账号 / 供应商）的成功率与耗时，坏渠道一眼可见。 */
export const ChannelRanking = memo(function ChannelRanking({
  overview,
  legacy,
  isDark,
  selected,
  onSelect,
}: RankingProps) {
  const { t } = useTranslation();
  const totalRequests = overview.summary.current.requests;
  const columns = useCommonColumns(totalRequests, legacy);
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
        width: 200,
        widthAt: { sm: 268 },
        render: () => null,
      },
      columns.requests,
      columns.success,
      fromBreakpoint(columns.latency, "sm"),
      fromBreakpoint(columns.tokens, "lg"),
      fromBreakpoint(columns.cost, "md"),
      fromBreakpoint(trendColumn(t("monitor_center.ranking.trend"), requestsColor), "md"),
    ],
    [columns, requestsColor, t],
  );

  return legacy ? (
    <EmptyState
      compact
      scene="update"
      title={t("monitor_center.needs_upgrade")}
      description={t("monitor_center.channels.upgrade_hint")}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      compact
      scene="route"
      title={t("monitor_center.empty.title")}
    />
  ) : (
    <MonitorRankingTable
      rows={rows}
      total={overview.channels.total}
      selected={selected}
      onSelect={handleSelect}
      primary={renderPrimary}
      columns={tableColumns}
    />
  );
});
