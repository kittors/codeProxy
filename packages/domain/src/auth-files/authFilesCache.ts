import type {
  AuthFileItem,
  AuthFileIdentityFingerprintProvider,
  AuthFileIdentityFingerprintSummary,
  AuthFileIdentityFingerprintSource,
  AuthFileRestriction,
  ClaudeOAuthHealth,
  ClaudeOAuthHealthWindow,
  ClaudeOAuthRuntimeProfile,
  EntityStatsResponse,
} from "./types";
import { normalizePlanType } from "../quota/parsers";
import { sanitizeQuotaByFileNameForCache } from "./quotaCache";
import type { QuotaState } from "../quota/types";
import {
  getActiveCacheTenantId,
  normalizeCacheTenantId,
  readTenantBucket,
  writeTenantBucket,
} from "../tenant-cache";
import { normalizeProviderKey, normalizeTagList } from "./authFilesTagsAndPlan";

/** Tenant-scoped auth-files UI filters (file group / status / search / page). */
export const AUTH_FILES_UI_STATE_KEY = "authFilesPage.uiState.v3";
/** Tenant-scoped auth-files list/quota cache (v3). Legacy v2 is read only for migration. */
export const AUTH_FILES_DATA_CACHE_KEY = "authFilesPage.dataCache.v3";
export const AUTH_FILES_DATA_CACHE_KEY_V2 = "authFilesPage.dataCache.v2";
/** Cached status/usage is only a warm-paint hint; refetch after one minute. */
/** Warm paint for membership badges / quota / cycle across route remounts. */
export const AUTH_FILES_DATA_CACHE_TTL_MS = 30 * 60_000;
export const AUTH_FILES_MODEL_OWNER_GROUP_MAP_KEY = "authFilesPage.modelOwnerGroupMap.v1";

export type AuthFilesModelOwnerGroupMap = Record<string, string>;

/**
 * 下拉选项顺序即本数组顺序；类型由数组派生，避免选项与联合类型两处各自漂移。
 * "enabled" / "disabled" 是调度开关的互补两面，其余桶是错误信号，可与两者并存。
 */
export const AUTH_FILE_STATUS_FILTERS = [
  "all",
  "http-429",
  "http-auth",
  "http-5xx",
  "other-error",
  "enabled",
  "disabled",
] as const;
export type AuthFileStatusFilter = (typeof AUTH_FILE_STATUS_FILTERS)[number];

export type AuthFilesUiState = {
  tab?: "files" | "excluded" | "alias";
  filter?: string;
  tagFilter?: string;
  statusFilter?: AuthFileStatusFilter;
  search?: string;
  page?: number;
};

/** Last known 本周期 snapshot per auth_index for first paint after full reload. */
export type AuthFileCycleCacheSnapshot = {
  calls: number;
  cycleCostTotal?: number | null;
  cycleTotalTokens?: number | null;
  weeklyQuotaUsedPercent?: number | null;
};

export type AuthFileConnectivityCacheSnapshot = {
  latencyMs: number | null;
  error: boolean;
};

export type AuthFilesDataCache = {
  /** Effective tenant id that owns this cache bucket. Required to prevent cross-tenant reuse. */
  tenantId: string;
  savedAtMs: number;
  files: AuthFileItem[];
  usageData?: EntityStatsResponse | null;
  quotaByFileName?: Record<string, QuotaState>;
  /** Seed card cycle badges so full reload is 93→98, not --→98. */
  cycleByAuthIndex?: Record<string, AuthFileCycleCacheSnapshot>;
  /** Last measured auth-file connectivity so route remounts keep the last result. */
  connectivityByFileName?: Record<string, AuthFileConnectivityCacheSnapshot>;
  /** Last-good membership chip (PRO / PRO 5X / PRO 20X) for first paint after remount. */
  displayPlanByFileName?: Record<string, string>;
};

type AuthFilesDataCacheBucket = Omit<AuthFilesDataCache, "tenantId">;

const sanitizeDecodedIdToken = (value: unknown): unknown => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value;
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const readOptionalBoolean = (value: unknown): boolean | undefined =>
  typeof value === "boolean" ? value : undefined;

const readOptionalNumber = (value: unknown): number | undefined => {
  const numberValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : undefined;
};

const readOptionalHttpStatus = (value: unknown): number | undefined => {
  const status = readOptionalNumber(value);
  if (status === undefined) return undefined;
  const rounded = Math.round(status);
  return rounded >= 100 && rounded <= 599 ? rounded : undefined;
};

const sanitizeClaudeOAuthHealthWindowForCache = (
  value: unknown,
): ClaudeOAuthHealthWindow | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: ClaudeOAuthHealthWindow = {};
  const status = readOptionalString(value.status);
  const resetAt = readOptionalString(value.reset_at);
  const utilization = readOptionalNumber(value.utilization);
  const exceeded = readOptionalBoolean(value.exceeded);
  const surpassedThreshold = readOptionalBoolean(value.surpassed_threshold);
  const updatedAt = readOptionalString(value.updated_at);

  if (status) output.status = status;
  if (resetAt) output.reset_at = resetAt;
  if (utilization !== undefined) output.utilization = utilization;
  if (exceeded !== undefined) output.exceeded = exceeded;
  if (surpassedThreshold !== undefined) output.surpassed_threshold = surpassedThreshold;
  if (updatedAt) output.updated_at = updatedAt;

  return Object.keys(output).length > 0 ? output : undefined;
};

const sanitizeClaudeOAuthRuntimeProfileForCache = (
  value: unknown,
): ClaudeOAuthRuntimeProfile | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: ClaudeOAuthRuntimeProfile = {};
  const name = readOptionalString(value.name);
  const identityFingerprint = readOptionalString(value.identity_fingerprint);
  const transport = readOptionalString(value.transport);
  const egress = readOptionalString(value.egress);

  if (name) output.name = name;
  if (identityFingerprint) output.identity_fingerprint = identityFingerprint;
  if (transport) output.transport = transport;
  if (egress) output.egress = egress;

  return Object.keys(output).length > 0 ? output : undefined;
};

export const sanitizeClaudeOAuthHealthForCache = (
  value: unknown,
): ClaudeOAuthHealth | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: ClaudeOAuthHealth = {};
  const enabled = readOptionalBoolean(value.enabled);
  const status = readOptionalString(value.status);
  const updatedAt = readOptionalString(value.updated_at);
  const refreshAvailable = readOptionalBoolean(value.refresh_available);
  const lastRuntimeStatus = readOptionalHttpStatus(value.last_runtime_status);
  const lastRuntimeAt = readOptionalString(value.last_runtime_at);
  const lastRefreshAt = readOptionalString(value.last_refresh_at);
  const last401At = readOptionalString(value.last_401_at);
  const last401Message = readOptionalString(value.last_401_message);
  const temporaryUntil = readOptionalString(value.temporary_unschedulable_until);
  const temporaryReason = readOptionalString(value.temporary_unschedulable_reason);
  const windows = isPlainRecord(value.windows) ? value.windows : undefined;
  const fiveHour = sanitizeClaudeOAuthHealthWindowForCache(windows?.five_hour);
  const sevenDay = sanitizeClaudeOAuthHealthWindowForCache(windows?.seven_day);
  const runtimeProfile = sanitizeClaudeOAuthRuntimeProfileForCache(value.runtime_profile);

  if (enabled !== undefined) output.enabled = enabled;
  if (status) output.status = status;
  if (updatedAt) output.updated_at = updatedAt;
  if (refreshAvailable !== undefined) output.refresh_available = refreshAvailable;
  if (lastRuntimeStatus !== undefined) output.last_runtime_status = lastRuntimeStatus;
  if (lastRuntimeAt) output.last_runtime_at = lastRuntimeAt;
  if (lastRefreshAt) output.last_refresh_at = lastRefreshAt;
  if (last401At) output.last_401_at = last401At;
  if (last401Message) output.last_401_message = last401Message;
  if (temporaryUntil) output.temporary_unschedulable_until = temporaryUntil;
  if (temporaryReason) output.temporary_unschedulable_reason = temporaryReason;
  if (fiveHour || sevenDay) {
    output.windows = {
      ...(fiveHour ? { five_hour: fiveHour } : {}),
      ...(sevenDay ? { seven_day: sevenDay } : {}),
    };
  }
  if (runtimeProfile) output.runtime_profile = runtimeProfile;

  return Object.keys(output).length > 0 ? output : undefined;
};

const IDENTITY_FINGERPRINT_SOURCES: AuthFileIdentityFingerprintSource[] = [
  "learned",
  "preset",
  "builtin_default",
];

const sanitizeIdentityFingerprintSourceCountsForCache = (
  value: unknown,
): Partial<Record<AuthFileIdentityFingerprintSource, number>> | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: Partial<Record<AuthFileIdentityFingerprintSource, number>> = {};
  IDENTITY_FINGERPRINT_SOURCES.forEach((source) => {
    const count = readOptionalNumber(value[source]);
    if (count !== undefined && count >= 0) {
      output[source] = Math.floor(count);
    }
  });
  return Object.keys(output).length > 0 ? output : undefined;
};

const sanitizeIdentityFingerprintSourceForCache = (
  value: unknown,
): AuthFileIdentityFingerprintSource | undefined => {
  const source = readOptionalString(value);
  if (!source) return undefined;
  return IDENTITY_FINGERPRINT_SOURCES.includes(source as AuthFileIdentityFingerprintSource)
    ? (source as AuthFileIdentityFingerprintSource)
    : undefined;
};

const sanitizeIdentityFingerprintSummaryForCache = (
  value: unknown,
): AuthFileIdentityFingerprintSummary | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const provider = readOptionalString(value.provider);
  if (!provider || !["claude", "codex", "gemini", "xai", "kimi", "antigravity"].includes(provider)) {
    return undefined;
  }
  const primarySource =
    sanitizeIdentityFingerprintSourceForCache(value.primary_source) ?? "builtin_default";
  const sourceCounts = sanitizeIdentityFingerprintSourceCountsForCache(value.source_counts) ?? {};
  const summary: AuthFileIdentityFingerprintSummary = {
    provider: provider as AuthFileIdentityFingerprintProvider,
    enabled: Boolean(value.enabled),
    primary_source: primarySource,
    learned: Boolean(value.learned),
    learned_fields: Math.max(0, Math.floor(readOptionalNumber(value.learned_fields) ?? 0)),
    effective_fields: Math.max(0, Math.floor(readOptionalNumber(value.effective_fields) ?? 0)),
    source_counts: sourceCounts,
  };
  const accountKey = readOptionalString(value.account_key);
  const authSubjectId = readOptionalString(value.auth_subject_id);
  const profileKey = readOptionalString(value.profile_key);
  const profileFamily = readOptionalString(value.profile_family);
  const clientProduct = readOptionalString(value.client_product);
  const clientVariant = readOptionalString(value.client_variant);
  const version = readOptionalString(value.version);
  const updatedAt = readOptionalString(value.updated_at);
  const lastSeenAt = readOptionalString(value.last_seen_at);

  if (accountKey) summary.account_key = accountKey;
  if (authSubjectId) summary.auth_subject_id = authSubjectId;
  if (profileKey) summary.profile_key = profileKey;
  if (profileFamily) summary.profile_family = profileFamily;
  if (clientProduct) summary.client_product = clientProduct;
  if (clientVariant) summary.client_variant = clientVariant;
  if (version) summary.version = version;
  if (updatedAt) summary.updated_at = updatedAt;
  if (lastSeenAt) summary.last_seen_at = lastSeenAt;

  return summary;
};

const sanitizeAuthFileRestrictionsForCache = (
  value: unknown,
): AuthFileRestriction[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const restrictions = value
    .map((entry): AuthFileRestriction | null => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const record = entry as Record<string, unknown>;
      const scope = typeof record.scope === "string" ? record.scope : undefined;
      const model = typeof record.model === "string" ? record.model : undefined;
      const status = typeof record.status === "string" ? record.status : undefined;
      const statusMessage =
        typeof record.status_message === "string" ? record.status_message : undefined;
      const httpStatus = Number(record.http_status);
      const code = typeof record.code === "string" ? record.code : undefined;
      const reason = typeof record.reason === "string" ? record.reason : undefined;
      const quotaWindow = typeof record.quota_window === "string" ? record.quota_window : undefined;
      const quotaWindowMinutes = Number(record.quota_window_minutes);
      const nextRetryAfter =
        typeof record.next_retry_after === "string" || typeof record.next_retry_after === "number"
          ? record.next_retry_after
          : undefined;
      const nextRecoverAt =
        typeof record.next_recover_at === "string" || typeof record.next_recover_at === "number"
          ? record.next_recover_at
          : undefined;
      return {
        ...(scope ? { scope } : {}),
        ...(model ? { model } : {}),
        ...(status ? { status } : {}),
        ...(statusMessage ? { status_message: statusMessage } : {}),
        ...(Number.isFinite(httpStatus) && httpStatus > 0 ? { http_status: httpStatus } : {}),
        ...(code ? { code } : {}),
        ...(reason ? { reason } : {}),
        ...(quotaWindow ? { quota_window: quotaWindow } : {}),
        ...(Number.isFinite(quotaWindowMinutes) && quotaWindowMinutes > 0
          ? { quota_window_minutes: quotaWindowMinutes }
          : {}),
        ...(record.unavailable === true ? { unavailable: true } : {}),
        ...(record.quota_exceeded === true ? { quota_exceeded: true } : {}),
        ...(record.retryable === true ? { retryable: true } : {}),
        ...(nextRetryAfter !== undefined ? { next_retry_after: nextRetryAfter } : {}),
        ...(nextRecoverAt !== undefined ? { next_recover_at: nextRecoverAt } : {}),
      };
    })
    .filter((entry): entry is AuthFileRestriction => Boolean(entry));
  return restrictions.length > 0 ? restrictions : undefined;
};

const parseAuthFilesUiStateBucket = (value: unknown): AuthFilesUiState | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  // Reject tenant-store wrappers so only real UI-state objects are accepted.
  if ("byTenant" in record && !("filter" in record) && !("tab" in record) && !("page" in record)) {
    return null;
  }
  const output: AuthFilesUiState = {};
  if (record.tab === "files" || record.tab === "excluded" || record.tab === "alias") {
    output.tab = record.tab;
  }
  if (typeof record.filter === "string") output.filter = record.filter;
  if (typeof record.tagFilter === "string") output.tagFilter = record.tagFilter;
  if (
    typeof record.statusFilter === "string" &&
    AUTH_FILE_STATUS_FILTERS.includes(record.statusFilter as AuthFileStatusFilter)
  ) {
    output.statusFilter = record.statusFilter as AuthFileStatusFilter;
  }
  if (typeof record.search === "string") output.search = record.search;
  if (typeof record.page === "number" && Number.isFinite(record.page)) {
    output.page = Math.max(1, Math.round(record.page));
  }
  return output;
};

/**
 * Read auth-files UI filters for a tenant (file group, status, search, page).
 * Prefer explicit tenantId; fall back to the active cache tenant from AuthProvider.
 * Legacy unscoped v3 payloads migrate into the default tenant bucket on first write.
 */
export const readAuthFilesUiState = (
  tenantId?: string | null,
): AuthFilesUiState | null => {
  if (typeof window === "undefined") return null;
  const tenantKey = normalizeCacheTenantId(tenantId ?? getActiveCacheTenantId());
  return readTenantBucket({
    key: AUTH_FILES_UI_STATE_KEY,
    tenantId: tenantKey,
    parseBucket: parseAuthFilesUiStateBucket,
    // v3 may still hold a single unscoped UI-state object mid-migration.
    acceptUnscopedCurrent: true,
  });
};

export const writeAuthFilesUiState = (
  state: AuthFilesUiState,
  tenantId?: string | null,
) => {
  if (typeof window === "undefined") return;
  const tenantKey = normalizeCacheTenantId(tenantId ?? getActiveCacheTenantId());
  const bucket = parseAuthFilesUiStateBucket(state) ?? {};
  writeTenantBucket({
    key: AUTH_FILES_UI_STATE_KEY,
    tenantId: tenantKey,
    parseBucket: parseAuthFilesUiStateBucket,
    acceptUnscopedCurrent: true,
    bucket,
  });
};

const sanitizeModelOwnerGroupMap = (value: unknown): AuthFilesModelOwnerGroupMap => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const output: AuthFilesModelOwnerGroupMap = {};
  for (const [rawKey, rawValue] of Object.entries(value as Record<string, unknown>)) {
    const key = normalizeProviderKey(rawKey);
    const owner =
      typeof rawValue === "string" ? rawValue.trim().replace(/\s+/g, "-").toLowerCase() : "";
    if (!key || key === "all" || !owner) continue;
    output[key] = owner;
  }
  return output;
};

export const readAuthFilesModelOwnerGroupMap = (): AuthFilesModelOwnerGroupMap => {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(AUTH_FILES_MODEL_OWNER_GROUP_MAP_KEY);
    if (!raw) return {};
    return sanitizeModelOwnerGroupMap(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
};

export const writeAuthFilesModelOwnerGroupMap = (map: AuthFilesModelOwnerGroupMap) => {
  if (typeof window === "undefined") return;
  const normalized = sanitizeModelOwnerGroupMap(map);
  try {
    if (Object.keys(normalized).length === 0) {
      window.localStorage.removeItem(AUTH_FILES_MODEL_OWNER_GROUP_MAP_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_FILES_MODEL_OWNER_GROUP_MAP_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage failures; the in-memory selection still updates.
  }
};

export const sanitizeAuthFilesForCache = (files: AuthFileItem[]): AuthFileItem[] =>
  files.map((file) => ({
    id: file.id,
    name: file.name,
    type: file.type,
    provider: file.provider,
    label: file.label,
    email: file.email,
    account: file.account,
    account_type: file.account_type,
    auth_index: file.auth_index,
    authIndex: file.authIndex,
    auth_subject_id: file.auth_subject_id,
    authSubjectId: file.authSubjectId,
    disabled: file.disabled,
    status: file.status,
    status_message: file.status_message,
    unavailable: file.unavailable,
    next_retry_after: file.next_retry_after,
    restrictions: sanitizeAuthFileRestrictionsForCache(file.restrictions),
    modified: file.modified,
    modtime: file.modtime,
    size: file.size,
    runtimeOnly: file.runtimeOnly,
    runtime_only: file.runtime_only,
    plan_type: file.plan_type,
    planType: file.planType,
    shared_subscription: file.shared_subscription,
    account_status_scope: file.account_status_scope,
    subject_scope: file.subject_scope,
    share_eligible: file.share_eligible,
    usage_history_complete: file.usage_history_complete,
    usage_projected_since: file.usage_projected_since,
    subscription_started_at: file.subscription_started_at,
    subscriptionStartedAt: file.subscriptionStartedAt,
    subscription_start_at: file.subscription_start_at,
    subscriptionStartAt: file.subscriptionStartAt,
    subscription_started_at_ms: file.subscription_started_at_ms,
    subscriptionStartedAtMs: file.subscriptionStartedAtMs,
    subscription_period: file.subscription_period,
    subscriptionPeriod: file.subscriptionPeriod,
    subscription_expires_at: file.subscription_expires_at,
    subscriptionExpiresAt: file.subscriptionExpiresAt,
    subscription_expires_at_ms: file.subscription_expires_at_ms,
    subscriptionExpiresAtMs: file.subscriptionExpiresAtMs,
    subscription_remaining_minutes: file.subscription_remaining_minutes,
    subscriptionRemainingMinutes: file.subscriptionRemainingMinutes,
    subscription_expired: file.subscription_expired,
    subscriptionExpired: file.subscriptionExpired,
    default_tags: normalizeTagList(file.default_tags),
    custom_tags: normalizeTagList(file.custom_tags),
    hidden_default_tags: normalizeTagList(file.hidden_default_tags),
    display_tags: Array.isArray(file.display_tags)
      ? normalizeTagList(file.display_tags)
      : undefined,
    claude_oauth_health: sanitizeClaudeOAuthHealthForCache(file.claude_oauth_health),
    identity_fingerprint_summary: sanitizeIdentityFingerprintSummaryForCache(
      file.identity_fingerprint_summary,
    ),
    id_token: sanitizeDecodedIdToken(file.id_token),
  }));

const sanitizeConnectivityByFileNameForCache = (
  connectivityByFileName: unknown,
  fileNames?: Set<string>,
): Record<string, AuthFileConnectivityCacheSnapshot> | undefined => {
  if (
    !connectivityByFileName ||
    typeof connectivityByFileName !== "object" ||
    Array.isArray(connectivityByFileName)
  ) {
    return undefined;
  }
  const output: Record<string, AuthFileConnectivityCacheSnapshot> = {};
  for (const [fileName, raw] of Object.entries(
    connectivityByFileName as Record<string, unknown>,
  )) {
    if (!fileName || (fileNames && !fileNames.has(fileName))) continue;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const snapshot = raw as Record<string, unknown>;
    const latencyMs =
      typeof snapshot.latencyMs === "number" && Number.isFinite(snapshot.latencyMs)
        ? Math.max(0, snapshot.latencyMs)
        : null;
    const error = snapshot.error === true;
    if (latencyMs === null && !error) continue;
    output[fileName] = { latencyMs, error };
  }
  return Object.keys(output).length > 0 ? output : undefined;
};

const sanitizeCycleByAuthIndexForCache = (
  cycleByAuthIndex: unknown,
): Record<string, AuthFileCycleCacheSnapshot> | undefined => {
  if (!cycleByAuthIndex || typeof cycleByAuthIndex !== "object" || Array.isArray(cycleByAuthIndex)) {
    return undefined;
  }
  const output: Record<string, AuthFileCycleCacheSnapshot> = {};
  for (const [authIndex, raw] of Object.entries(
    cycleByAuthIndex as Record<string, unknown>,
  )) {
    const key = typeof authIndex === "string" ? authIndex.trim() : "";
    if (!key || !raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const snapshot = raw as Record<string, unknown>;
    const calls =
      typeof snapshot.calls === "number" && Number.isFinite(snapshot.calls)
        ? Math.max(0, Math.round(snapshot.calls))
        : null;
    if (calls === null) continue;
    const cycleCostTotal =
      typeof snapshot.cycleCostTotal === "number" && Number.isFinite(snapshot.cycleCostTotal)
        ? snapshot.cycleCostTotal
        : null;
    const cycleTotalTokens =
      typeof snapshot.cycleTotalTokens === "number" &&
      Number.isFinite(snapshot.cycleTotalTokens)
        ? Math.max(0, Math.round(snapshot.cycleTotalTokens))
        : null;
    const weeklyQuotaUsedPercent =
      typeof snapshot.weeklyQuotaUsedPercent === "number" &&
      Number.isFinite(snapshot.weeklyQuotaUsedPercent)
        ? snapshot.weeklyQuotaUsedPercent
        : null;
    output[key] = { calls, cycleCostTotal, cycleTotalTokens, weeklyQuotaUsedPercent };
  }
  return Object.keys(output).length > 0 ? output : undefined;
};

const sanitizeDisplayPlanByFileNameForCache = (
  displayPlanByFileName: unknown,
  fileNames?: Set<string>,
): Record<string, string> | undefined => {
  if (
    !displayPlanByFileName ||
    typeof displayPlanByFileName !== "object" ||
    Array.isArray(displayPlanByFileName)
  ) {
    return undefined;
  }
  const output: Record<string, string> = {};
  for (const [fileName, raw] of Object.entries(
    displayPlanByFileName as Record<string, unknown>,
  )) {
    if (!fileName || (fileNames && !fileNames.has(fileName))) continue;
    const planType = normalizePlanType(raw);
    if (!planType) continue;
    output[fileName] = planType;
  }
  return Object.keys(output).length > 0 ? output : undefined;
};

const parseAuthFilesDataCacheBucket = (
  value: unknown,
): AuthFilesDataCacheBucket | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const parsed = value as Partial<AuthFilesDataCacheBucket> & { tenantId?: string };
  const files = Array.isArray(parsed.files) ? (parsed.files as AuthFileItem[]) : null;
  if (!files) return null;
  const savedAtMs =
    typeof parsed.savedAtMs === "number" && Number.isFinite(parsed.savedAtMs)
      ? parsed.savedAtMs
      : null;
  if (savedAtMs === null) return null;
  return {
    savedAtMs,
    files,
    usageData:
      parsed.usageData && typeof parsed.usageData === "object"
        ? (parsed.usageData as EntityStatsResponse)
        : undefined,
    quotaByFileName: sanitizeQuotaByFileNameForCache(parsed.quotaByFileName),
    cycleByAuthIndex: sanitizeCycleByAuthIndexForCache(parsed.cycleByAuthIndex),
    connectivityByFileName: sanitizeConnectivityByFileNameForCache(
      parsed.connectivityByFileName,
    ),
    displayPlanByFileName: sanitizeDisplayPlanByFileNameForCache(parsed.displayPlanByFileName),
  };
};

const isAuthFilesDataCacheFresh = (
  cache: AuthFilesDataCacheBucket,
  nowMs = Date.now(),
): boolean => nowMs - cache.savedAtMs <= AUTH_FILES_DATA_CACHE_TTL_MS;

/**
 * Read auth-files list/quota cache for a tenant.
 * Prefer explicit tenantId; fall back to the active cache tenant from AuthProvider.
 */
export const readAuthFilesDataCache = (
  tenantId?: string | null,
): AuthFilesDataCache | null => {
  const tenantKey = normalizeCacheTenantId(tenantId ?? getActiveCacheTenantId());
  const bucket = readTenantBucket({
    key: AUTH_FILES_DATA_CACHE_KEY,
    tenantId: tenantKey,
    legacyKey: AUTH_FILES_DATA_CACHE_KEY_V2,
    parseBucket: parseAuthFilesDataCacheBucket,
    // v3 may still hold a single unscoped bucket mid-migration.
    acceptUnscopedCurrent: true,
  });
  if (!bucket || !isAuthFilesDataCacheFresh(bucket)) return null;
  return { tenantId: tenantKey, ...bucket };
};

export const writeAuthFilesDataCache = (cache: AuthFilesDataCache) => {
  const tenantKey = normalizeCacheTenantId(cache.tenantId || getActiveCacheTenantId());
  writeTenantBucket({
    key: AUTH_FILES_DATA_CACHE_KEY,
    tenantId: tenantKey,
    legacyKey: AUTH_FILES_DATA_CACHE_KEY_V2,
    parseBucket: parseAuthFilesDataCacheBucket,
    acceptUnscopedCurrent: true,
    legacyKeysToRemove: [AUTH_FILES_DATA_CACHE_KEY_V2],
    bucket: {
      savedAtMs: cache.savedAtMs,
      files: cache.files,
      usageData: cache.usageData,
      quotaByFileName: cache.quotaByFileName,
      cycleByAuthIndex: cache.cycleByAuthIndex,
      connectivityByFileName: cache.connectivityByFileName,
      displayPlanByFileName: cache.displayPlanByFileName,
    },
    merge: (previous, next) => {
      const freshPrevious = previous && isAuthFilesDataCacheFresh(previous) ? previous : null;
      const fileNames = new Set(next.files.map((file) => file.name).filter(Boolean));
      return {
        savedAtMs: next.savedAtMs,
        files: next.files,
        usageData: next.usageData ?? freshPrevious?.usageData,
        quotaByFileName: sanitizeQuotaByFileNameForCache(next.quotaByFileName ?? freshPrevious?.quotaByFileName, fileNames),
        cycleByAuthIndex: sanitizeCycleByAuthIndexForCache(next.cycleByAuthIndex ?? freshPrevious?.cycleByAuthIndex),
        connectivityByFileName: sanitizeConnectivityByFileNameForCache(next.connectivityByFileName ?? freshPrevious?.connectivityByFileName, fileNames),
        displayPlanByFileName: sanitizeDisplayPlanByFileNameForCache(next.displayPlanByFileName ?? freshPrevious?.displayPlanByFileName, fileNames),
      };
    },
  });
};
