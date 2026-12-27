import { apiClient } from "../client/client";

/** What a set of requests came to. */
export interface UsageBoardTotals {
  requests: number;
  failures: number;
  tokens: number;
  cost: number;
}

/** One reset period of a quota window. */
export interface UsageBoardPeriod {
  started_at: string;
  due_at: string;
  /** Missing while the period runs. */
  ended_at?: string;
  /** The upstream refilled the account before the period was due. */
  early?: boolean;
  /** Share of the allowance used, 0–100. Missing for periods from before shares were kept. */
  used_percent?: number;
  /** `used_percent` split by local day; only for windows longer than a day, only for watched days. */
  used_by_day?: Record<string, number>;
  /** Missing for windows whose requests cannot be told apart from the account's others. */
  usage?: UsageBoardTotals;
}

export interface UsageBoardWindow {
  /** The window as the upstream names it (`code_week`, `five_hour`, …). */
  key: string;
  label?: string;
  window_seconds: number;
  /** Per day of `days`: the share of the allowance the day took, null where no reading says. */
  used: Array<number | null>;
  /** Oldest first. */
  periods: UsageBoardPeriod[];
}

export interface UsageBoardAccount {
  /** Stable id of the physical account; two sign-ins of one account share it. */
  subject: string;
  name: string;
  provider: string;
  plan?: string;
  disabled?: boolean;
  /** Per day of `days`, from every tenant that may use the account. */
  daily: { requests: number[]; failures: number[]; tokens: number[]; cost: number[] };
  /** The account's main window first. */
  windows: UsageBoardWindow[];
}

export interface UsageBoardResponse {
  generated_at: string;
  /** Local day keys of the server (`2026-12-27`), oldest first, today last. */
  days: string[];
  /** First day shares are known for; requests and costs go back further. */
  tracked_since?: string;
  accounts: UsageBoardAccount[];
}

export interface DailyConsumer {
  /** `eu:<user>` for a portal user, `key:<key>` for a key nobody owns. */
  key: string;
  label: string;
  kind: string;
  hint?: string;
}

export interface DailyConsumerRow extends UsageBoardTotals {
  day: string;
  /** Missing when the request named neither a user nor a key. */
  consumer?: string;
  /** `subject` of the AI account that served it; missing for upstreams that are not accounts. */
  account?: string;
}

export interface DailyConsumersResponse {
  generated_at: string;
  days: string[];
  consumers: DailyConsumer[];
  rows: DailyConsumerRow[];
}

export const usageBoardApi = {
  /**
   * Every account, without the periods of windows shorter than a day: with hundreds of accounts
   * those would be nearly all of the answer. Older backends send them anyway.
   */
  accounts: (days: number, options?: { signal?: AbortSignal }) =>
    apiClient.get<UsageBoardResponse>(
      `/ai-accounts/usage-board?days=${days}&view=overview`,
      options,
    ),
  /** One account with all its periods. Older backends answer with every account. */
  account: (subject: string, days: number, options?: { signal?: AbortSignal }) =>
    apiClient.get<UsageBoardResponse>(
      `/ai-accounts/usage-board?days=${days}&account=${encodeURIComponent(subject)}`,
      options,
    ),
  consumers: (days: number, options?: { signal?: AbortSignal }) =>
    apiClient.get<DailyConsumersResponse>(`/usage/daily-consumers?days=${days}`, options),
};
