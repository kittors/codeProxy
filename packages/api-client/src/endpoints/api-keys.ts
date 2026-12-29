import { apiClient } from "../client/client";
import { normalizePricing, normalizeRealSpending, type Pricing, type RealSpending } from "./pricing";
import { isRecord } from "../client/response";
import type {
  PeriodSpendingItem,
  PeriodSpendingLimits,
  PeriodSpendingLimitsPatch,
  PeriodSpendingPeriod,
} from "./period-spending";

export interface ApiKeyEntry {
  id?: string;
  key: string;
  name?: string;
  disabled?: boolean;
  "daily-limit"?: number;
  "total-quota"?: number;
  /** Key 自己的花费总额度；绑定的模板另外给的那份见下一项，两份相加。 */
  "spending-limit"?: number;
  "profile-spending-limit"?: number;
  /** Project-timezone daily USD cap; 0 = unlimited. Key-owned, independent of permission profiles. */
  "daily-spending-limit"?: number;
  "period-spending-limits"?: PeriodSpendingLimits | PeriodSpendingLimitsPatch;
  "period-spending"?: PeriodSpendingItem[];
  /** Effective today cost after same-day reset baseline (management list). */
  "daily-spending-used"?: number;
  /** Remaining daily budget; null/undefined = unlimited. */
  "daily-spending-remaining"?: number | null;
  "lifetime-spending-used"?: number;
  /** How many times daily spending was manually reset (management list). */
  "daily-spending-reset-count"?: number;
  "concurrency-limit"?: number;
  "rpm-limit"?: number;
  "tpm-limit"?: number;
  "allowed-models"?: string[];
  "allowed-channels"?: string[];
  "allowed-channel-groups"?: string[];
  "permission-profile-id"?: string;
  "system-prompt"?: string;
  /** 计费倍率：Key 自己的，没设到的模型看 profile-pricing（有归属时是账号与模板合起来的）。 */
  pricing?: Pricing;
  "profile-pricing"?: Pricing;
  /** 倍率之前的真实花费；其余 *-spending-used 都乘过倍率。 */
  "real-spending"?: RealSpending;
  "created-at"?: string;
  /** Portal end-user ownership (management list). */
  end_user_id?: string;
  is_default?: boolean;
}

export interface ApiKeyDailySpendingResetResult {
  status?: string;
  id?: string;
  key?: string;
  "daily-spending-limit"?: number;
  "daily-spending-used"?: number;
  "daily-spending-remaining"?: number | null;
  "daily-spending-reset-count"?: number;
}

export interface ApiKeyDailySpendingResetEvent {
  id: number;
  tenant_id?: string;
  api_key_id?: string;
  day_key?: string;
  reset_at: string;
  actor_user_id?: string;
  actor_username?: string;
  actor_kind?: string;
  cost_baseline?: number;
  effective_used_before?: number;
  raw_today_cost?: number;
}

export interface ApiKeyDailySpendingResetHistoryResponse {
  items: ApiKeyDailySpendingResetEvent[];
  total: number;
}

export const apiKeysApi = {
  async list(): Promise<string[]> {
    const data = await apiClient.get<Record<string, unknown>>("/api-keys");
    const keys = (data?.["api-keys"] ?? data?.apiKeys) as unknown;
    return Array.isArray(keys) ? keys.map((key) => String(key)) : [];
  },

  replace: (keys: string[]) => apiClient.put("/api-keys", keys),

  update: (index: number, value: string) => apiClient.patch("/api-keys", { index, value }),

  delete: (index: number) => apiClient.delete(`/api-keys?index=${index}`),
};

export const apiKeyEntriesApi = {
  async list(): Promise<ApiKeyEntry[]> {
    const data = await apiClient.get<Record<string, unknown>>("/api-key-entries");
    const entries = data?.["api-key-entries"] as unknown;
    if (!Array.isArray(entries)) return [];
    return entries.map((entry) =>
      isRecord(entry) && (entry.pricing || entry["profile-pricing"] || entry["real-spending"])
        ? ({
            ...entry,
            pricing: normalizePricing(entry.pricing),
            "profile-pricing": normalizePricing(entry["profile-pricing"]),
            "real-spending": normalizeRealSpending(entry["real-spending"]),
          } as ApiKeyEntry)
        : entry,
    );
  },

  replace: (entries: ApiKeyEntry[]) => apiClient.put("/api-key-entries", entries),

  update: (payload: { id?: string; index?: number; match?: string; value: Partial<ApiKeyEntry> }) =>
    apiClient.patch("/api-key-entries", payload),

  delete: (params: { id?: string; index?: number; key?: string; deleteLogs?: boolean }) => {
    const query = new URLSearchParams();
    if (params.id) {
      query.set("id", params.id);
    } else if (params.key) {
      query.set("key", params.key);
    } else if (params.index !== undefined) {
      query.set("index", String(params.index));
    }
    if (params.deleteLogs !== undefined) {
      query.set("delete_logs", String(params.deleteLogs));
    }
    return apiClient.delete(`/api-key-entries?${query.toString()}`);
  },

  /** Reset same-day effective daily spending for a key (does not delete request logs). */
  resetDailySpending: (payload: { id?: string; key?: string }) =>
    apiClient.post<ApiKeyDailySpendingResetResult>(
      "/api-key-entries/daily-spending/reset",
      payload,
    ),

  resetPeriodSpending: (params: { id?: string; key?: string; periods: PeriodSpendingPeriod[] }) =>
    apiClient.post<unknown>("/api-key-entries/period-spending/reset", params),

  listDailySpendingResetHistory: (params: { id?: string; key?: string; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.id) query.set("id", params.id);
    else if (params.key) query.set("key", params.key);
    if (params.limit != null) query.set("limit", String(params.limit));
    return apiClient.get<ApiKeyDailySpendingResetHistoryResponse>(
      `/api-key-entries/daily-spending/reset-history?${query.toString()}`,
    );
  },
};
