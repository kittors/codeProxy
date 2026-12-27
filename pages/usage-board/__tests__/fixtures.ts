import type {
  DailyConsumerRow,
  DailyConsumersResponse,
  UsageBoardAccount,
  UsageBoardPeriod,
  UsageBoardResponse,
  UsageBoardWindow,
} from "@code-proxy/api-client";

export const DAYS = ["2026-12-25", "2026-12-26", "2026-12-27"];
export const WEEK = 604_800;

export const totals = (requests: number, cost: number, failures = 0) => ({
  requests,
  failures,
  tokens: requests * 1_000,
  cost,
});

export const period = (patch: Partial<UsageBoardPeriod> = {}): UsageBoardPeriod => ({
  started_at: new Date("2026-12-24T00:00:00").toISOString(),
  due_at: new Date("2026-12-31T00:00:00").toISOString(),
  used_percent: 30,
  used_by_day: { "2026-12-25": 20, "2026-12-26": 10, "2026-12-27": 0 },
  usage: totals(300, 60, 3),
  ...patch,
});

export const quota = (patch: Partial<UsageBoardWindow> = {}): UsageBoardWindow => ({
  key: "code_week",
  label: "m_quota.code_weekly",
  window_seconds: WEEK,
  used: [20, 10, 0],
  periods: [period()],
  ...patch,
});

export const account = (patch: Partial<UsageBoardAccount> = {}): UsageBoardAccount => ({
  subject: "codex:a",
  name: "ops@example.com",
  provider: "codex",
  plan: "pro",
  daily: {
    requests: [200, 100, 0],
    failures: [2, 1, 0],
    tokens: [200_000, 100_000, 0],
    cost: [40, 20, 0],
  },
  windows: [quota()],
  ...patch,
});

export const SECOND = account({
  subject: "claude:b",
  name: "lab@example.com",
  provider: "claude",
  plan: "max",
  daily: {
    requests: [50, 50, 0],
    failures: [0, 0, 0],
    tokens: [5_000, 5_000, 0],
    cost: [10, 0, 0],
  },
  windows: [
    quota({
      key: "seven_day",
      label: "",
      used: [40, null, null],
      periods: [period({ used_percent: 40 })],
    }),
  ],
});

export const board = (accounts: UsageBoardAccount[] = [account(), SECOND]): UsageBoardResponse => ({
  generated_at: "2026-12-27T04:00:00Z",
  days: DAYS,
  tracked_since: DAYS[0],
  accounts,
});

const row = (
  day: number,
  consumer: string | undefined,
  subject: string | undefined,
  requests: number,
  cost: number,
): DailyConsumerRow => ({ day: DAYS[day], consumer, account: subject, ...totals(requests, cost) });

/**
 * 25 日：账号 a 用了 20%，Ann 占费用的四分之三、Ben 四分之一；账号 b 用了 40%，全是 Ben。
 * 26 日：账号 a 用了 10%，全是 Ann；账号 b 没有读数，只有 Ben 的请求。另有一笔走 API Key 渠道。
 */
export const consumers = (): DailyConsumersResponse => ({
  generated_at: "2026-12-27T04:00:00Z",
  days: DAYS,
  consumers: [
    { key: "eu:ann", label: "Ann", kind: "user", hint: "ann" },
    { key: "eu:ben", label: "Ben", kind: "user", hint: "ben" },
  ],
  rows: [
    row(0, "eu:ann", "codex:a", 150, 30),
    row(0, "eu:ben", "codex:a", 50, 10),
    row(0, "eu:ben", "claude:b", 50, 10),
    row(1, "eu:ann", "codex:a", 100, 20),
    row(1, "eu:ben", "claude:b", 50, 0),
    row(1, "eu:ann", undefined, 7, 3),
    row(1, undefined, "codex:a", 0, 0),
  ],
});
