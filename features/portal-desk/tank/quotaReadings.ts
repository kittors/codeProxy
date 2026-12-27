import { configuredQuotaCells, normalizeQuotaMatrix, QUOTA_WINDOWS } from "@code-proxy/api-client";
import type { PublicQuotaScope, PublicUsageLimits } from "../data/types";

export type QuotaPeriod = "5h" | "day" | "week" | "month";
export type QuotaUnit = "usd" | "requests" | "tokens";

/** 水箱的一格读数：一个会重置的周期额度，或一个用完为止的总额度。 */
export interface QuotaReading {
  key: string;
  scope: "account" | "key" | null;
  /** lifetime 是总额度，只减不恢复。 */
  period: QuotaPeriod | "lifetime";
  unit: QuotaUnit;
  used: number;
  limit: number;
  remaining: number;
  /** 还剩的比例，0–1。 */
  left: number;
  startsAtMs?: number;
  resetsAtMs?: number;
  /**
   * 重置时刻是后端给的（5 小时窗口），还是按日历推的。后端按它自己的时区切日、周、月，
   * 浏览器可能在别的时区，所以推出来的只说「明天」「下周一」，不写几点。
   */
  exactReset: boolean;
}

const DAY_MS = 24 * 60 * 60_000;

const parseTime = (value: string | null | undefined): number | undefined => {
  if (!value) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
};

/** 日、周（周一起）、月的起止，按浏览器的日历。 */
export function calendarWindow(period: "day" | "week" | "month", now: number) {
  const today = new Date(now);
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (period === "day") {
    const end = new Date(midnight);
    end.setDate(end.getDate() + 1);
    return { start: midnight.getTime(), end: end.getTime() };
  }
  if (period === "week") {
    const start = new Date(midnight);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start: start.getTime(), end: end.getTime() };
  }
  return {
    start: new Date(today.getFullYear(), today.getMonth(), 1).getTime(),
    end: new Date(today.getFullYear(), today.getMonth() + 1, 1).getTime(),
  };
}

function reading(
  base: Pick<QuotaReading, "key" | "scope" | "period" | "unit"> & { used: number; limit: number },
  bounds: { start?: number; end?: number; exact: boolean },
): QuotaReading {
  const remaining = Math.max(0, base.limit - base.used);
  return {
    ...base,
    remaining,
    left: base.limit > 0 ? Math.min(1, remaining / base.limit) : 0,
    startsAtMs: bounds.start,
    resetsAtMs: bounds.end,
    exactReset: bounds.exact,
  };
}

const UNIT = { cost: "usd", requests: "requests", tokens: "tokens" } as const;

/** 整张额度表：金额、次数、Token 各有 5 小时、日、周、月和总额五格，填了哪格就有哪道限制。 */
function readingsFromTable(scope: PublicQuotaScope, now: number): QuotaReading[] {
  const used = normalizeQuotaMatrix(scope["quota-usage"]?.total);
  const readings = configuredQuotaCells(normalizeQuotaMatrix(scope["quota-limits"])).map((cell) => {
    const { metric, window: period, value: limit } = cell;
    const start = period === "5h" ? parseTime(scope["quota-usage"]?.["five-hour-window-start"]) : undefined;
    const end = period === "5h" ? parseTime(scope["quota-usage"]?.["five-hour-resets-at"]) : undefined;
    const calendar = period === "5h" || period === "lifetime" ? null : calendarWindow(period, now);
    const key = `${scope.scope}-${period}`;
    return reading(
      {
        key: metric === "cost" ? key : `${key}-${metric}`,
        scope: scope.scope,
        period,
        unit: UNIT[metric],
        used: used[metric][period],
        limit,
      },
      { start: start ?? calendar?.start, end: end ?? calendar?.end, exact: end !== undefined },
    );
  });
  // 按周期从短到长排，同一周期里金额在前。
  return readings.sort((a, b) => QUOTA_WINDOWS.indexOf(a.period) - QUOTA_WINDOWS.indexOf(b.period));
}

function readingsFromPeriods(scope: PublicQuotaScope, now: number): QuotaReading[] {
  return scope["period-spending"]
    .filter((item) => item.limit > 0)
    .map((item) => {
      const start = parseTime(item.window_start);
      const end = parseTime(item.resets_at);
      const period = item.period as QuotaPeriod;
      const calendar = period === "5h" ? null : calendarWindow(period, now);
      return reading(
        {
          key: `${scope.scope}-${period}`,
          scope: scope.scope,
          period,
          unit: "usd",
          used: item.used,
          limit: item.limit,
        },
        { start: start ?? calendar?.start, end: end ?? calendar?.end, exact: end !== undefined },
      );
    });
}

/**
 * 把后端的额度换成一列读数。新后端在每个 scope 里给整张额度表；旧后端把它拆在两处：
 * period-spending 只有按周期的金额，按次数的和总额在 limits 里，少读一处就会把有上限说成没有。
 */
export function buildQuotaReadings(
  limits: PublicUsageLimits | null | undefined,
  scopes: readonly PublicQuotaScope[] | null | undefined,
  now: number,
): QuotaReading[] {
  if (scopes?.length && scopes.every((scope) => scope["quota-limits"])) {
    return scopes.flatMap((scope) => readingsFromTable(scope, now));
  }
  const readings = (scopes ?? []).flatMap((scope) => readingsFromPeriods(scope, now));
  if (!limits) return readings;
  const today = { ...calendarWindow("day", now), exact: false };
  const add = (
    key: string,
    limit: number | undefined,
    used: number | undefined,
    unit: QuotaReading["unit"],
    period: QuotaReading["period"],
  ) => {
    if (typeof limit !== "number" || limit <= 0) return;
    // 每日金额两处都有，period-spending 那份分得清是账号的还是 Key 的，以它为准。
    if (readings.some((item) => item.unit === unit && item.period === period)) return;
    readings.push(
      reading(
        { key, scope: null, period, unit, used: used ?? 0, limit },
        period === "day" ? today : { exact: false },
      ),
    );
  };
  add("daily-spending", limits["daily-spending-limit"], limits["daily-spending-used"], "usd", "day");
  add("spending", limits["spending-limit"], limits["spending-used"], "usd", "lifetime");
  add("daily-limit", limits["daily-limit"], limits["daily-used"], "requests", "day");
  add("total-quota", limits["total-quota"], limits["total-used"], "requests", "lifetime");
  return readings;
}

const LOW = 0.2;

/** 同一种单位里，剩得最少的那一道先卡住人。 */
const least = (readings: readonly QuotaReading[]): QuotaReading | undefined =>
  readings.reduce<QuotaReading | undefined>(
    (best, item) =>
      !best ||
      item.remaining < best.remaining ||
      (item.remaining === best.remaining && item.left < best.left)
        ? item
        : best,
    undefined,
  );

/**
 * 最先卡住用户的那一格：请求要同时过每一道额度，所以「还能用多少」就是剩得最少的那一道。
 * 金额、次数、Token 之间没法比大小：有用完的先说它；平时说金额，次数或 Token 快见底、
 * 比金额更紧时才轮到它们。
 */
export function tightestReading(readings: readonly QuotaReading[]): QuotaReading | null {
  const spent = readings.find((item) => item.remaining <= 0);
  if (spent) return spent;
  const money = least(readings.filter((item) => item.unit === "usd"));
  const others = (["requests", "tokens"] as const).flatMap(
    (unit) => least(readings.filter((item) => item.unit === unit)) ?? [],
  );
  const scarcest = others.reduce<QuotaReading | undefined>(
    (best, item) => (!best || item.left < best.left ? item : best),
    undefined,
  );
  if (!money) return scarcest ?? null;
  return scarcest && scarcest.left < LOW && scarcest.left < money.left ? scarcest : money;
}

export type QuotaTone = "ok" | "low" | "out";

export const quotaTone = (item: Pick<QuotaReading, "left" | "remaining">): QuotaTone =>
  item.remaining <= 0 ? "out" : item.left < LOW ? "low" : "ok";

export type QuotaPace =
  /** 照这个窗口到现在的平均速度，重置前会用完。 */
  | { kind: "runs-out"; atMs: number }
  | { kind: "lasts" }
  /** 总额度没有重置，按近几天的平均估还能用几天。 */
  | { kind: "days"; days: number };

/** 窗口刚开始时用得多一点就会推出「马上用完」，过了十分之一再估。 */
const MIN_ELAPSED_SHARE = 0.1;

export function quotaPace(
  item: QuotaReading,
  now: number,
  recentDailySpend?: number | null,
): QuotaPace | null {
  if (item.remaining <= 0) return null;
  if (item.period === "lifetime") {
    if (item.unit !== "usd" || !recentDailySpend || recentDailySpend <= 0) return null;
    return { kind: "days", days: Math.max(1, Math.floor(item.remaining / recentDailySpend)) };
  }
  const { startsAtMs: start, resetsAtMs: end } = item;
  if (start === undefined || end === undefined || end <= start || now <= start || now >= end) return null;
  if ((now - start) / (end - start) < MIN_ELAPSED_SHARE || item.used <= 0) return null;
  const atMs = now + item.remaining / (item.used / (now - start));
  return atMs < end ? { kind: "runs-out", atMs } : { kind: "lasts" };
}

/** 从今天往前（不含今天）最多 7 天的平均消费；一天都没用过就没有估计。 */
export function recentDailySpend(
  series: readonly { date: string; cost: number }[] | undefined,
  now: number,
): number | null {
  if (!series?.length) return null;
  const midnight = calendarWindow("day", now).start;
  const since = midnight - 7 * DAY_MS;
  let total = 0;
  let first = midnight;
  for (const point of series) {
    const at = new Date(`${point.date}T00:00:00`).getTime();
    if (!Number.isFinite(at) || at < since || at >= midnight || point.cost <= 0) continue;
    total += point.cost;
    first = Math.min(first, at);
  }
  const days = Math.round((midnight - first) / DAY_MS);
  return total > 0 && days > 0 ? total / days : null;
}
