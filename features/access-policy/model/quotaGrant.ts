import {
  QUOTA_METRICS,
  QUOTA_WINDOWS,
  type QuotaGrantStanding,
  type QuotaMetric,
  type QuotaStanding,
  type QuotaWindow,
} from "@code-proxy/api-client";

/** 总额度的一份：上限 0 是不限。 */
export interface GrantBalance {
  limit: number;
  used: number;
  /** 还能用多少；null 是没有总上限，负数是已经超出。 */
  left: number | null;
}

export interface GrantOutlook {
  /** 加到谁身上。Key 没有自己的总上限时用的是账号的，加给 Key 反而会给它套上一个上限。 */
  target: "self" | "account";
  /** 账号也有总上限，会跟着一起加：只加 Key 的，还是会被账号卡住。 */
  withAccount: boolean;
  before: GrantBalance;
  after: GrantBalance;
}

/** 和后端 quota.RaisedLimit 同一条规则：原来不限的，从已经用掉的量起算。 */
const raised = (limit: number, used: number, add: number) => {
  if (add <= 0) return limit;
  return Math.round(((limit > 0 ? limit : used) + add) * 100) / 100;
};

const balanceOf = (limit: number, used: number): GrantBalance => ({
  limit,
  used,
  left: limit > 0 ? limit - used : null,
});

/** 几份里剩得最少的那份：请求要全都过得了。 */
const tightest = (balances: GrantBalance[]): GrantBalance =>
  balances.reduce((least, item) =>
    item.left !== null && (least.left === null || item.left < least.left) ? item : least,
  );

/** 再加 add 之后还能用多少。 */
export function grantOutlook(
  standing: QuotaGrantStanding,
  metric: QuotaMetric,
  add: number,
): GrantOutlook {
  const part = (item: QuotaStanding) => ({
    limit: item.limits[metric].lifetime,
    used: item.used[metric].lifetime,
  });
  const self = part(standing);
  const account = standing.account ? part(standing.account) : null;
  const target = account && self.limit <= 0 ? "account" : "self";
  const withAccount = target === "self" && account !== null && account.limit > 0;
  const parts = target === "account" && account ? [account] : withAccount ? [self, account] : [self];
  return {
    target,
    withAccount,
    before: tightest(parts.map(({ limit, used }) => balanceOf(limit, used))),
    after: tightest(parts.map(({ limit, used }) => balanceOf(raised(limit, used, add), used))),
  };
}

export interface PeriodCell {
  owner: "self" | "account";
  window: QuotaWindow;
  limit: number;
  used: number;
}

/** 按周期算的那几格（5 小时、日、周、月）。它们用完了，加总额度不管用，要等重置或手动重置。 */
export function periodCells(standing: QuotaGrantStanding, metric: QuotaMetric): PeriodCell[] {
  const cells = (owner: PeriodCell["owner"], item: QuotaStanding) =>
    QUOTA_WINDOWS.filter((window) => window !== "lifetime").flatMap((window): PeriodCell[] => {
      const limit = item.limits[metric][window];
      return limit > 0 ? [{ owner, window, limit, used: item.used[metric][window] }] : [];
    });
  return [
    ...cells("self", standing),
    ...(standing.account ? cells("account", standing.account) : []),
  ];
}

/** 打开时先看哪一种：有总上限、而且剩得最少的那种；都没有就是花费。 */
export function urgentMetric(standing: QuotaGrantStanding): QuotaMetric {
  let picked: { metric: QuotaMetric; share: number } | null = null;
  for (const metric of QUOTA_METRICS) {
    const { before } = grantOutlook(standing, metric, 0);
    if (before.left === null) continue;
    const share = before.left / before.limit;
    if (!picked || share < picked.share) picked = { metric, share };
  }
  return picked?.metric ?? "cost";
}
