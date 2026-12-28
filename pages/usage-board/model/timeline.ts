import type { UsageBoardPeriod, UsageBoardTotals, UsageBoardWindow } from "@code-proxy/api-client";

/** 所有账号共用的时间轴：左端是范围第一天的零点，右端留出接下来几天，看得到各自什么时候重置。 */
export interface TimeAxis {
  startMs: number;
  endMs: number;
  nowMs: number;
}

const DAY_MS = 86_400_000;

export const dayStartMs = (day: string): number => new Date(`${day}T00:00:00`).getTime();

export function buildAxis(days: string[], windows: UsageBoardWindow[], nowMs: number): TimeAxis {
  const startMs = days.length > 0 ? dayStartMs(days[0]) : nowMs - DAY_MS;
  // 只看跑着的周期还剩多久；月额度剩二十几天，不能让它把前面几周压成一条线。
  const ahead = Math.min(8 * DAY_MS, (nowMs - startMs) / 2);
  const due = windows.flatMap((w) =>
    w.periods.filter((p) => !p.ended_at).map((p) => Date.parse(p.due_at)),
  );
  const endMs = Math.max(nowMs + DAY_MS / 2, Math.min(nowMs + ahead, Math.max(nowMs, ...due)));
  return { startMs, endMs, nowMs };
}

export const axisPercent = (axis: TimeAxis, ms: number): number =>
  ((ms - axis.startMs) / (axis.endMs - axis.startMs)) * 100;

/** 刻度落在零点上，间隔按范围取 1、2、7、14 天，从今天往回数，今天总在刻度上。 */
export function axisTicks(axis: TimeAxis, days: string[]): string[] {
  const step = days.length <= 7 ? 1 : days.length <= 14 ? 2 : days.length <= 30 ? 5 : 14;
  return days.filter(
    (_, index) => (days.length - 1 - index) % step === 0 && dayStartMs(days[index]) >= axis.startMs,
  );
}

/**
 * 单个账号的时间轴：从第一个周期画起，每个周期都宽得看清曲线，放不下就横着滚。
 * width 是画布至少多宽；每天多少像素看周期长短，5 小时的一天能有四五格，月额度一天只要一点点。
 */
export function buildDetailAxis(
  days: string[],
  window: UsageBoardWindow,
  nowMs: number,
): { axis: TimeAxis; width: number; perDay: number } {
  const first = window.periods[0];
  const axis = buildAxis(days, [window], nowMs);
  if (first) {
    const from = new Date(Math.max(axis.startMs, Date.parse(first.started_at)));
    axis.startMs = from.setHours(0, 0, 0, 0);
  }
  const perDay = Math.min(480, Math.max(14, 240 / (window.window_seconds / 86_400)));
  return { axis, perDay, width: ((axis.endMs - axis.startMs) / DAY_MS) * perDay };
}

/** 横着滚的时间轴上隔多久写一个刻度：挨得最近也不会叠在一起。返回每个刻度的时刻。 */
export function detailTicks(axis: TimeAxis, perDay: number): number[] {
  const hours = [6, 12, 24, 48, 168, 336].find((step) => (step / 24) * perDay >= 72) ?? 336;
  const ticks: number[] = [];
  // 按本地时间一格一格往后走：夏令时那天的零点也落在零点上。
  const at = new Date(axis.startMs);
  // 最右边那个要是写不下就不写，不留半截日期。
  const lastMs = axis.endMs - (40 / perDay) * DAY_MS;
  while (at.getTime() < lastMs) {
    ticks.push(at.getTime());
    at.setHours(at.getHours() + hours);
  }
  return ticks;
}

/** 余量分档和额度条一致：用掉不到四成正常，八成以上吃紧。 */
export type PeriodTone = "healthy" | "warning" | "danger" | "unknown";

export const periodTone = (used: number | null): PeriodTone =>
  used === null ? "unknown" : used <= 40 ? "healthy" : used <= 80 ? "warning" : "danger";

export interface PeriodBlock {
  id: string;
  startMs: number;
  /** 实际结束的时刻；还在跑的到预定重置为止。 */
  endMs: number;
  dueMs: number;
  running: boolean;
  early: boolean;
  used: number | null;
  usage: UsageBoardTotals | null;
  tone: PeriodTone;
  /** 累计已用的折线：x 是在周期里走到几成，y 是已用百分比。 */
  curve: Array<{ x: number; y: number }>;
}

export function periodBlock(period: UsageBoardPeriod, nowMs: number): PeriodBlock {
  const startMs = Date.parse(period.started_at);
  const dueMs = Date.parse(period.due_at);
  const running = !period.ended_at;
  const endMs = period.ended_at ? Date.parse(period.ended_at) : dueMs;
  const used = typeof period.used_percent === "number" ? period.used_percent : null;
  return {
    id: period.started_at,
    startMs,
    endMs,
    dueMs,
    running,
    used,
    early: period.early === true,
    usage: period.usage ?? null,
    tone: periodTone(used),
    curve:
      used === null
        ? []
        : periodCurve(period.used_by_day, used, startMs, endMs, Math.min(endMs, nowMs)),
  };
}

/**
 * 一天之内按匀速画：读数只留了每天的最低点。半路才开始看着的账号，前面那段用了多少说不出是哪天
 * 用的，就从起点直接连到第一个有读数的日子。
 */
function periodCurve(
  byDay: Record<string, number> | undefined,
  used: number,
  startMs: number,
  endMs: number,
  untilMs: number,
): PeriodBlock["curve"] {
  const span = Math.max(1, endMs - startMs);
  const at = (ms: number) => Math.min(1, Math.max(0, (ms - startMs) / span));
  const days = Object.keys(byDay ?? {}).sort();
  const points = [{ x: 0, y: 0 }];
  let total = Math.max(0, used - days.reduce((acc, day) => acc + (byDay?.[day] ?? 0), 0));
  for (const day of days) {
    const from = dayStartMs(day);
    // 闲着等第一次使用的那几天记在下一个周期名下，但落在它开始之前。
    if (from + DAY_MS <= startMs) continue;
    points.push({ x: at(Math.max(from, startMs)), y: total });
    total += byDay?.[day] ?? 0;
    points.push({ x: at(Math.min(from + DAY_MS, untilMs)), y: total });
  }
  points.push({ x: at(untilMs), y: used });
  return points;
}

/** 用掉一成以上才推算整个周期值多少钱：样本太小时一个大请求就能让结果翻倍。 */
export function projectedAllowance(block: Pick<PeriodBlock, "used" | "usage">): number | null {
  if (block.used === null || block.used < 10 || !block.usage || block.usage.cost <= 0) return null;
  return (block.usage.cost / block.used) * 100;
}
