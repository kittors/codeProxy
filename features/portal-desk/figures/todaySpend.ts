import type { ChartDataResponse, PublicUsageSummaryResponse } from "../data/types";
import type { TankSpend } from "../tank/QuotaTank";
import { localDateKey } from "../spend/spendSeries";
import { recentDailySpend } from "../tank/quotaReadings";

/** 水箱要的消费：今天花了多少、近几天平均多少。没给看的那项是 null。 */
export function todaySpend(
  summary: PublicUsageSummaryResponse | null,
  chart: ChartDataResponse | null,
  now: number,
): TankSpend {
  const today = localDateKey(new Date(now));
  const charted = chart?.heatmap_series?.find((point) => point.date === today)?.cost ?? 0;
  return {
    // 旧后端的汇总里没有 display，沿用图表里的那一天；新后端以汇总为准，图表里的费用可能没给看。
    today: summary?.display ? (summary.stats?.quota_cost ?? null) : chart ? charted : null,
    recentDaily: recentDailySpend(chart?.heatmap_series, now),
  };
}
