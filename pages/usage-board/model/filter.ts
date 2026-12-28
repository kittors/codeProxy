import type { UsageBoardAccount } from "@code-proxy/api-client";
import { laneWindows } from "./board";

/** 账号眼下的样子，按它筛：几百个账号里先要找的是快用完的和闲着的。 */
export const ACCOUNT_STATES = ["tight", "steady", "idle", "off"] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];

export interface BoardFilter {
  /** 名字里含有其中任意一个词就算，用空格或逗号隔开，一次可以找好几个账号。 */
  query: string;
  provider: string;
  plan: string;
  state: AccountState | "";
}

export const NO_FILTER: BoardFilter = { query: "", provider: "", plan: "", state: "" };

const TIGHT_FROM = 80;

/** 正在跑的周期里用得最多的那个：它最先挡住请求。没有在跑的周期时为 null。 */
export function runningUse(account: UsageBoardAccount): number | null {
  const used = laneWindows(account).flatMap((window) =>
    window.periods.filter((p) => !p.ended_at).map((p) => p.used_percent ?? 0),
  );
  return used.length > 0 ? Math.max(...used) : null;
}

/** 最近的一次重置在什么时候；没有在跑的周期时排到最后。 */
function nextReset(account: UsageBoardAccount): number {
  const due = laneWindows(account).flatMap((window) =>
    window.periods.filter((p) => !p.ended_at).map((p) => Date.parse(p.due_at)),
  );
  return due.length > 0 ? Math.min(...due) : Number.POSITIVE_INFINITY;
}

const total = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

export function accountState(account: UsageBoardAccount): AccountState {
  if (account.disabled) return "off";
  if ((runningUse(account) ?? 0) >= TIGHT_FROM) return "tight";
  return total(account.daily.requests) > 0 ? "steady" : "idle";
}

/** 没筛时返回 null，调用方据此知道「全部」也包括不属于任何账号的用量。 */
export function matcher(filter: BoardFilter): ((account: UsageBoardAccount) => boolean) | null {
  const words = filter.query
    .toLowerCase()
    .split(/[\s,，;；]+/)
    .filter(Boolean);
  if (words.length === 0 && !filter.provider && !filter.plan && !filter.state) return null;
  return (account) =>
    (!filter.provider || account.provider === filter.provider) &&
    (!filter.plan || account.plan === filter.plan) &&
    (!filter.state || accountState(account) === filter.state) &&
    (words.length === 0 || words.some((word) => account.name.toLowerCase().includes(word)));
}

export interface FilterOption<T extends string = string> {
  value: T;
  count: number;
}

const tally = <T extends string>(values: ReadonlyArray<T | undefined>): FilterOption<T>[] => {
  const counts = new Map<T, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, count }));
};

/** 每个下拉里有哪些可选、各有几个账号。套餐只列当前服务商有的。 */
export function filterOptions(accounts: readonly UsageBoardAccount[], provider: string) {
  const inProvider = provider ? accounts.filter((a) => a.provider === provider) : accounts;
  const byName = (a: FilterOption, b: FilterOption) => a.value.localeCompare(b.value);
  const states = tally(inProvider.map(accountState));
  return {
    providers: tally(accounts.map((a) => a.provider)).sort(byName),
    plans: tally(inProvider.map((a) => a.plan)).sort(byName),
    states: ACCOUNT_STATES.flatMap((state) => states.filter((option) => option.value === state)),
  };
}

export const LANE_SORTS = ["used", "reset", "cost", "name"] as const;
export type LaneSort = (typeof LANE_SORTS)[number];

export function sortAccounts(accounts: readonly UsageBoardAccount[], sort: LaneSort) {
  const rank = (account: UsageBoardAccount): number => {
    if (sort === "used") return -(runningUse(account) ?? -1);
    if (sort === "reset") return nextReset(account);
    return sort === "cost" ? -total(account.daily.cost) : 0;
  };
  const ranks = new Map(accounts.map((account) => [account.subject, rank(account)]));
  return [...accounts].sort((a, b) => {
    const left = ranks.get(a.subject) ?? 0;
    const right = ranks.get(b.subject) ?? 0;
    // 两个都没有在跑的周期时相减得 NaN，单独比。
    return (left === right ? 0 : left - right) || a.name.localeCompare(b.name);
  });
}
