import type { InFlightUsage, QuotaMetric } from "@code-proxy/api-client";
import {
  formatCompactNumber,
  formatCompactUsd,
  formatInteger,
  formatUsd,
} from "@code-proxy/domain";

const safeAmount = (value: number | null | undefined): number =>
  Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;

/**
 * 按度量格式化一个额度或用量：花费是美元，请求次数是整数，Token 数量级大，
 * 一万以上用 K / M / B 缩写（表格里 12,500,000 这种长串既占地方又难比较）。
 */
export const formatQuotaAmount = (
  metric: QuotaMetric,
  value: number | null | undefined,
  options: { compact?: boolean } = {},
): string => {
  const amount = safeAmount(value);
  if (metric === "cost") {
    // 列表格子很窄：一千美元以上缩写成 $1.2K，否则 "$612.4 / $1,000" 会被截断。
    if (options.compact && amount >= 1000) {
      return formatCompactUsd(amount, {
        threshold: 1000,
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
      });
    }
    return formatUsd(amount, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  if (metric === "tokens" || options.compact) {
    return formatCompactNumber(amount, {
      threshold: 10_000,
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
      standardMaximumFractionDigits: 0,
    });
  }
  return formatInteger(amount);
};

/** 消费事实（今日、累计花了多少）精确到分；额度上限是整美元，用 formatQuotaAmount。 */
export const formatUsdAmount = (value: number | null | undefined): string =>
  formatUsd(safeAmount(value), { fractionDigits: 2 });

export type UsageTone = "healthy" | "warning" | "danger";

/**
 * 在途预留在一个度量上的量。准入检查把它和已用加在一起比上限，所以格子的占比与颜色
 * 都按两者之和算。在途请求对每个窗口都算数（每个窗口都包含此刻），所以与窗口无关。
 */
export const inFlightAmount = (inFlight: InFlightUsage | undefined, metric: QuotaMetric): number => {
  if (!inFlight) return 0;
  if (metric === "cost") return inFlight.cost;
  if (metric === "tokens") return inFlight.tokens;
  return inFlight.requests;
};

/** 按显示精度是 0 的预留不提：还没有计费历史的 Key，花费与 Token 的预留就是 0。 */
export const showsInFlight = (metric: QuotaMetric, amount: number): boolean =>
  metric === "cost" ? amount >= 0.005 : amount >= 1;

/** 用量占比：上限为 0（不限制）时没有占比。 */
export const usageRatio = (used: number | null | undefined, limit: number): number =>
  limit > 0 ? safeAmount(used) / limit : 0;

/** 用满（≥100%）红色，接近上限（≥80%）琥珀，其余正常。 */
export const usageTone = (ratio: number): UsageTone => {
  if (ratio >= 1) return "danger";
  if (ratio >= 0.8) return "warning";
  return "healthy";
};

/*
 * 进度条颜色跟随「外观 → 进度条」设置：语义模式下正常是绿色渐变、接近上限琥珀、用尽红色；
 * 强调色模式下正常时用强调色。与 features/quota-preview 的额度条是同一套档位颜色。
 */
export const USAGE_BAR_FILL: Record<UsageTone, string> = {
  healthy:
    "bg-sn-accent bar-semantic:bg-gradient-to-r bar-semantic:from-emerald-400 bar-semantic:to-emerald-500 bar-semantic:dark:from-emerald-500 bar-semantic:dark:to-emerald-400",
  warning:
    "bg-amber-500 dark:bg-amber-400 bar-semantic:bg-gradient-to-r bar-semantic:from-amber-300 bar-semantic:to-amber-500 bar-semantic:dark:from-amber-500 bar-semantic:dark:to-amber-300",
  danger:
    "bg-rose-500 dark:bg-rose-400 bar-semantic:bg-gradient-to-r bar-semantic:from-rose-400 bar-semantic:to-rose-500 bar-semantic:dark:from-rose-500 bar-semantic:dark:to-rose-400",
};

export const USAGE_BAR_TRACK: Record<UsageTone, string> = {
  healthy: "bg-sn-sunken bar-semantic:bg-emerald-500/12 bar-semantic:dark:bg-emerald-400/15",
  warning: "bg-sn-sunken bar-semantic:bg-amber-500/15 bar-semantic:dark:bg-amber-400/15",
  danger: "bg-sn-sunken bar-semantic:bg-rose-500/12 bar-semantic:dark:bg-rose-400/15",
};

export const USAGE_TEXT: Record<UsageTone, string> = {
  healthy: "text-sn-label2",
  warning: "text-amber-700 dark:text-amber-300",
  danger: "text-rose-600 dark:text-rose-400",
};
