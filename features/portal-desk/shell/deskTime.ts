import type { TFunction } from "i18next";
import type { QuotaReading } from "../tank/quotaReadings";

const dayKey = (at: Date) => `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`;

/** 相对今天差几天：昨天是 -1，明天是 1。 */
export function dayOffset(atMs: number, now: number): number {
  const at = new Date(atMs);
  const today = new Date(now);
  const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  return Math.round((midnight(at) - midnight(today)) / 86_400_000);
}

export const formatClock = (atMs: number, language?: string) =>
  new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(atMs);

export const formatDay = (atMs: number, language?: string) =>
  new Intl.DateTimeFormat(language, { month: "long", day: "numeric" }).format(atMs);

/** 「14:20」「明天 14:20」「12 月 30 日 14:20」：离现在越近写得越短。 */
export function formatMoment(atMs: number, now: number, language?: string): string {
  const offset = dayOffset(atMs, now);
  const clock = formatClock(atMs, language);
  if (offset === 0) return clock;
  if (Math.abs(offset) === 1) {
    const word = new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(offset, "day");
    return `${word} ${clock}`;
  }
  return `${formatDay(atMs, language)} ${clock}`;
}

/** 日期分组的标题：今天、昨天，再早写日期。 */
export function formatDayHeading(atMs: number, now: number, language?: string): string {
  const offset = dayOffset(atMs, now);
  if (offset === 0 || offset === -1) {
    const word = new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(offset, "day");
    return word.charAt(0).toLocaleUpperCase(language) + word.slice(1);
  }
  return new Intl.DateTimeFormat(language, { month: "long", day: "numeric", weekday: "short" }).format(atMs);
}

export const localDayKey = (atMs: number) => dayKey(new Date(atMs));

export function describeReset(
  item: Pick<QuotaReading, "period" | "resetsAtMs" | "exactReset">,
  now: number,
  language: string | undefined,
  t: TFunction,
): string | null {
  if (item.period === "lifetime") return t("portal_desk.reset.lifetime");
  if (item.exactReset && item.resetsAtMs !== undefined && item.resetsAtMs > now) {
    return t("portal_desk.reset.at", { time: formatMoment(item.resetsAtMs, now, language) });
  }
  // 还没开始的 5 小时窗口没有重置时刻：从下一次请求算起。
  if (item.period === "5h") return t("portal_desk.reset.next_request");
  return t(`portal_desk.reset.${item.period}`);
}

/** 两句话接在一起时中间放什么：中文句号后不空格，其他语言空一格。 */
export const sentenceGap = (language?: string): string => (language?.startsWith("zh") ? "" : " ");
