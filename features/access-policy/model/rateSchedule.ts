import { billingClockNow, type Pricing, type RateWindow } from "@code-proxy/api-client";

/** 分时段的倍率怎么算，和后端 internal/quota/rate_schedule.go 一一对应。 */

export const MINUTES_PER_DAY = 24 * 60;
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** "09:30" 是零点起的多少分钟；写法不对是 null。 */
export const clockMinutes = (raw: string): number | null => {
  if (raw === "24:00") return MINUTES_PER_DAY;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

export interface DaySpan {
  day: number;
  from: number;
  to: number;
}

/** 一段时段落在一周里的哪几块；跨过午夜的拆成两块，后半块在第二天。 */
export const windowSpans = ({ days, from, to }: Pick<RateWindow, "days" | "from" | "to">): DaySpan[] => {
  const start = clockMinutes(from);
  const end = clockMinutes(to);
  if (start === null || end === null || start === end) return [];
  return WEEKDAYS.filter((day) => !days?.length || days.includes(day)).flatMap((day): DaySpan[] =>
    start < end
      ? [{ day, from: start, to: end }]
      : [
          { day, from: start, to: MINUTES_PER_DAY },
          ...(end > 0 ? [{ day: (day % 7) + 1, from: 0, to: end }] : []),
        ],
  );
};

/** 这一刻按几倍算。 */
export const rateAt = (
  rate: number,
  schedule: readonly RateWindow[] | undefined,
  { day, minute }: { day: number; minute: number },
): number =>
  schedule?.find((window) =>
    windowSpans(window).some((span) => span.day === day && minute >= span.from && minute < span.to),
  )?.rate ?? rate;

/** 某一天从零点到零点依次是几倍，相邻一样的连成一段。 */
export const daySegments = (
  rate: number,
  schedule: readonly RateWindow[] | undefined,
  day: number,
): { from: number; to: number; rate: number }[] => {
  const spans = (schedule ?? [])
    .flatMap((window) => windowSpans(window).map((span) => ({ ...span, rate: window.rate })))
    .filter((span) => span.day === day);
  const edges = [...new Set([0, MINUTES_PER_DAY, ...spans.flatMap((span) => [span.from, span.to])])].sort((a, b) => a - b);
  const out: { from: number; to: number; rate: number }[] = [];
  for (let index = 0; index + 1 < edges.length; index += 1) {
    const [from, to] = [edges[index]!, edges[index + 1]!];
    const own = spans.find((span) => from >= span.from && from < span.to)?.rate ?? rate;
    const last = out.at(-1);
    if (last && last.rate === own) last.to = to;
    else out.push({ from, to, rate: own });
  }
  return out;
};

/** 和前面哪一段重叠；没有就是 -1。重叠时哪个算数只看先后，写的人看不出来，所以不许。 */
export const overlappingWindow = (windows: readonly Pick<RateWindow, "days" | "from" | "to">[], index: number): number => {
  const mine = windowSpans(windows[index]!);
  return windows
    .slice(0, index)
    .findIndex((other) =>
      windowSpans(other).some((a) => mine.some((b) => a.day === b.day && a.from < b.to && b.from < a.to)),
    );
};

/** 常用的几种「哪几天」。 */
export type DayPreset = "every" | "workdays" | "weekend" | "some";
export const PRESET_DAYS: Record<Exclude<DayPreset, "some">, number[]> = {
  every: [],
  workdays: [1, 2, 3, 4, 5],
  weekend: [6, 7],
};
export const dayPresetOf = (days: readonly number[]): DayPreset => {
  const key = [...days].sort((a, b) => a - b).join("");
  if (key === "" || key === "1234567") return "every";
  return key === "12345" ? "workdays" : key === "67" ? "weekend" : "some";
};

/** 「0.6 倍」；只给个别模型设过的写「按模型计费」，分时段的写此刻是几倍。 */
export const rateText = (t: (key: string, options?: Record<string, unknown>) => string, pricing: Pricing | undefined): string =>
  pricing?.["model-rates"]?.length && pricing.rate === undefined
    ? t("billing_rate.tag_by_model")
    : t("billing_rate.value", { rate: rateAt(pricing?.rate ?? 1, pricing?.schedule ?? [], billingClockNow()) });
