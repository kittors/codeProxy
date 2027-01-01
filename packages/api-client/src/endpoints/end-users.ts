import { apiClient } from "../client/client";
import type {
  ApiKeyDailySpendingResetHistoryResponse,
  ApiKeyDailySpendingResetResult,
} from "./api-keys";
import type {
  CappedKey,
  PeriodSpendingItem,
  PeriodSpendingLimits,
  PeriodSpendingLimitsPatch,
  QuotaResetPeriod,
} from "./period-spending";
import {
  legacyQuotaMatrix,
  normalizeCappedCells,
  normalizeModelRoutes,
  normalizeModelRules,
  normalizeQuotaMatrix,
  normalizeQuotaUsageView,
  readAccessPolicyCapabilities,
  type AccessPolicyCapabilities,
  type CappedCell,
  type ModelRoute,
  type ModelRule,
  type QuotaMatrix,
  type QuotaMatrixPatch,
  type QuotaUsageView,
} from "./access-policy";
import { readPortalAppearance, type PortalAppearance } from "./portal-appearance";
import { normalizePricing, normalizeRealSpending, type Pricing, type RealSpending } from "./pricing";
import { isRecord } from "../client/response";
import {
  buildPortalAccountKey,
  detectApiBaseFromLocation,
  listSavedPortalAccounts,
  portalClient,
  removeSavedPortalAccount,
  type PortalAuthSnapshot,
} from "../client/portal-client";

export interface EndUser {
  id: string;
  tenant_id: string;
  username: string;
  display_name: string;
  status: string;
  must_change_password: boolean;
  last_login_at?: string | null;
  failed_login_count?: number;
  lock_stage?: number;
  locked_until?: string | null;
  created_at: string;
  updated_at: string;
  version: number;
  api_key_count?: number;
  "daily-spending-used"?: number;
  "lifetime-spending-used"?: number;
  "period-spending-limits"?: PeriodSpendingLimits;
  "period-spending"?: PeriodSpendingItem[];
  "capped-keys"?: CappedKey[];
  /** How many times daily spending was manually reset. */
  "daily-spending-reset-count"?: number;
  /** Account-level quota/permissions (shared by all keys). */
  "permission-profile-id"?: string;
  "daily-limit"?: number;
  "total-quota"?: number;
  /** 账号自己的花费总额度；模板另外给的那份见下一项，两份加起来才是能用的。 */
  "spending-limit"?: number;
  "profile-spending-limit"?: number;
  /**
   * 单独多给的请求次数与 Token，已经算在 quota-limits 的累计格里；绑着模板时它是模板之外的那一份。
   * 后端声明 quota-grants 才有，没多给过就不带。
   */
  "bonus-quota"?: { requests?: number; tokens?: number };
  "daily-spending-limit"?: number;
  "concurrency-limit"?: number;
  "rpm-limit"?: number;
  "tpm-limit"?: number;
  "allowed-models"?: string[];
  "allowed-channels"?: string[];
  "allowed-channel-groups"?: string[];
  "system-prompt"?: string;
  /** 账号自己的计费倍率，没设到的模型看模板的（profile-pricing）。 */
  pricing?: Pricing;
  "profile-pricing"?: Pricing;
  /** 倍率之前的真实花费；其余 *-spending-used 都是乘过倍率、从额度里扣的数。 */
  "real-spending"?: RealSpending;
  /**
   * 生效的总额度矩阵、按模型规则与模型路由（绑定模板时就是模板的值；花费的累计格例外，它始终是
   * 账号自己的那份，见 effectiveQuotaLimits）。后端不支持访问策略时由面板用旧字段拼出矩阵，规则与
   * 路由为空。
   */
  "quota-limits": QuotaMatrix;
  "model-rules": ModelRule[];
  "model-routes": ModelRoute[];
  /** 总额度各格与每条规则当前的用量（列表接口填充）。 */
  "quota-usage"?: QuotaUsageView;
  "capped-cells"?: CappedCell[];
  /** 付费订阅到期时间（ISO8601），未设置表示无到期限制。 */
  expires_at?: string | null;
}

export type EndUserUpdateBody = {
  username?: string;
  display_name?: string;
  password?: string;
  status?: string;
  "permission-profile-id"?: string;
  "daily-limit"?: number;
  "total-quota"?: number;
  "spending-limit"?: number;
  "daily-spending-limit"?: number;
  "period-spending-limits"?: PeriodSpendingLimitsPatch;
  "concurrency-limit"?: number;
  "rpm-limit"?: number;
  "tpm-limit"?: number;
  "allowed-models"?: string[];
  "allowed-channels"?: string[];
  "allowed-channel-groups"?: string[];
  "system-prompt"?: string;
  "quota-limits"?: QuotaMatrixPatch;
  /** 绑着模板时另外给多少（不是加多少）；没绑模板的直接改 quota-limits 的累计格。 */
  "bonus-quota"?: { requests?: number; tokens?: number };
  "model-rules"?: ModelRule[];
  "model-routes"?: ModelRoute[];
  /** 整体替换；空对象表示清掉。只在后端声明 billing-rates 时提交，下同。 */
  pricing?: Pricing;
};

export interface EndUserDailySpendingResetResult {
  status?: string;
  end_user_id?: string;
  "daily-spending-used"?: number;
  "daily-spending-reset-count"?: number;
  "effective-used-before"?: number;
  "raw-today-cost"?: number;
}

export interface EndUserDailySpendingResetEvent {
  id: number;
  tenant_id?: string;
  end_user_id?: string;
  day_key?: string;
  reset_at: string;
  actor_user_id?: string;
  actor_username?: string;
  actor_kind?: string;
  cost_baseline?: number;
  effective_used_before?: number;
  raw_today_cost?: number;
}

export interface EndUserDailySpendingResetHistoryResponse {
  items: EndUserDailySpendingResetEvent[];
  total: number;
  "raw-today-cost"?: number;
  "daily-spending-used"?: number;
}

export interface EndUserAPIKey {
  id: string;
  tenant_id: string;
  end_user_id: string;
  key?: string;
  key_masked?: string;
  name: string;
  disabled: boolean;
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
  "daily-spending-limit"?: number;
  "period-spending-limits"?: PeriodSpendingLimits;
  "period-spending"?: PeriodSpendingItem[];
  "daily-spending-used"?: number;
  "lifetime-spending-used"?: number;
  "daily-spending-reset-count"?: number;
  /** Key 的子额度矩阵（每格不超过账号同一格）与 Key 自己的按模型规则。 */
  "quota-limits": QuotaMatrix;
  "model-rules": ModelRule[];
  "quota-usage"?: QuotaUsageView;
  /** 它跟着的 Key 权限模板（门户用户自己建的，见 key-templates.ts）；没跟随或旧后端都没有。 */
  template_id?: string;
  template_name?: string;
  /**
   * 管理端：管理员给这把 Key 设的倍率，决定从账号额度里扣多少，没设到的模型看账号的。
   * 门户：用户自己给这把 Key 定的倍率（管理端里叫 owner-pricing），没定就是跟账号一样。
   */
  pricing?: Pricing;
  /**
   * 门户用户自己给这把 Key 定的倍率，从原价算起：只决定这把 Key 自己的额度扣多少、拿它的人看到
   * 多少，账号额度不受影响。只有管理端接口用这个名字下发。
   */
  "owner-pricing"?: Pricing;
  "real-spending"?: RealSpending;
  /** 门户：这把 Key 实际从账号额度里扣了多少，和 Key 上显示的花费不同时才有。 */
  "account-spending"?: RealSpending;
  expires_at?: string | null;
}

export interface EndUserAPIKeyMutationBody {
  name?: string;
  "daily-spending-limit"?: number;
  "period-spending-limits"?: PeriodSpendingLimitsPatch;
  "quota-limits"?: QuotaMatrixPatch;
  "model-rules"?: ModelRule[];
  /** 跟随一个 Key 权限模板，不能和额度、规则一起提交；空串是不再跟随、保留现在的值。 */
  template_id?: string;
  /** 整体替换，`{}` 是回到跟账号一样。门户要后端声明 owned-key-rates 才能带，也不能和非空的 template_id 一起。 */
  pricing?: Pricing;
  /** 暂停 / 恢复（仅管理端）。 */
  disabled?: boolean;
}

export interface EndUserListResult {
  items: EndUser[];
  capabilities: AccessPolicyCapabilities;
}

export interface EndUserKeyListResult {
  items: EndUserAPIKey[];
  capabilities: AccessPolicyCapabilities;
}

export interface BindPermissionProfileResult {
  updated: number;
  "capped-keys"?: CappedKey[];
  "capped-cells"?: CappedCell[];
}

/**
 * 归一化后端返回的账号：新字段缺失（旧后端）时用旧的扁平字段拼出矩阵，界面只需读一种形态。
 */
export const normalizeEndUser = (raw: unknown): EndUser => {
  const record = (isRecord(raw) ? raw : {}) as Record<string, unknown>;
  const user = record as unknown as EndUser;
  return {
    ...user,
    "quota-limits": isRecord(record["quota-limits"])
      ? normalizeQuotaMatrix(record["quota-limits"])
      : legacyQuotaMatrix({
          periodSpendingLimits: record["period-spending-limits"],
          dailySpendingLimit: record["daily-spending-limit"],
          spendingLimit: record["spending-limit"],
          dailyLimit: record["daily-limit"],
          totalQuota: record["total-quota"],
        }),
    "model-rules": normalizeModelRules(record["model-rules"]),
    "model-routes": normalizeModelRoutes(record["model-routes"]),
    "quota-usage": normalizeQuotaUsageView(record["quota-usage"]),
    "capped-cells": normalizeCappedCells(record["capped-cells"]),
    pricing: normalizePricing(record.pricing),
    "profile-pricing": normalizePricing(record["profile-pricing"]),
    "real-spending": normalizeRealSpending(record["real-spending"]),
  };
};

/** 账号真正能用的额度：花费的累计格 = 账号自己的 + 模板给的，其余格子原样。 */
export const effectiveQuotaLimits = (user: Pick<EndUser, "quota-limits" | "profile-spending-limit">): QuotaMatrix => {
  const limits = user["quota-limits"];
  const granted = user["profile-spending-limit"] ?? 0;
  return granted > 0
    ? { ...limits, cost: { ...limits.cost, lifetime: limits.cost.lifetime + granted } }
    : limits;
};

export const normalizeEndUserAPIKey = (raw: unknown): EndUserAPIKey => {
  const record = (isRecord(raw) ? raw : {}) as Record<string, unknown>;
  const key = record as unknown as EndUserAPIKey;
  return {
    ...key,
    "quota-limits": isRecord(record["quota-limits"])
      ? normalizeQuotaMatrix(record["quota-limits"])
      : legacyQuotaMatrix({
          periodSpendingLimits: record["period-spending-limits"],
          dailySpendingLimit: record["daily-spending-limit"],
        }),
    "model-rules": normalizeModelRules(record["model-rules"]),
    "quota-usage": normalizeQuotaUsageView(record["quota-usage"]),
    pricing: normalizePricing(record.pricing),
    "owner-pricing": normalizePricing(record["owner-pricing"]),
    "real-spending": normalizeRealSpending(record["real-spending"]),
    "account-spending": normalizeRealSpending(record["account-spending"]),
  };
};

const readItems = <T>(raw: unknown, normalize: (value: unknown) => T): T[] => {
  const items = isRecord(raw) && Array.isArray(raw.items) ? raw.items : [];
  return items.map(normalize);
};

export interface CreateEndUserResult {
  user: EndUser;
  generated_password?: string;
  default_api_key?: EndUserAPIKey & { key?: string };
}

export interface EndUserAPIKeySecretResult {
  api_key: EndUserAPIKey;
  plaintext_key?: string;
}

export interface PortalLoginResult {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
  refresh_expires_at: string;
  user: EndUser;
  must_change_password: boolean;
}

export const endUsersApi = {
  list: async (): Promise<EndUserListResult> => {
    const raw = await apiClient.get<unknown>("/end-users");
    return {
      items: readItems(raw, normalizeEndUser),
      capabilities: readAccessPolicyCapabilities(isRecord(raw) ? raw.capabilities : undefined),
    };
  },
  create: async (body: {
    username?: string;
    display_name: string;
    password?: string;
    /** 只在后端声明 create-with-profile 时提交。 */
    "permission-profile-id"?: string;
  }): Promise<CreateEndUserResult> => {
    const result = await apiClient.post<CreateEndUserResult>("/end-users", body);
    return { ...result, user: normalizeEndUser(result.user) };
  },
  update: async (id: string, body: EndUserUpdateBody): Promise<EndUser> =>
    normalizeEndUser(await apiClient.patch<unknown>(`/end-users/${id}`, body)),
  /** 把一批账号绑定到同一个权限模板（后端 batch-profile-binding 能力）。 */
  bindProfile: (ids: string[], profileId: string) =>
    apiClient.post<BindPermissionProfileResult>("/end-users/batch/permission-profile", {
      ids,
      "permission-profile-id": profileId,
    }),
  remove: (id: string) => apiClient.delete(`/end-users/${id}`),
  resetPassword: (id: string, password?: string) =>
    apiClient.post<{ generated_password?: string }>(`/end-users/${id}/reset-password`, {
      password: password || "",
    }),
  resetDailySpending: (id: string) =>
    apiClient.post<EndUserDailySpendingResetResult>(`/end-users/${id}/daily-spending/reset`, {}),
  resetPeriodSpending: (id: string, periods: QuotaResetPeriod[]) =>
    apiClient.post<unknown>(`/end-users/${id}/period-spending/reset`, { periods }),
  listDailySpendingResetHistory: (id: string, limit?: number) => {
    const query = new URLSearchParams();
    if (limit != null) query.set("limit", String(limit));
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    return apiClient.get<EndUserDailySpendingResetHistoryResponse>(
      `/end-users/${id}/daily-spending/reset-history${suffix}`,
    );
  },
  listKeys: async (id: string): Promise<EndUserKeyListResult> => {
    const raw = await apiClient.get<unknown>(`/end-users/${id}/api-keys`);
    return {
      items: readItems(raw, normalizeEndUserAPIKey),
      capabilities: readAccessPolicyCapabilities(isRecord(raw) ? raw.capabilities : undefined),
    };
  },
  createKey: (id: string, body: EndUserAPIKeyMutationBody) =>
    apiClient.post<EndUserAPIKeySecretResult>(`/end-users/${id}/api-keys`, body),
  updateKey: async (userId: string, keyId: string, body: EndUserAPIKeyMutationBody) =>
    normalizeEndUserAPIKey(
      await apiClient.patch<unknown>(`/end-users/${userId}/api-keys/${keyId}`, body),
    ),
  /** 按需取一把 Key 的明文（复制用），不再为此拉取整个租户的明文列表。 */
  keySecret: (userId: string, keyId: string) =>
    apiClient.get<{ id: string; key: string }>(`/end-users/${userId}/api-keys/${keyId}/secret`),
  updateKeyName: (userId: string, keyId: string, name: string) =>
    apiClient.patch<EndUserAPIKey>(`/end-users/${userId}/api-keys/${keyId}`, { name }),
  resetKeyDailySpending: (userId: string, keyId: string) =>
    apiClient.post<ApiKeyDailySpendingResetResult>(
      `/end-users/${userId}/api-keys/${keyId}/daily-spending/reset`,
      {},
    ),
  /** 支持访问策略的后端也接受 lifetime（Key 上配了累计格子时）。 */
  resetKeyPeriodSpending: (userId: string, keyId: string, periods: QuotaResetPeriod[]) =>
    apiClient.post<unknown>(`/end-users/${userId}/api-keys/${keyId}/period-spending/reset`, {
      periods,
    }),
  listKeyDailySpendingResetHistory: (userId: string, keyId: string, limit?: number) => {
    const query = new URLSearchParams();
    if (limit != null) query.set("limit", String(limit));
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    return apiClient.get<ApiKeyDailySpendingResetHistoryResponse>(
      `/end-users/${userId}/api-keys/${keyId}/daily-spending/reset-history${suffix}`,
    );
  },
  rotateKey: (userId: string, keyId: string) =>
    apiClient.post<EndUserAPIKeySecretResult>(`/end-users/${userId}/api-keys/${keyId}/rotate`, {}),
  deleteKey: (userId: string, keyId: string) =>
    apiClient.delete(`/end-users/${userId}/api-keys/${keyId}`),
};

/** One sign-in as shown to the end user: recognisable, not a recon feed. */
export interface PortalAttempt {
  occurred_at: string;
  /** Partially masked; enough to recognise a location, not to enumerate one. */
  ip: string;
  outcome: string;
  user_agent: string;
}

export interface PortalAttemptsResponse {
  items: PortalAttempt[];
  total: number;
  page: number;
  size: number;
}

/** 服务端发来的新会话记到这台浏览器里：登录和注册都从这里进来。 */
export function adoptPortalLogin(result: PortalLoginResult, remember: boolean): PortalLoginResult {
  const snap: PortalAuthSnapshot = {
    apiBase: detectApiBaseFromLocation(),
    accessToken: result.access_token,
    refreshToken: result.refresh_token,
    remember,
    expiresAt: Date.parse(result.expires_at) || Date.now() + 12 * 3600 * 1000,
    user: {
      id: result.user.id,
      username: result.user.username,
      display_name: result.user.display_name,
    },
  };
  portalClient.setSession(snap);
  return { ...result, user: normalizeEndUser(result.user) };
}

export const portalApi = {
  client: portalClient,
  loadSession: () => portalClient.loadFromStorage(),
  clearSession: () => portalClient.clearSession(),
  listSavedAccounts: () => listSavedPortalAccounts(),
  removeSavedAccount: (accountKeyOrId: string) => removeSavedPortalAccount(accountKeyOrId),
  beginAddAccount: () => {
    portalClient.parkSession();
  },
  switchAccount: (accountKeyOrId: string) => portalClient.switchToSavedAccount(accountKeyOrId),
  async login(username: string, password: string, remember = true): Promise<PortalLoginResult> {
    portalClient.loadFromStorage();
    const result = await portalClient.post<PortalLoginResult>("/v0/portal/auth/login", {
      username,
      password,
    });
    return adoptPortalLogin(result, remember);
  },
  logout: async () => {
    const current = portalClient.loadFromStorage();
    try {
      await portalClient.post("/v0/portal/auth/logout", {});
    } catch {
      /* ignore */
    }
    if (current?.user?.id) {
      removeSavedPortalAccount(buildPortalAccountKey(current.apiBase, current.user.id));
    }
    portalClient.clearSession();
  },
  me: async (): Promise<{
    user: EndUser;
    capabilities: AccessPolicyCapabilities;
    /**
     * The tenant lets this account keep sensitive words of its own (portalWordPolicyApi). An older
     * backend does not say, which reads as not allowed.
     */
    wordPolicyAllowed: boolean;
    /**
     * The backend serves the portal's read-only privacy masking (privacyMaskingPortalApi): its
     * capabilities say `"privacy-masking": true`, explicitly, as readConfigCapabilities reads the
     * console's. An older backend does not, and the portal then neither offers it nor asks for it.
     */
    privacyMasking: boolean;
    /** True when tenant billing is enabled and this account or one of its keys has an active plan binding. */
    billingEnabled: boolean;
    /** The tenant lets its users invite others (portalInvitesApi). An older backend does not say. */
    invitesEnabled: boolean;
    /**
     * Which parts of the portal this account gets, by its permission profile. Null from an older
     * backend, which has no such switches: whatever it offers is on.
     */
    features: Record<string, boolean> | null;
    /** How the tenant wants the portal to look; null from an older backend. */
    appearance: PortalAppearance | null;
  }> => {
    const raw = await portalClient.get<unknown>("/v0/portal/auth/me");
    const record = isRecord(raw) ? raw : {};
    return {
      user: normalizeEndUser(record.user),
      capabilities: readAccessPolicyCapabilities(record.capabilities),
      wordPolicyAllowed: record.word_policy_allowed === true,
      privacyMasking: isRecord(record.capabilities) && record.capabilities["privacy-masking"] === true,
      billingEnabled: record.billing_enabled === true,
      invitesEnabled: record.invites_enabled === true,
      features: isRecord(record.portal_features) ? (record.portal_features as Record<string, boolean>) : null,
      appearance: readPortalAppearance(record.portal_appearance),
    };
  },
  /**
   * The caller's own sign-in history. The server derives the account from the
   * session, so this can only ever return the current user's records.
   */
  attempts: (params?: { page?: number; size?: number }) =>
    portalClient.get<PortalAttemptsResponse>(
      `/v0/portal/auth/attempts?page=${params?.page ?? 1}&size=${params?.size ?? 20}`,
    ),
  changePassword: (current_password: string, new_password: string) =>
    portalClient.put<void>("/v0/portal/auth/password", { current_password, new_password }),
  listKeys: async (): Promise<EndUserKeyListResult> => {
    const raw = await portalClient.get<unknown>("/v0/portal/api-keys");
    return {
      items: readItems(raw, normalizeEndUserAPIKey),
      capabilities: readAccessPolicyCapabilities(isRecord(raw) ? raw.capabilities : undefined),
    };
  },
  keySecret: (id: string) =>
    portalClient.get<{ id: string; key: string }>(`/v0/portal/api-keys/${id}/secret`),
  createKey: (body: EndUserAPIKeyMutationBody) =>
    portalClient.post<{ api_key: EndUserAPIKey; plaintext_key?: string }>(
      "/v0/portal/api-keys",
      body,
    ),
  updateKey: async (id: string, body: EndUserAPIKeyMutationBody) =>
    normalizeEndUserAPIKey(await portalClient.patch<unknown>(`/v0/portal/api-keys/${id}`, body)),
  resetKeyPeriodSpending: (id: string, periods: QuotaResetPeriod[]) =>
    portalClient.post<unknown>(`/v0/portal/api-keys/${id}/period-spending/reset`, { periods }),
  rotateKey: (id: string) =>
    portalClient.post<{ api_key: EndUserAPIKey; plaintext_key?: string }>(
      `/v0/portal/api-keys/${id}/rotate`,
      {},
    ),
  deleteKey: (id: string) => portalClient.delete(`/v0/portal/api-keys/${id}`),
};
