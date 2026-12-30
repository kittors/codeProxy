import type { QuotaMetric } from "@code-proxy/api-client";

export interface TopUpInput {
  /** 这一格现在填的上限，0 是不限制。 */
  limit: number;
  /** 模板另外给的一份，和 limit 相加才是真正的上限。 */
  granted: number;
  /** 从头到现在一共用了多少。 */
  used: number;
  /** 要再给多少。 */
  add: number;
}

/**
 * 在现在的基础上再给 add，这一格该填多少。
 *
 * 累计上限把以前用掉的也算在内：原来不限额的，要从已经用掉的量起算，否则用了 $120 的人
 * 「加 $50」会变成上限 $50，加完反而立刻停用。后端在线购买加额度是同一条规则
 * （CliRelay internal/billing/fulfill.go 的 raisedLimit）。花费只能填整美元，向上取整。
 */
export const toppedUpLimit = (
  metric: QuotaMetric,
  { limit, granted, used, add }: TopUpInput,
): number => {
  if (add <= 0) return limit;
  const next = (limit + granted > 0 ? limit : used) + add;
  // 先收掉 0.1 + 0.2 这种误差，免得凭空多进一美元。
  return Math.ceil(metric === "cost" ? Math.round(next * 100) / 100 : Math.round(next));
};
