import {
  formatCompactNumber,
  formatCompactUsd,
  formatInteger,
  formatPercent,
  formatUsd,
} from "@code-proxy/domain";
import type { BoardMetric } from "./board";
import type { DaySpan } from "./spans";
import { dayStartMs } from "./timeline";

/** 百分比：十以上写整数，十以下留一位；用了但不到 0.1% 时写明，不写成 0。 */
export function formatShare(value: number): string {
  if (value > 0 && value < 0.1) return "<0.1%";
  return formatPercent(value, { digits: value < 10 ? 1 : 0, trimTrailingZero: true });
}

export const formatCost = (value: number): string =>
  value >= 10_000
    ? formatCompactUsd(value, { maximumFractionDigits: 1, minimumFractionDigits: 0 })
    : formatUsd(value);

/** 成功率：0–1 的失败比例折成百分比。 */
export const formatSuccess = (requests: number, failures: number): string =>
  formatPercent((1 - failures / requests) * 100, { digits: 1, trimTrailingZero: true });

export const formatCount = (value: number): string =>
  value < 100_000
    ? formatInteger(value)
    : formatCompactNumber(value, { maximumFractionDigits: 1, minimumFractionDigits: 0 });

export function formatMetric(metric: BoardMetric, value: number): string {
  if (metric === "share") return formatShare(value);
  return metric === "cost" ? formatCost(value) : formatCount(value);
}

/**
 * 格子只有三四十像素宽：看得出量级就够，准确的数在悬停提示里。小到写不下的占比留空，只看颜色，
 * 不然按用户看时满屏都是「<1%」。柱子图的刻度也用这个写法。
 */
export function formatCell(metric: BoardMetric, value: number): string {
  if (metric === "share") {
    if (value > 0 && value < 0.1) return "";
    return formatShare(value >= 1 ? Math.round(value) : value);
  }
  // 只有一位整数时才留小数：「1.5K」和「17K」一样宽，「16.5K」窄格子就写不下了。
  const lead = value >= 1_000 ? value / 1_000 ** Math.floor(Math.log10(value) / 3) : value;
  const short = formatCompactNumber(value, {
    threshold: 1_000,
    maximumFractionDigits: lead < 10 ? 1 : 0,
    minimumFractionDigits: 0,
    standardMaximumFractionDigits: metric === "cost" && value < 1 ? 1 : 0,
  });
  return metric === "cost" ? `$${short}` : short;
}

/** 日期写法跟随界面语言；day 是后端的本地日期。 */
export const dayLabel = (day: string, locale: string): string =>
  new Date(dayStartMs(day)).toLocaleDateString(locale, { month: "numeric", day: "numeric" });

export const dayTitle = (day: string, locale: string): string =>
  new Date(dayStartMs(day)).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    weekday: "short",
  });

/** 一列说的是哪天；一周一列时写起止两天。 */
export const spanTitle = (days: readonly string[], span: DaySpan, locale: string): string =>
  span.from === span.to
    ? dayTitle(days[span.from], locale)
    : `${dayLabel(days[span.from], locale)} – ${dayLabel(days[span.to], locale)}`;

export const momentLabel = (ms: number, locale: string): string =>
  new Date(ms).toLocaleString(locale, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
