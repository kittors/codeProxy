import type { QuotaResetEvent } from "@code-proxy/api-client";
import type { PoolReset, QuotaResets } from "../data/quotaResetsApi";
import { dayOffset } from "../shell/deskTime";

/** 往前画多少天：三周，手机上每天还能有十几个像素。 */
export const RESET_DAYS = 21;

/** 重置卡不会让额度回来，它是一张能自己挑时间用的券。 */
export type ResetKind = "direct" | "card";

/** 一次重置：账号池里看到的、公开页面记下的，或者两边说的是同一次。 */
export interface ResetMark {
  id: string;
  kind: ResetKind;
  /** 哪一天，本地日期。公开页面只有确认的日期，用那天中午代表。 */
  dayMs: number;
  /** 账号池看到的时刻；没有就是只有消息。 */
  pool?: { startedMs: number; endedMs: number; share: number };
  event?: QuotaResetEvent;
}

/** 台账的日期是北京时间的日历日，不带时区；按「那一天」画，不换算。 */
function noonOf(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day, 12).getTime();
}

const daysApart = (a: number, b: number) => Math.abs(dayOffset(a, b));

/**
 * 把两边合成一条时间线，新的在前。确认往往比到账晚几小时到一天，所以差一天以内的直接重置算同一次；
 * 一次到账只配一条消息，配最近的那条。
 */
export function mergeResets(data: QuotaResets | null | undefined): ResetMark[] {
  const events = data?.news?.events ?? [];
  const taken = new Set<string>();
  const seen = (data?.pool?.resets ?? []).flatMap((reset: PoolReset): ResetMark[] => {
    const startedMs = Date.parse(reset.started_at);
    const endedMs = Date.parse(reset.ended_at);
    if (!Number.isFinite(startedMs) || !Number.isFinite(endedMs)) return [];
    const event = events
      .filter(
        (item) =>
          item.kind === "direct" &&
          !taken.has(item.id) &&
          daysApart(noonOf(item.date), startedMs) <= 1,
      )
      .sort(
        (a, b) => daysApart(noonOf(a.date), startedMs) - daysApart(noonOf(b.date), startedMs),
      )[0];
    if (event) taken.add(event.id);
    return [
      {
        id: `pool-${reset.started_at}`,
        kind: "direct",
        dayMs: startedMs,
        pool: { startedMs, endedMs, share: reset.share },
        event,
      },
    ];
  });
  const told = events
    .filter((event) => !taken.has(event.id) && Number.isFinite(noonOf(event.date)))
    .map(
      (event): ResetMark => ({
        id: event.id,
        kind: event.kind === "card" ? "card" : "direct",
        dayMs: noonOf(event.date),
        event,
      }),
    );
  return [...seen, ...told].sort((a, b) => b.dayMs - a.dayMs);
}

export interface ResetDay {
  key: string;
  dayMs: number;
  marks: ResetMark[];
}

/** 最近 RESET_DAYS 天，从早到晚，最后一格是今天。 */
export function resetDays(marks: readonly ResetMark[], now: number): ResetDay[] {
  const today = new Date(now);
  return Array.from({ length: RESET_DAYS }, (_, index) => {
    const at = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (RESET_DAYS - 1 - index),
      12,
    );
    const dayMs = at.getTime();
    return {
      key: `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`,
      dayMs,
      marks: marks.filter((mark) => dayOffset(mark.dayMs, dayMs) === 0),
    };
  });
}

/** 上游一般一两个小时内把所有账号发完；过了这么久还不满，就是只发给了一部分。 */
const ROLLING_MS = 3 * 60 * 60_000;
const FULL_SHARE = 0.995;

export type ResetHeadline =
  | { kind: "none" }
  | { kind: "rolling"; mark: ResetMark; percent: number }
  /** days：0 是今天，1 是昨天。clock 只有账号池亲眼看到时才有。 */
  | { kind: "done"; mark: ResetMark; days: number; clockMs?: number };

/** 最上面那句：最近一次直接回满是什么时候。重置卡不算，发了卡额度也没回来。 */
export function resetHeadline(marks: readonly ResetMark[], now: number): ResetHeadline {
  const mark = marks.find((item) => item.kind === "direct");
  if (!mark) return { kind: "none" };
  if (mark.pool && mark.pool.share < FULL_SHARE && now - mark.pool.endedMs < ROLLING_MS) {
    return { kind: "rolling", mark, percent: Math.round(mark.pool.share * 100) };
  }
  return {
    kind: "done",
    mark,
    days: Math.max(0, -dayOffset(mark.dayMs, now)),
    clockMs: mark.pool?.startedMs,
  };
}

/** 账号池跟上了没有：给最近一次重置补一句。 */
export function poolEcho(
  mark: ResetMark,
  hasPool: boolean,
  now: number,
): { key: "full" | "part" | "waiting" | null; percent?: number } {
  if (mark.pool) {
    return mark.pool.share >= FULL_SHARE
      ? { key: "full" }
      : { key: "part", percent: Math.round(mark.pool.share * 100) };
  }
  // 账号池的读数只留八天，再早的没看到不能说明什么；而且确认之后一天内到账都算正常。
  return { key: hasPool && -dayOffset(mark.dayMs, now) <= 1 ? "waiting" : null };
}
