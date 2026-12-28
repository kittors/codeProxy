import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, UserRound } from "@code-proxy/ui/icons";
import type { MonitorBreakdownRow } from "@code-proxy/api-client";
import { chartUsesIdentityColors, EmptyState, GridTwoLineCell, iconHueClass } from "@code-proxy/ui";
import { MonitorRankingTable, ShareBar, type RankingColumn } from "./MonitorRankingTable";
import { metricColor } from "./monitorTheme";
import {
  fromBreakpoint,
  shareOf,
  trendColumn,
  useCommonColumns,
  type RankingProps,
} from "./rankingColumns";

/** 门户用户排行：谁在用、用了多少、花了多少。按门户用户合并名下所有 API Key。 */
export const ConsumerRanking = memo(function ConsumerRanking({
  overview,
  legacy,
  isDark,
  selected,
  onSelect,
}: RankingProps) {
  const { t } = useTranslation();
  const totalRequests = overview.summary.current.requests;
  const columns = useCommonColumns(totalRequests, legacy);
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
      fromBreakpoint(columns.latency, "lg"),
      fromBreakpoint(columns.tokens, "md"),
      columns.cost,
      fromBreakpoint(trendColumn(t("monitor_center.ranking.trend"), shareColor), "md"),
    ],
    [columns, shareColor, t],
  );

  return rows.length === 0 ? (
    <EmptyState
      compact
      scene="people"
      title={t("monitor_center.empty.title")}
    />
  ) : (
    <MonitorRankingTable
      rows={rows}
      total={overview.consumers.total}
      selected={selected}
      onSelect={legacy ? undefined : handleSelect}
      primary={renderPrimary}
      columns={tableColumns}
    />
  );
});
