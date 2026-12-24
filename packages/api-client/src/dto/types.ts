export interface AuthSnapshot {
  apiBase: string;
  managementKey: string;
  refreshToken?: string;
  rememberPassword: boolean;
  /** Platform-admin override; empty/omitted means home tenant (no X-Effective-Tenant-ID). */
  effectiveTenantId?: string;
  /** User id for the active admin session. */
  accountId?: string;
  username?: string;
  displayName?: string;
  /** Access-token wall clock expiry (ms). */
  expiresAtMs?: number;
  /** Refresh-token wall clock expiry (ms). */
  refreshExpiresAtMs?: number;
  /**
   * Monotonic rotation counter: 1 at login, +1 on every refresh. Tabs use it to
   * decide which persisted token is newer. `refreshExpiresAtMs` cannot serve
   * that role (the backend may shorten it) and token strings cannot be ordered
   * at all. Missing on legacy snapshots, which are treated as 0.
   */
  rotationSeq?: number;
}

export type AuthFileType =
  | "qwen"
  | "kimi"
  | "gemini"
  | "gemini-cli"
  | "aistudio"
  | "claude"
  | "codex"
  | "antigravity"
  | "xai"
  | "iflow"
  | "vertex"
  | "empty"
  | "unknown";

export type AuthFileSubscriptionPeriod = "monthly" | "yearly";

/**
 * The account's subscription as the AI account status API reported it, shared
 * by every tenant holding the account. The fields move together: a refresh that
 * reports a subscription replaces the whole set. Mirror of the domain type.
 */
export interface AuthFileSharedSubscription {
  started_at?: string | null;
  expires_at?: string | null;
  /** "probe" is a live read of the provider's billing; "signed_claims" a token snapshot. */
  source?: "probe" | "signed_claims" | "migration" | string | null;
  renews_at?: string | null;
  cancels_at?: string | null;
  period?: string | null;
  state?: "active" | "canceling" | "past_due" | "inactive" | string | null;
  checked_at?: string | null;
}

export interface TagDisplayFields {
  default_tags?: string[];
  custom_tags?: string[];
  hidden_default_tags?: string[];
  display_tags?: string[];
}

export interface AuthFileRestriction {
  scope?: "auth" | "model" | string;
  model?: string;
  status?: string;
  status_message?: string;
  unavailable?: boolean;
  http_status?: number;
  code?: string;
  reason?: string;
  quota_window?: string;
  quota_window_minutes?: number;
  quota_exceeded?: boolean;
  retryable?: boolean;
  next_retry_after?: string | number;
  next_recover_at?: string | number;
  /** 为什么被暂停调度的原因码；只在确实有东西被暂停时才有，旧后端没有。 */
  cooldown_reason?: string;
}

/** 账号上一个正在冷却的模型（GET /auth-files 的 `model_cooldowns`）；旧后端没有这个字段。 */
export interface AuthFileModelCooldown {
  model: string;
  reason?: string;
  /** 暂停到何时（ISO 时间）；没有表示要等探测确认才恢复。 */
  until?: string | number;
  http_status?: number;
  quota_exceeded?: boolean;
}

export interface ClaudeOAuthHealthWindow {
  status?: string;
  reset_at?: string;
  utilization?: number;
  exceeded?: boolean;
  surpassed_threshold?: boolean;
  updated_at?: string;
}

export interface ClaudeOAuthRuntimeProfile {
  name?: string;
  identity_fingerprint?: string;
  transport?: string;
  egress?: string;
}

export interface ClaudeOAuthHealth {
  enabled?: boolean;
  status?: string;
  updated_at?: string;
  refresh_available?: boolean;
  last_runtime_status?: number;
  last_runtime_at?: string;
  last_refresh_at?: string;
  last_401_at?: string;
  last_401_message?: string;
  temporary_unschedulable_until?: string;
  temporary_unschedulable_reason?: string;
  windows?: {
    five_hour?: ClaudeOAuthHealthWindow;
    seven_day?: ClaudeOAuthHealthWindow;
  };
  runtime_profile?: ClaudeOAuthRuntimeProfile;
}

export interface AuthFileCodexAllowedClientPresetInfo {
  id: string;
  label: string;
  description?: string;
}

export interface AuthFileCodexOAuthAdmission {
  enabled?: boolean;
  allowed_clients?: string[];
  available_allowed_clients?: AuthFileCodexAllowedClientPresetInfo[];
}

/** A Codex image model this account can pin the injected tool to. */
export interface AuthFileCodexImageModel {
  id: string;
  display_name?: string;
  description?: string;
  supports_edit?: boolean;
}

export interface AuthFileCodexImageGenerationBridge {
  enabled?: boolean;
  /** Pinned image model; empty means the build default. */
  model?: string;
  /**
   * Selectable models, reported by the server rather than held in the panel:
   * Codex serves several gpt-image releases and more are added over time, so a
   * list maintained here would go stale the first time one shipped.
   */
  available_models?: AuthFileCodexImageModel[];
}

export type AuthFileIdentityFingerprintProvider =
  "claude" | "codex" | "gemini" | "xai" | "kimi" | "antigravity";
export type AuthFileIdentityFingerprintSource =
  "learned" | "preset" | "builtin_default";

export interface AuthFileIdentityFingerprintSummary {
  provider: AuthFileIdentityFingerprintProvider;
  account_key?: string;
  auth_subject_id?: string;
  enabled: boolean;
  primary_source: AuthFileIdentityFingerprintSource;
  learned: boolean;
  learned_fields: number;
  effective_fields: number;
  source_counts: Partial<Record<AuthFileIdentityFingerprintSource, number>>;
  profile_key?: string;
  profile_family?: string;
  client_product?: string;
  client_variant?: string;
  version?: string;
  updated_at?: string;
  last_seen_at?: string;
}

export interface AuthFileItem extends TagDisplayFields {
  /** Stable backend auth-file channel id used by moderation bindings. */
  id?: string;
  name: string;
  type?: AuthFileType | string;
  provider?: string;
  label?: string;
  email?: string;
  plan_type?: string;
  planType?: string;
  account_type?: string;
  account?: string;
  size?: number;
  authIndex?: string | number | null;
  auth_index?: string | number | null;
  /** Canonical subject id shared by multi-file accounts (status merge key). */
  auth_subject_id?: string | null;
  authSubjectId?: string | null;
  account_status_scope?: string;
  subject_scope?: "shared" | "tenant" | string;
  share_eligible?: boolean;
  usage_history_complete?: boolean;
  usage_projected_since?: string | null;
  shared_subscription?: AuthFileSharedSubscription | null;
  runtimeOnly?: boolean | string;
  runtime_only?: boolean | string;
  disabled?: boolean;
  status?: string;
  status_message?: string;
  unavailable?: boolean;
  next_retry_after?: string | number;
  restrictions?: AuthFileRestriction[];
  model_cooldowns?: AuthFileModelCooldown[];
  modified?: number;
  modtime?: number;
  subscription_started_at?: string;
  subscriptionStartedAt?: string;
  subscription_start_at?: string;
  subscriptionStartAt?: string;
  subscription_started_at_ms?: number;
  subscriptionStartedAtMs?: number;
  subscription_period?: AuthFileSubscriptionPeriod | string;
  subscriptionPeriod?: AuthFileSubscriptionPeriod | string;
  subscription_expires_at?: string;
  subscriptionExpiresAt?: string;
  subscription_expires_at_ms?: number;
  subscriptionExpiresAtMs?: number;
  subscription_remaining_minutes?: number;
  subscriptionRemainingMinutes?: number;
  subscription_expired?: boolean;
  subscriptionExpired?: boolean;
  claude_oauth_health?: ClaudeOAuthHealth;
  codex_oauth_admission?: AuthFileCodexOAuthAdmission;
  codex_image_generation_bridge?: AuthFileCodexImageGenerationBridge;
  identity_fingerprint_summary?: AuthFileIdentityFingerprintSummary;
  codex_cli_only?: boolean;
  codex_cli_only_allowed_clients?: string[];
  /** xAI OAuth: true = official API quota, false = Grok Build/CLI subscription. */
  using_api?: boolean;
  /** Max concurrent requests allowed for this account (0 or unset = unlimited). */
  concurrency_limit?: number;
  /** Codex identity fingerprint convergence mode override: "off", "device", "session", "full", or unset. */
  codex_convergence_mode?: "off" | "device" | "session" | "full" | "";
  /** Codex service_tier policy override; upstream enforces model/account eligibility. */
  codex_service_tier?: "default" | "pass" | "priority" | "ultrafast" | "flex" | "drop" | "";
  /**
   * 系统租户视角：平台把这个账号共享给了谁（未共享时没有），原样 `{all, tenant_ids}`，
   * 读的时候用 normalizeResourceSharing。
   */
  sharing?: { all?: boolean; tenant_ids?: string[] } | null;
  /**
   * 系统租户视角：还各自持有同一上游账号副本凭据的租户。副本和共享凭据每次刷新都会让对方的
   * refresh token 失效，应该删掉副本改用共享。
   */
  tenant_copies?: { id: string; name: string }[];
  /** 非系统租户视角：这个自有账号与某个平台共享账号是同一上游账号。 */
  duplicates_shared?: boolean;
  /**
   * 非系统租户视角：另外还有几个租户导入了同一个上游账号（启用中的凭据，不含 API Key、
   * 不含已共享给本租户的那份平台账号）。额度共用；若是同一份凭据文件，各自刷新还会互相
   * 顶掉 refresh token。旧后端没有这个字段。
   */
  copies_elsewhere?: number;
  /** 同上，只有平台管理员能看到是哪几个租户。 */
  copies_elsewhere_tenants?: { id: string; name: string }[];
  /** shared_files 里的条目恒为 true：平台共享给本租户的只读账号。 */
  shared?: boolean;
  [key: string]: unknown;
}

export interface AuthFilesResponse {
  files: AuthFileItem[];
  total?: number;
  /**
   * 非系统租户视角：平台共享给本租户的账号（只读摘要，没有 path、token 等）。
   * 旧后端、系统租户都没有这个字段。
   */
  shared_files?: AuthFileItem[];
  /** 平台共享能力；旧后端没有这个字段，此时所有共享界面都要隐藏。 */
  sharing?: { supported?: boolean; manageable?: boolean };
}

export interface UsageDetail {
  timestamp: string;
  failed: boolean;
  source: string;
  auth_index: string;
  latency_ms?: number;
  tokens: {
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    cached_tokens: number;
    total_tokens: number;
  };
}

export interface UsageData {
  total_requests: number;
  success_count: number;
  failure_count: number;
  total_tokens: number;
  apis: Record<
    string,
    {
      total_requests: number;
      total_tokens: number;
      models: Record<
        string,
        {
          total_requests: number;
          total_tokens: number;
        }
      >;
    }
  >;
  requests_by_day: Record<string, number>;
  requests_by_hour: Record<string, number>;
  tokens_by_day: Record<string, number>;
  tokens_by_hour: Record<string, number>;
}

export interface ChartDataResponse {
  daily_series: {
    date: string;
    requests: number;
    failed_requests: number;
    input_tokens: number;
    output_tokens: number;
  }[];
  model_distribution: { model: string; requests: number; tokens: number }[];
  hourly_tokens: {
    hour: string;
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    cached_tokens: number;
    total_tokens: number;
  }[];
  hourly_models: { hour: string; model: string; requests: number }[];
  apikey_distribution: { api_key: string; name: string; requests: number; tokens: number }[];
}

export interface EntityStatPoint {
  entity_name: string;
  requests: number;
  failed: number;
  avg_latency: number;
  total_tokens: number;
}

export interface EntityStatsResponse {
  source: EntityStatPoint[];
  auth_index: EntityStatPoint[];
}

export interface ProviderModel {
  name?: string;
  alias?: string;
  priority?: number;
  testModel?: string;
}

export interface ProviderApiKeyEntry {
  /** Stable backend channel id used by moderation bindings. */
  id?: string;
  apiKey: string;
  disabled?: boolean;
  proxyUrl?: string;
  proxyId?: string;
  headers?: Record<string, string>;
}

export interface OpenAIProvider {
  /** Stable backend provider channel id used by moderation bindings. */
  id?: string;
  name: string;
  disabled?: boolean;
  baseUrl?: string;
  prefix?: string;
  headers?: Record<string, string>;
  models?: ProviderModel[];
  apiKeyEntries?: ProviderApiKeyEntry[];
  priority?: number;
  testModel?: string;
  /** 覆盖全局 disable-cooling，对这个供应商的所有 Key 生效；undefined 表示跟随全局。 */
  disableCooling?: boolean;
  /** Codex 工具桥开关（`codex-tool-bridge`）；默认关闭。 */
  codexToolBridge?: boolean;
}

export interface ProviderSimpleConfig {
  /** Stable backend provider-key channel id used by moderation bindings. */
  id?: string;
  apiKey: string;
  disabled?: boolean;
  name?: string;
  prefix?: string;
  baseUrl?: string;
  proxyUrl?: string;
  proxyId?: string;
  headers?: Record<string, string>;
  models?: ProviderModel[];
  excludedModels?: string[];
  visionFallbackModel?: string;
  /** Dashboard session for Cline and Ollama Cloud usage checks. */
  authCookie?: string;
  skipAnthropicProcessing?: boolean;
  /** 覆盖全局 disable-cooling；undefined 表示跟随全局。 */
  disableCooling?: boolean;
  /** Codex 工具桥开关（`codex-tool-bridge`），仅 OpenCode Go 使用；默认关闭。 */
  codexToolBridge?: boolean;
}

export interface OpenCodeGoUsageItem {
  type: "rolling" | "weekly" | "monthly" | string;
  label: string;
  percentage: number;
  resets_in: string;
}

export interface OpenCodeGoUsageResponse {
  usage: OpenCodeGoUsageItem[];
}

export type BedrockAuthMode = "api-key" | "sigv4";

export interface BedrockProviderConfig extends ProviderSimpleConfig {
  authMode: BedrockAuthMode;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
  region?: string;
  forceGlobal?: boolean;
}

export type OAuthProvider =
  | "codex"
  | "anthropic"
  | "antigravity"
  | "xai"
  | "gemini-cli"
  | "kimi"
  | "qwen"
  | "iflow";

/**
 * How a started login completes. `redirect`: the browser lands on a localhost
 * callback whose address is pasted back on remote deployments. `code`: the
 * provider's page shows a code to paste. `device`: approve a user code, nothing
 * to paste. Servers older than CliRelay#1127 omit it, so callers infer it.
 */
export type OAuthLoginFlow = "redirect" | "code" | "device";

export interface OAuthStartResponse {
  url: string;
  state?: string;
  flow?: OAuthLoginFlow;
  /** RFC 3339 time the login stops accepting a callback. */
  expires_at?: string;
  /** Device flow only. */
  user_code?: string;
  verification_uri?: string;
  expires_in?: number;
}

export interface OAuthAuthStatusResponse {
  status: "ok" | "wait" | "error";
  error?: string;
  /** Machine-readable reason, e.g. `oauth_login_expired` (CliRelay#1127+). */
  code?: string;
}

export interface OAuthCallbackResponse {
  status: "ok";
}

export interface OAuthModelAliasEntry {
  name: string;
  alias: string;
  fork?: boolean;
}

export interface IFlowCookieAuthResponse {
  status: "ok" | "error";
  error?: string;
  saved_path?: string;
  email?: string;
  expired?: string;
  type?: string;
}

/** The server segment of POST /oauth-import/{kind}. */
export type CredentialImportKind =
  | "anthropic-session"
  | "codex-refresh-token"
  | "antigravity-refresh-token"
  | "xai-sso";

export interface CredentialImportResponse {
  status: "ok" | "error";
  /** Stable machine code on failure; the panel keys its message on it. */
  code?: string;
  error?: string;
  saved_path?: string;
  provider?: string;
  email?: string;
  organization?: string;
  plan?: string;
  label?: string;
}

export interface LogsQuery {
  after?: number;
  limit?: number;
}

export interface LogsResponse {
  lines: string[];
  "line-count": number;
  "latest-timestamp": number;
}

export interface ErrorLogFile {
  name: string;
  size?: number;
  modified?: number;
  request_id?: string;
  status?: number;
  error_code?: string;
  error_type?: string;
  original_url?: string;
  effective_url?: string;
  route_group?: string;
  route_path?: string;
  model?: string;
  provider?: string;
  upstream_status?: number;
  rejected_by?: string;
}

export interface ErrorLogsResponse {
  files?: ErrorLogFile[];
}

export interface ApiCallRequest {
  authIndex?: string;
  method: string;
  url: string;
  header?: Record<string, string>;
  data?: string;
}

export interface ApiCallResult<T = unknown> {
  statusCode: number;
  header: Record<string, string[]>;
  bodyText: string;
  body: T | null;
}

/** Backend AccountStatusView quota item (authoritative). */
export interface AiAccountQuotaItemDto {
  quota_key: string;
  quota_label?: string;
  percent?: number | null;
  reset_at?: string | null;
  window_seconds?: number | null;
  /** Optional display value (xai / Gemini / Kiro cards). */
  value?: string;
  /** Optional secondary meta text. */
  meta?: string;
  /**
   * When this window was last confirmed by the upstream. Upstreams report only a
   * subset of windows on many probes, so a window carried forward by the backend
   * merge keeps an older timestamp than its siblings. Absent on pre-migration rows.
   */
  observed_at?: string | null;
  /**
   * What the proxy spent inside this window so far, in USD at its own model
   * prices — an estimate, not the upstream's bill. Absent from backends before
   * `capabilities["quota-window-spend"]`, and on windows whose start is unknown or
   * that no model request draws on; absent never means "nothing spent".
   */
  used_cost_usd?: number | null;
}

/** Backend AccountStatusView usage summary (authoritative). */
export interface AiAccountUsageSummaryDto {
  auth_subject_id?: string;
  /** Shared physical-account lifetime projection, never tenant billing. */
  request_total?: number | null;
  success_total?: number | null;
  failure_total?: number | null;
  cost_total?: number | null;
  success_rate?: number | null;
  request_total_7d?: number | null;
  cost_total_7d?: number | null;
  request_total_30d?: number | null;
  success_total_30d?: number | null;
  failure_total_30d?: number | null;
  cycle_request_total?: number | null;
  cycle_cost_total?: number | null;
  cycle_total_tokens?: number | null;
  cycle_known?: boolean;
  cycle_start?: string | null;
  projected_since?: string | null;
  history_complete?: boolean;
  weekly_quota_used_percent?: number | null;
  updated_at?: string | null;
}

/**
 * Backend currently returns restriction_summary as a plain string.
 * Keep optional structured fields only if a future backend emits an object.
 */
export type AiAccountRestrictionSummaryDto = string;

/** Backend AccountStatusView (authoritative read model). */
export interface AiAccountLatestStatusDto {
  auth_subject_id?: string;
  auth_index: string;
  provider?: string;
  status_scope?: "shared_subject" | string;
  subject_scope?: "shared" | "tenant" | string;
  share_eligible?: boolean;
  subject_seed_kind?: string;
  current_tenant_binding_count?: number | null;
  refresh_state?: string;
  health_status?: string;
  plan_type?: string | null;
  /** xAI JWT bot_flag_source / bfs risk marker (1 or 2 when flagged). */
  bot_flagged?: boolean;
  bot_flag_source?: number | null;
  /** Authoritative: string summary from backend. */
  restriction_summary?: string | null;
  error_summary?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  error_detail?: string | null;
  quotas: AiAccountQuotaItemDto[];
  usage?: AiAccountUsageSummaryDto | null;
  subscription_started_at?: string | null;
  subscription_expires_at?: string | null;
  subscription_source?: "probe" | "signed_claims" | "migration" | string | null;
  /** Live billing reads (source "probe") only; absent from older backends. */
  subscription_renews_at?: string | null;
  subscription_cancels_at?: string | null;
  subscription_period?: string | null;
  subscription_state?: "active" | "canceling" | "past_due" | "inactive" | string | null;
  subscription_checked_at?: string | null;
  /** Optional Codex reset-credit fields retained by backend. */
  reset_credit_count?: number | null;
  reset_credit_expirations?: string[];
  upstream_checked_at?: string | null;
  /**
   * When the quota payload itself was last confirmed. Lags upstream_checked_at
   * while probes fail — the attempt moves, the data does not.
   */
  quota_observed_at?: string | null;
  usage_updated_at?: string | null;
  expires_at?: string | null;
  version?: number | string | null;
  updated_at?: string | null;
}

/** GET /ai-accounts/status */
export interface AiAccountsStatusSnapshotDto {
  items: AiAccountLatestStatusDto[];
  /** What the backend adds to the items, e.g. `quota-window-spend`. */
  capabilities?: Record<string, boolean>;
}

/** POST /ai-accounts/status-refresh */
export interface AiAccountStatusRefreshRequest {
  auth_indexes: string[];
  force: boolean;
}

export interface AiAccountStatusRefreshAcceptedDto {
  job_id: string;
  accepted: number;
  deduplicated: number;
  /** Auth indexes skipped by the backend (not a count). */
  skipped?: string[];
}

export type AiAccountStatusRefreshJobState = "running" | "completed";

export type AiAccountStatusRefreshAccountState =
  "queued" | "running" | "success" | "error";

export interface AiAccountStatusRefreshAccountResultDto {
  auth_index: string;
  auth_subject_id?: string;
  state: AiAccountStatusRefreshAccountState;
  error_code?: string | null;
  error_summary?: string | null;
  error_message?: string | null;
  error_detail?: string | null;
  updated_at?: string | null;
  result?: AiAccountLatestStatusDto | null;
}

/** GET /ai-accounts/status-refresh/:job_id */
export interface AiAccountStatusRefreshJobDto {
  job_id: string;
  tenant_id?: string;
  state: AiAccountStatusRefreshJobState;
  total: number;
  completed: number;
  failed: number;
  created_at?: string | null;
  updated_at?: string | null;
  results: AiAccountStatusRefreshAccountResultDto[];
}
