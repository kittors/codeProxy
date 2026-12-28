import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { MonitorBreakdownRow, MonitorOverview } from "@code-proxy/api-client";
import { GridTwoLineCell, NumberFlow } from "@code-proxy/ui";
import {
  formatMonitorCompact,
  formatMonitorCost,
  formatMonitorDuration,
  formatMonitorPercent,
} from "../model/monitorFormat";
import type { MonitorFilterDimension } from "../model/monitorQueryState";
import type { RankingBreakpoint, RankingColumn } from "./MonitorRankingTable";
import { MonitorSparkline } from "./MonitorSparkline";
import { successTextClass } from "./monitorTheme";

export interface RankingProps {
  overview: MonitorOverview;
  legacy: boolean;
  isDark: boolean;
  selected: readonly string[];
  onSelect: (dimension: MonitorFilterDimension, value: string) => void;
}

/** 窄屏按重要性收起次要列，而不是让表格横向滚出卡片：成功率、请求、耗时最后才收。 */
export const fromBreakpoint = (column: RankingColumn, minBreakpoint: RankingBreakpoint): RankingColumn => ({
  ...column,
  minBreakpoint,
});

export const shareOf = (row: MonitorBreakdownRow, totalRequests: number) =>
  totalRequests > 0 ? (row.requests / totalRequests) * 100 : 0;

const formatSharePercent = (value: number) => formatMonitorPercent(value, 1);
const formatSuccessPercent = (value: number) => formatMonitorPercent(value, value >= 99.995 ? 0 : 2);

/** 三张排行共用的指标列。 */
export function useCommonColumns(totalRequests: number, legacy: boolean) {
  const { t } = useTranslation();
  return useMemo(() => {
    const width = 96;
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
      width: width,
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
      width: width,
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
      width: width,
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
      width: 104,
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
  }, [legacy, t, totalRequests]);
}

export function trendColumn(header: string, color: string): RankingColumn {
  return {
    key: "trend",
    header,
    align: "right",
    width: 112,
    render: (row) =>
      row.trend.length > 0 ? (
        <MonitorSparkline
          values={row.trend}
          failed={row.trend_failed}
          color={color}
          className="ml-auto h-7 w-24"
        />
      ) : null,
  };
}
