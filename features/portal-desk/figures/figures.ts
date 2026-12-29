import type { PublicQuotaLeft, PublicUsageSummaryResponse } from "../data/types";

/** 剩下的一道额度：剩多少，属于哪个周期。 */
export interface FigureLeft {
  unit: "usd" | "requests" | "tokens";
  left: number;
  period: PublicQuotaLeft["window"];
  shared: boolean;
  resetsAtMs?: number;
}

export type Figure =
  | { id: "today-usage"; cost: number; requests: number; tokens?: number }
  /** left 是 null 就是没有这种限制。 */
  | { id: "requests-left"; left: FigureLeft | null }
  /** 有总额度时说总额度；also 是比它先用完的那道周期额度，没有就是 null。 */
  | { id: "balance"; left: FigureLeft | null; also: FigureLeft | null };

const UNIT = { cost: "usd", requests: "requests", tokens: "tokens" } as const;

const toLeft = (item: PublicQuotaLeft): FigureLeft => {
  const at = item["resets-at"] ? Date.parse(item["resets-at"]) : Number.NaN;
  return {
    unit: UNIT[item.metric],
    left: Math.max(0, item.left),
    period: item.window,
    shared: item.shared === true,
    ...(Number.isFinite(at) ? { resetsAtMs: at } : {}),
  };
};

/** 请求要同时过每一道额度，剩得最少的那道才是「还能用多少」。 */
const least = (items: readonly FigureLeft[]): FigureLeft | null =>
  items.reduce<FigureLeft | null>((best, item) => (!best || item.left < best.left ? item : best), null);

/**
 * 「今天用了 / 还可以请求 / 还剩」三个数。管理员没让看的不出现；全都没让看、或者旧后端没给这份数据
 * 时是空的，整张卡都不画。
 */
export function buildFigures(summary: PublicUsageSummaryResponse | null | undefined): Figure[] {
  const display = summary?.display;
  if (!summary || !display) return [];
  const left = (summary["quota-left"] ?? []).map(toLeft);
  const of = (unit: FigureLeft["unit"]) => left.filter((item) => item.unit === unit);
  const figures: Figure[] = [];
  if (display["today-usage"]) {
    figures.push({
      id: "today-usage",
      cost: summary.stats?.quota_cost ?? 0,
      requests: summary.stats?.total_calls ?? 0,
      tokens: summary.stats?.total_tokens,
    });
  }
  if (display["requests-left"]) {
    // 没限次数、只限了 Token 时说 Token：那才是会用完的那个。
    figures.push({ id: "requests-left", left: least(of("requests")) ?? least(of("tokens")) });
  }
  if (display.balance) {
    const money = of("usd");
    const total = money.find((item) => item.period === "lifetime") ?? null;
    const periodic = least(money.filter((item) => item.period !== "lifetime"));
    const also = total && periodic && periodic.left < total.left ? periodic : null;
    figures.push({ id: "balance", left: total ?? periodic, also });
  }
  return figures;
}
