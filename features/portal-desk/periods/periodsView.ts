import type { ResetPeriods, VendorPeriods } from "../data/resetPeriodsApi";

/** 一次重置占到这么多，就当成整个账号池一起进入了新的一轮。 */
const WHOLE = 0.6;
/** 比这还小的重置不画，免得账号很多时每天都挂着一滴。 */
const SPECK = 0.03;

export interface PeriodDay {
  key: string;
  dayMs: number;
  when: "past" | "today" | "ahead";
  taken: number | null;
  reset: number;
  early: number;
  due?: { atMs: number; share: number; returns: number };
  /** 费用没给看时没有 cost。 */
  mine?: { requests: number; tokens: number; cost?: number };
}

const dayMsOf = (day: string): number => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date).getTime();
};

/** 一天一格：过去 shown 天（含今天），接着将来 7 天。 */
export function periodDays(
  periods: ResetPeriods,
  vendor: VendorPeriods,
  shown: number,
): PeriodDay[] {
  const days = periods.days ?? [];
  const from = Math.max(0, days.length - shown);
  const past = days.slice(from).map((day, offset): PeriodDay => {
    const at = from + offset;
    const { mine } = vendor;
    return {
      key: day,
      dayMs: dayMsOf(day),
      when: at === days.length - 1 ? "today" : "past",
      taken: vendor.taken[at] ?? null,
      reset: vendor.reset[at] ?? 0,
      early: vendor.early[at] ?? 0,
      mine: mine && {
        requests: mine.requests[at] ?? 0,
        tokens: mine.tokens[at] ?? 0,
        cost: mine.cost.length > 0 ? (mine.cost[at] ?? 0) : undefined,
      },
    };
  });
  // 今天晚些时候到的也算「将要」，和已经发生的画在同一格。
  const dueOn = new Map(
    vendor.due.map((due) => [
      due.day,
      { atMs: Date.parse(due.at), share: due.share, returns: due.returns },
    ]),
  );
  for (const day of past) if (day.when === "today") day.due = dueOn.get(day.key);
  const ahead = (periods.ahead ?? []).map(
    (day): PeriodDay => ({
      key: day,
      dayMs: dayMsOf(day),
      when: "ahead",
      taken: null,
      reset: 0,
      early: 0,
      due: dueOn.get(day),
    }),
  );
  return [...past, ...ahead];
}

export type DropKind = "reset" | "early" | "due";

/** 这一格上面挂哪种水滴、多大（0–1）。过去看重置了多少，将来看会到期多少。 */
export function dropOf(day: PeriodDay): { kind: DropKind; share: number } | null {
  if (day.reset >= SPECK) {
    return { kind: day.early >= day.reset / 2 ? "early" : "reset", share: Math.min(1, day.reset) };
  }
  if (day.due && day.due.share >= SPECK) return { kind: "due", share: Math.min(1, day.due.share) };
  return null;
}

/** 整个账号池一起重新开始的那天，画一条竖线把两轮分开。 */
export const startsRound = (day: PeriodDay): boolean => day.reset >= WHOLE;

export interface PeriodSummary {
  used?: number;
  /** 最近要回来的一次。 */
  next?: { atMs: number; returns: number };
  /** 看得到的将来一共回来多少。 */
  total: number;
  mine?: { cost?: number; requests: number; round: boolean };
}

/** 标题下面那几句：接下来回来多少，自己这一轮用了多少。各账号步调不一致时没有「一轮」，按近 7 天算。 */
export function periodSummary(
  vendor: VendorPeriods,
  days: readonly PeriodDay[],
  now: number,
): PeriodSummary {
  const coming = vendor.due
    .map((due) => ({ atMs: Date.parse(due.at), returns: due.returns }))
    .filter((due) => due.atMs > now && due.returns >= 0.5)
    .sort((a, b) => a.atMs - b.atMs);
  const past = days.filter((day) => day.when !== "ahead");
  const start = past.map(startsRound).lastIndexOf(true);
  const round = start >= 0;
  const counted = past.slice(round ? start : -7).flatMap((day) => (day.mine ? [day.mine] : []));
  return {
    used: vendor.used_percent,
    next: coming[0],
    total: Math.min(
      100,
      coming.reduce((sum, due) => sum + due.returns, 0),
    ),
    mine:
      counted.length > 0
        ? {
            cost: counted.some((day) => day.cost !== undefined)
              ? counted.reduce((sum, day) => sum + (day.cost ?? 0), 0)
              : undefined,
            requests: counted.reduce((sum, day) => sum + day.requests, 0),
            round,
          }
        : undefined,
  };
}

/** 柱子有多高，0–1。用掉的再少也看得到一点；最高的那天到顶。 */
export function barHeights(values: readonly (number | null | undefined)[], floor = 0): number[] {
  const top = Math.max(floor, ...values.map((value) => value ?? 0));
  return values.map((value) => (value && top > 0 ? Math.max(0.05, value / top) : 0));
}

/** 先看自己用得最多的那家（费用没给看就按请求数）；都没用过就看第一家。 */
export function startingVendor(vendors: readonly VendorPeriods[]): string {
  const spent = ({ mine }: VendorPeriods) =>
    (mine?.cost.length ? mine.cost : (mine?.requests ?? [])).reduce((sum, value) => sum + value, 0);
  return vendors.reduce((best, vendor) => (spent(vendor) > spent(best) ? vendor : best)).vendor;
}

/** 百分数：很小的写「<1%」，十以内留一位小数。 */
export function formatShare(percent: number, language?: string): string {
  if (percent > 0 && percent < 1) return "<1%";
  const digits = percent < 10 ? 1 : 0;
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(percent)}%`;
}
