import type { ChartDataResponse } from "../data/types";

export type SpendMetric = "cost" | "requests" | "tokens";

export interface SpendDay {
  /** 本地日期 YYYY-MM-DD，和后端 heatmap_series 的键一致。 */
  date: string;
  atMs: number;
  requests: number;
  sessions: number;
  tokens: number;
  cost: number;
}

export function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 从今天往前数 count 天，没有用量的日子补成 0：缺一天和那天没用是同一件事。 */
export function buildSpendDays(
  series: ChartDataResponse["heatmap_series"],
  count: number,
  now: number,
): SpendDay[] {
  const byDate = new Map((series ?? []).map((point) => [point.date, point]));
  const today = new Date(now);
  return Array.from({ length: count }, (_, index) => {
    const at = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - index));
    const date = localDateKey(at);
    const point = byDate.get(date);
    return {
      date,
      atMs: at.getTime(),
      requests: point?.requests ?? 0,
      sessions: point?.sessions ?? 0,
      tokens: point?.tokens ?? 0,
      cost: point?.cost ?? 0,
    };
  });
}

export interface RankedShare {
  id: string;
  name: string;
  value: number;
  /** 占全部的比例，0–1。 */
  share: number;
  /** 相对第一名的长度，0–1。 */
  length: number;
}

/** 按选中的口径从多到少排；一点没用到的不列。 */
export function rankShares(
  items: readonly { id: string; name: string; requests: number; tokens: number; cost?: number }[],
  metric: SpendMetric,
): RankedShare[] {
  const valued = items
    .map((item) => ({ id: item.id, name: item.name, value: item[metric] ?? 0 }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = valued.reduce((sum, item) => sum + item.value, 0);
  const top = valued[0]?.value ?? 0;
  return valued.map((item) => ({ ...item, share: item.value / total, length: item.value / top }));
}
