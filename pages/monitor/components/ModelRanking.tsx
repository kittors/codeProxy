import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { MonitorBreakdownRow } from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { EmptyState, GridTwoLineCell } from "@code-proxy/ui";
import { useModelPerformanceColumns } from "./ModelPerformanceColumns";
import { MonitorRankingTable, ShareBar, type RankingColumn } from "./MonitorRankingTable";
import { metricColor } from "./monitorTheme";
import {
  fromBreakpoint,
  shareOf,
  trendColumn,
  useCommonColumns,
  type RankingProps,
} from "./rankingColumns";

/** 模型性能榜：哪个模型用得多、哪个慢、哪个贵、哪个在出错。 */
export const ModelRanking = memo(function ModelRanking({
  overview,
  legacy,
  isDark,
  selected,
  onSelect,
}: RankingProps) {
  const { t } = useTranslation();
  const totalRequests = overview.summary.current.requests;
  const columns = useCommonColumns(totalRequests, legacy);
  const performance = useModelPerformanceColumns();
  const requestsColor = metricColor("requests", isDark);
  const rows = overview.models.rows;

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

  return rows.length === 0 ? (
    <EmptyState
      compact
      scene="chart"
      title={t("monitor_center.empty.title")}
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
  );
});
