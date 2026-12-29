import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatCompactNumber, formatInteger, formatUsd } from "@code-proxy/domain";
import { NumberFlow } from "@code-proxy/ui";
import type { ChartDataResponse } from "../data/types";
import type { SpendDay, SpendMetric } from "./spendSeries";

const METRICS: readonly SpendMetric[] = ["cost", "requests", "tokens"];

export const formatMetric = (metric: SpendMetric, value: number) =>
  metric === "cost"
    ? formatUsd(value)
    : metric === "tokens"
      ? formatCompactNumber(value)
      : formatInteger(value);

const FORMAT: Record<SpendMetric, (value: number) => string> = {
  cost: (value) => formatMetric("cost", value),
  requests: (value) => formatMetric("requests", value),
  tokens: (value) => formatMetric("tokens", value),
};

/** 卡片底部那条走势：只看形状，不标数，具体每天多少在下面的柱图里。 */
function Trend({ days, metric }: { days: readonly SpendDay[]; metric: SpendMetric }) {
  const path = useMemo(() => {
    const top = Math.max(...days.map((day) => day[metric]), 0);
    if (top <= 0 || days.length < 2) return null;
    const step = 100 / (days.length - 1);
    const at = (index: number) => 30 - (days[index][metric] / top) * 26;
    let line = `M0 ${at(0).toFixed(2)}`;
    for (let i = 1; i < days.length; i += 1) {
      const mid = (i - 0.5) * step;
      line += `C${mid.toFixed(2)} ${at(i - 1).toFixed(2)} ${mid.toFixed(2)} ${at(i).toFixed(2)} ${(i * step).toFixed(2)} ${at(i).toFixed(2)}`;
    }
    return `${line}V32H0Z`;
  }, [days, metric]);
  return path ? (
    <svg className="dk-stat-trend" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <path d={path} />
    </svg>
  ) : null;
}

/**
 * 这段时间的几个总数。费用、请求、Token 三块同时是开关：点哪块，下面的柱图和排行就按哪个算，
 * 颜色也跟着走，不用再找一排单独的切换按钮。
 */
export function SpendTiles({
  data,
  days,
  metric,
  costs,
  onMetric,
}: {
  data: ChartDataResponse | null;
  days: readonly SpendDay[];
  metric: SpendMetric;
  /** 花了多少钱给不给看；不给看就没有「费用」这一块。 */
  costs: boolean;
  onMetric: (metric: SpendMetric) => void;
}) {
  const { t, i18n } = useTranslation();
  const stats = data?.stats;
  const totals: Record<SpendMetric, number> = {
    cost: stats?.total_cost ?? 0,
    requests: stats?.total ?? 0,
    tokens: stats?.total_tokens ?? 0,
  };
  // 有请求却一个会话都没有，是客户端没报会话号；写个 0 会让人以为数错了。
  const sessionsUnknown = Boolean(stats && stats.total > 0 && !stats.total_sessions);
  const rate = stats && stats.total > 0 ? Math.floor(stats.success_rate * 10) / 10 : null;
  const percent = useMemo(() => {
    const format = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 1 });
    return (value: number) => `${format.format(value)}%`;
  }, [i18n.resolvedLanguage]);
  return (
    <div
      className="dk-stats"
      data-short={sessionsUnknown ? "" : undefined}
      data-costs={costs ? undefined : "none"}
      data-testid="portal-spend-summary"
    >
      <div className="contents" role="group" aria-label={t("portal_desk.metric_label")}>
        {METRICS.filter((item) => costs || item !== "cost").map((item) => (
          <button
            key={item}
            type="button"
            className="dk-stat"
            data-metric={item}
            aria-pressed={item === metric}
            onClick={() => onMetric(item)}
          >
            <span className="dk-stat-label">{t(`portal_desk.metric.${item}`)}</span>
            <strong>
              <NumberFlow value={totals[item]} format={FORMAT[item]} />
            </strong>
            <Trend days={days} metric={item} />
          </button>
        ))}
      </div>
      <div
        className="dk-stat"
        data-metric="rate"
        data-tone={rate === null ? "none" : rate >= 95 ? "ok" : rate >= 80 ? "low" : "out"}
      >
        <span className="dk-stat-label">{t("portal_desk.stat_success")}</span>
        <strong>{rate === null ? "—" : <NumberFlow value={rate} format={percent} />}</strong>
      </div>
      {sessionsUnknown ? null : (
        <div className="dk-stat" data-metric="sessions">
          <span className="dk-stat-label">{t("portal_desk.stat_sessions")}</span>
          <strong>
            <NumberFlow value={stats?.total_sessions ?? 0} format={FORMAT.requests} />
          </strong>
        </div>
      )}
    </div>
  );
}
