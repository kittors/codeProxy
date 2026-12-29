import { pickCacheRateFields, type CacheRateFields } from "@code-proxy/domain/usage/cacheRate";
import { apiClient } from "../client/client";
import type { UsageData, ChartDataResponse, EntityStatsResponse } from "../dto/types";
import { readUsageLogsCapabilities, type UsageLogsCapabilities } from "./usageLogsCapabilities";
import { readUsageLogsFacetTotals, type UsageLogsFacetTotals } from "./usageLogsFacetTotals";

export interface UsageExportPayload {
  version?: number;
  exported_at?: string;
  usage?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface UsageImportResponse {
  added?: number;
  skipped?: number;
  total_requests?: number;
  failed_requests?: number;
  [key: string]: unknown;
}

export interface ClearUsageLogsResponse {
  deleted_logs: number;
  deleted_contents: number;
  cleared_body_rows?: number;
  cleared_detail_rows?: number;
  cleared_legacy_rows?: number;
}

export interface ClearUsageLogsPayload {
  clear_body_content: boolean;
  clear_detail_content: boolean;
  clear_request_records: boolean;
}

export interface AuthFileGroupTrendPoint {
  date: string;
  requests: number;
}

export interface AuthFileQuotaTrendPoint {
  date: string;
  percent: number | null;
  samples: number;
}

export interface AuthFileQuotaTrendSeries {
  quota_key: string;
  quota_label: string;
  window_seconds: number;
  points: AuthFileQuotaTrendPoint[];
}

export interface AuthFileGroupTrendResponse {
  days: number;
  group: string;
  points: AuthFileGroupTrendPoint[];
  quota_points: AuthFileQuotaTrendPoint[];
  quota_series: AuthFileQuotaTrendSeries[];
}

export interface AuthFileTrendUsagePoint {
  date?: string;
  hour?: string;
  requests: number;
  cost?: number;
}

export interface AuthFileTrendQuotaPoint {
  timestamp: string;
  percent: number | null;
  reset_at?: string;
}

export interface AuthFileTrendQuotaSeries {
  quota_key: string;
  quota_label: string;
  window_seconds: number;
  points: AuthFileTrendQuotaPoint[];
}

export interface AuthFileTrendResponse {
  auth_index: string;
  days: number;
  hours: number;
  request_total: number;
  cycle_request_total: number;
  cycle_cost_total: number;
  cycle_total_tokens?: number | null;
  /** Pool-wide share of the cycle's quota consumed, across every surface. */
  weekly_quota_used_percent: number | null;
  /**
   * Share consumed by traffic the proxy forwards — the only divisor that lines
   * up with cycle_cost_total. Equal to weekly_quota_used_percent for providers
   * that bill one pool per surface; smaller for xAI, whose weekly pool is shared
   * with Grok Chat. Null when the backend found no attributable window.
   */
  projection_quota_used_percent?: number | null;
  /** True when the two percentages above can legitimately differ (xAI). */
  projection_quota_attributable?: boolean;
  cycle_known?: boolean;
  cycle_start: string;
  daily_usage: AuthFileTrendUsagePoint[];
  hourly_usage: AuthFileTrendUsagePoint[];
  quota_series: AuthFileTrendQuotaSeries[];
}

export interface AuthFileQuotaSnapshotPointPayload {
  quota_key: string;
  quota_label?: string;
  percent: number | null;
  reset_at?: string;
  window_seconds?: number;
}

export interface AuthFileQuotaSnapshotPayload {
  auth_index: string;
  provider?: string;
  quotas?: Record<string, number | null>;
  quota_points?: AuthFileQuotaSnapshotPointPayload[];
}

export interface EntityStatsScope {
  authIndexes?: string[];
  sources?: string[];
}

const appendUniqueParams = (qs: URLSearchParams, key: string, values?: string[]) => {
  const seen = new Set<string>();
  (values ?? []).forEach((value) => {
    const trimmed = String(value ?? "").trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    qs.append(key, trimmed);
  });
};

const isStringRecord = (value: unknown): value is Record<string, string> =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value).every((entry) => typeof entry === "string");

const isNumberRecord = (value: unknown): value is Record<string, number> =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value).every(
    (entry) => typeof entry === "number" && Number.isFinite(entry) && entry >= 0,
  );

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Normalize backend channel_options; fall back to legacy plain channel names. */
export function normalizeChannelOptions(
  rawOptions: unknown,
  legacyChannels?: unknown,
): UsageChannelFilterOption[] {
  const options: UsageChannelFilterOption[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawOptions)) {
    for (const entry of rawOptions) {
      if (!entry || typeof entry !== "object") continue;
      const record = entry as Record<string, unknown>;
      const value =
        asTrimmedString(record.value) ||
        asTrimmedString(record.auth_index) ||
        asTrimmedString(record.label);
      const label = asTrimmedString(record.label) || asTrimmedString(record.value) || value;
      if (!value || !label) continue;
      const dedupeKey = value.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const authTypeRaw = asTrimmedString(record.auth_type).toLowerCase();
      const authType =
        authTypeRaw === "oauth"
          ? "oauth"
          : authTypeRaw === "api" || authTypeRaw === "api_key" || authTypeRaw === "apikey"
            ? "api"
            : authTypeRaw || undefined;
      options.push({
        value,
        label,
        provider: asTrimmedString(record.provider) || undefined,
        auth_type: authType,
        auth_index: asTrimmedString(record.auth_index) || undefined,
      });
    }
  }

  if (options.length > 0) return options;

  if (Array.isArray(legacyChannels)) {
    for (const channel of legacyChannels) {
      const label = asTrimmedString(channel);
      if (!label) continue;
      const dedupeKey = label.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      options.push({ value: label, label });
    }
  }

  return options;
}

export const usageApi = {
  async getUsage(): Promise<UsageData> {
    const response = await apiClient.get<
      ({ usage?: Partial<UsageData> } & Partial<UsageData>) | null
    >("/usage");
    const candidate =
      response?.usage && typeof response.usage === "object" ? response.usage : response;

    if (!candidate || typeof candidate !== "object") {
      return {
        total_requests: 0,
        success_count: 0,
        failure_count: 0,
        total_tokens: 0,
        apis: {},
        requests_by_day: {},
        requests_by_hour: {},
        tokens_by_day: {},
        tokens_by_hour: {},
      };
    }

    const payload = candidate;

    if (!payload.apis || typeof payload.apis !== "object") {
      return {
        total_requests: 0,
        success_count: 0,
        failure_count: 0,
        total_tokens: 0,
        apis: {},
        requests_by_day: {},
        requests_by_hour: {},
        tokens_by_day: {},
        tokens_by_hour: {},
      };
    }

    return {
      apis: payload.apis,
      total_requests: payload.total_requests ?? 0,
      success_count: payload.success_count ?? 0,
      failure_count: payload.failure_count ?? 0,
      total_tokens: payload.total_tokens ?? 0,
      requests_by_day: payload.requests_by_day || {},
      requests_by_hour: payload.requests_by_hour || {},
      tokens_by_day: payload.tokens_by_day || {},
      tokens_by_hour: payload.tokens_by_hour || {},
    };
  },

  async getChartData(
    days = 7,
    apiKey = "",
    options?: { signal?: AbortSignal },
  ): Promise<ChartDataResponse> {
    const qs = new URLSearchParams({ days: String(days) });
    if (apiKey && apiKey !== "all") qs.set("api_key", apiKey);
    const resp = await apiClient.get<ChartDataResponse>(`/usage/chart-data?${qs.toString()}`, {
      signal: options?.signal,
    });
    return {
      daily_series: Array.isArray(resp?.daily_series) ? resp.daily_series : [],
      model_distribution: Array.isArray(resp?.model_distribution) ? resp.model_distribution : [],
      hourly_tokens: Array.isArray(resp?.hourly_tokens) ? resp.hourly_tokens : [],
      hourly_models: Array.isArray(resp?.hourly_models) ? resp.hourly_models : [],
      apikey_distribution: Array.isArray(resp?.apikey_distribution) ? resp.apikey_distribution : [],
    };
  },

  async getEntityStats(
    days = 7,
    apiKey = "",
    scope?: EntityStatsScope,
    options?: { signal?: AbortSignal },
  ): Promise<EntityStatsResponse> {
    const qs = new URLSearchParams({ days: String(days) });
    if (apiKey && apiKey !== "all") qs.set("api_key", apiKey);
    appendUniqueParams(qs, "auth_index", scope?.authIndexes);
    appendUniqueParams(qs, "source", scope?.sources);
    const path = `/usage/entity-stats?${qs.toString()}`;
    const resp = await (options?.signal
      ? apiClient.get<EntityStatsResponse>(path, { signal: options.signal })
      : apiClient.get<EntityStatsResponse>(path));
    return {
      source: Array.isArray(resp?.source) ? resp.source : [],
      auth_index: Array.isArray(resp?.auth_index) ? resp.auth_index : [],
    };
  },

  async getAuthFileGroupTrend(group: string, days = 7): Promise<AuthFileGroupTrendResponse> {
    const qs = new URLSearchParams({ group, days: String(days) });
    const resp = await apiClient.get<AuthFileGroupTrendResponse>(
      `/usage/auth-file-group-trend?${qs.toString()}`,
    );
    return {
      days: resp?.days ?? days,
      group: resp?.group ?? group,
      points: Array.isArray(resp?.points) ? resp.points : [],
      quota_points: Array.isArray(resp?.quota_points) ? resp.quota_points : [],
      quota_series: Array.isArray(resp?.quota_series) ? resp.quota_series : [],
    };
  },

  async getAuthFileTrend(
    authIndex: string,
    options?: { days?: number; hours?: number },
  ): Promise<AuthFileTrendResponse> {
    const days = options?.days ?? 7;
    const hours = options?.hours ?? 5;
    const qs = new URLSearchParams({
      auth_index: authIndex,
      days: String(days),
      hours: String(hours),
    });
    const resp = await apiClient.get<AuthFileTrendResponse>(
      `/usage/auth-file-trend?${qs.toString()}`,
    );
    return {
      auth_index: resp?.auth_index ?? authIndex,
      days: resp?.days ?? days,
      hours: resp?.hours ?? hours,
      request_total: resp?.request_total ?? 0,
      cycle_request_total: resp?.cycle_request_total ?? 0,
      cycle_cost_total: resp?.cycle_cost_total ?? 0,
      cycle_total_tokens:
        typeof resp?.cycle_total_tokens === "number" &&
        Number.isFinite(resp.cycle_total_tokens)
          ? resp.cycle_total_tokens
          : null,
      weekly_quota_used_percent:
        typeof resp?.weekly_quota_used_percent === "number" &&
        Number.isFinite(resp.weekly_quota_used_percent)
          ? resp.weekly_quota_used_percent
          : null,
      projection_quota_used_percent:
        typeof resp?.projection_quota_used_percent === "number" &&
        Number.isFinite(resp.projection_quota_used_percent)
          ? resp.projection_quota_used_percent
          : null,
      projection_quota_attributable: resp?.projection_quota_attributable === true,
      cycle_known: resp?.cycle_known === true,
      cycle_start: resp?.cycle_start ?? "",
      daily_usage: Array.isArray(resp?.daily_usage) ? resp.daily_usage : [],
      hourly_usage: Array.isArray(resp?.hourly_usage) ? resp.hourly_usage : [],
      quota_series: Array.isArray(resp?.quota_series) ? resp.quota_series : [],
    };
  },

  async recordAuthFileQuotaSnapshot(payload: AuthFileQuotaSnapshotPayload): Promise<void> {
    await apiClient.post("/usage/auth-file-quota-snapshot", payload);
  },

  async getUsageLogs(
    params: {
      page?: number;
      size?: number;
      days?: number;
      /**
       * Key selectors the caller already holds (a client secret). A current backend
       * resolves them to key ids and compares nothing against the log rows; a
       * backend without the api-key-id-filters capability only understands these.
       */
      api_key?: string;
      model?: string;
      channel?: string;
      status?: string;
      api_keys?: string[];
      /**
       * Key filter by the stable ids the response's key facet offers (and
       * "__system__" for system calls). Only a backend that declares the
       * api-key-id-filters capability reads it; an older one ignores it and would
       * return every key's logs, so send it only after a response declared that.
       */
      api_key_ids?: string[];
      models?: string[];
      channels?: string[];
      statuses?: string[];
      /**
       * Requests loop protection ended (see UsageLogItem.guard_kind). Only a backend
       * that declares the loop-guard capability reads it; an older one ignores it
       * and would return every request, so send it only after a response declared
       * that.
       */
      guard_kinds?: string[];
      /** Agent filter (request-log-clients); "__unknown__" selects requests without a client. */
      client_names?: string[];
      client_names_empty?: boolean;
      api_keys_empty?: boolean;
      /** Explicit empty selection of api_key_ids: match no key at all. */
      api_key_ids_empty?: boolean;
      models_empty?: boolean;
      channels_empty?: boolean;
      statuses_empty?: boolean;
      /** 按门户账号查看：后端按账号名下 Key 的稳定 ID 过滤，不必携带 Key 明文。 */
      end_user_id?: string;
    },
    options?: { signal?: AbortSignal },
  ): Promise<UsageLogsResponse> {
    const qs = new URLSearchParams();
    if (params.end_user_id) qs.set("end_user_id", params.end_user_id);
    if (params.page) qs.set("page", String(params.page));
    if (params.size) qs.set("size", String(params.size));
    if (params.days) qs.set("days", String(params.days));
    // Multi-value params take priority
    appendUniqueParams(qs, "api_key", params.api_keys);
    // The backend reads repeated api_key_id values; its plural form is one comma list.
    appendUniqueParams(qs, "api_key_id", params.api_key_ids);
    appendUniqueParams(qs, "model", params.models);
    appendUniqueParams(qs, "channel", params.channels);
    appendUniqueParams(qs, "status", params.statuses);
    appendUniqueParams(qs, "guard_kind", params.guard_kinds);
    appendUniqueParams(qs, "client_name", params.client_names);
    if (params.api_keys_empty) qs.set("api_keys_empty", "1");
    if (params.api_key_ids_empty) qs.set("api_key_ids_empty", "1");
    if (params.models_empty) qs.set("models_empty", "1");
    if (params.channels_empty) qs.set("channels_empty", "1");
    if (params.statuses_empty) qs.set("statuses_empty", "1");
    if (params.client_names_empty) qs.set("client_names_empty", "1");
    // Backward compatibility: fallback to single-value params if no multi-value
    if (!params.api_keys?.length && params.api_key) qs.set("api_key", params.api_key);
    if (!params.models?.length && params.model) qs.set("model", params.model);
    if (!params.channels?.length && params.channel) qs.set("channel", params.channel);
    if (!params.statuses?.length && params.status) qs.set("status", params.status);
    const query = qs.toString();
    const path = `/usage/logs${query ? `?${query}` : ""}`;
    const resp = await (options?.signal
      ? apiClient.get<UsageLogsPayload | null>(path, { signal: options.signal })
      : apiClient.get<UsageLogsPayload | null>(path));
    const filters = resp?.filters;
    const capabilities = readUsageLogsCapabilities(resp?.capabilities);
    // A backend that declares the id filters has no secret-keyed facet; ignore one
    // even if it were sent, so nothing downstream can fall back to showing it.
    const secretFacet = !capabilities.apiKeyIdFilters;
    return {
      items: Array.isArray(resp?.items) ? resp.items : [],
      total: resp?.total ?? 0,
      page: resp?.page ?? 1,
      size: resp?.size ?? params.size ?? 50,
      capabilities,
      filters: {
        api_key_ids: Array.isArray(filters?.api_key_ids) ? filters.api_key_ids : [],
        api_key_id_names: isStringRecord(filters?.api_key_id_names) ? filters.api_key_id_names : {},
        api_key_id_counts: isNumberRecord(filters?.api_key_id_counts)
          ? filters.api_key_id_counts
          : {},
        api_keys: secretFacet && Array.isArray(filters?.api_keys) ? filters.api_keys : [],
        api_key_names:
          secretFacet && isStringRecord(filters?.api_key_names) ? filters.api_key_names : {},
        api_key_counts:
          secretFacet && isNumberRecord(filters?.api_key_counts) ? filters.api_key_counts : {},
        models: Array.isArray(filters?.models) ? filters.models : [],
        channels: Array.isArray(filters?.channels) ? filters.channels : [],
        channel_options: normalizeChannelOptions(filters?.channel_options, filters?.channels),
        statuses: Array.isArray(filters?.statuses) ? filters.statuses : ["success", "failed"],
        guard_kinds: Array.isArray(filters?.guard_kinds)
          ? filters.guard_kinds.filter((kind): kind is string => typeof kind === "string")
          : [],
        client_names: Array.isArray(filters?.client_names)
          ? filters.client_names.filter((name): name is string => typeof name === "string")
          : [],
        client_name_counts: isNumberRecord(filters?.client_name_counts)
          ? filters.client_name_counts
          : {},
        totals: readUsageLogsFacetTotals(filters?.totals),
      },
      stats: {
        total: resp?.stats?.total ?? 0,
        success_rate: resp?.stats?.success_rate ?? 0,
        total_tokens: resp?.stats?.total_tokens ?? 0,
        total_cost: resp?.stats?.total_cost ?? 0,
        ...pickCacheRateFields(resp?.stats),
      },
    };
  },

  clearUsageLogs(payload: ClearUsageLogsPayload): Promise<ClearUsageLogsResponse> {
    return apiClient.delete<ClearUsageLogsResponse>("/usage/logs", payload);
  },

  exportUsage(): Promise<UsageExportPayload> {
    return apiClient.get<UsageExportPayload>("/usage/export");
  },

  importUsage(payload: unknown): Promise<UsageImportResponse> {
    return apiClient.post<UsageImportResponse>("/usage/import", payload);
  },

  getDashboardSummary(days = 7): Promise<DashboardSummary> {
    return apiClient.get<DashboardSummary>(`/dashboard-summary?days=${days}`);
  },

  async getLogContent(id: number): Promise<LogContentResponse> {
    return apiClient.get<LogContentResponse>(`/usage/logs/${id}/content`);
  },

  async getLogContentPart(
    id: number,
    part: LogContentPart,
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<LogContentPartResponse> {
    const resp = await apiClient.get<unknown>(`/usage/logs/${id}/content`, {
      params: { part, format: "json" },
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });

    if (resp && typeof resp === "object") {
      const record = resp as Record<string, unknown>;
      if (record.part === "input" || record.part === "output" || record.part === "details") {
        return {
          id: Number(record.id ?? id),
          model: String(record.model ?? ""),
          part: record.part as LogContentPart,
          content: String(record.content ?? ""),
        };
      }
      if ("input_content" in record || "output_content" in record) {
        return {
          id: Number(record.id ?? id),
          model: String(record.model ?? ""),
          part,
          content: String(
            part === "input"
              ? (record.input_content ?? "")
              : part === "output"
                ? (record.output_content ?? "")
                : (record.detail_content ?? record.details_content ?? ""),
          ),
        };
      }
    }

    return { id, model: "", part, content: "" };
  },

  getLogEgress(
    id: number,
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<UsageLogEgressResponse> {
    return apiClient.get<UsageLogEgressResponse>(`/usage/logs/${id}/egress`, {
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });
  },
};

export interface DashboardSummary {
  kpi: {
    total_requests: number;
    success_requests: number;
    failed_requests: number;
    success_rate: number;
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    cached_tokens: number;
    total_tokens: number;
    total_cost: number;
  } & CacheRateFields;
  trends?: {
    request_volume?: DashboardTrendPoint[];
    success_rate?: DashboardTrendPoint[];
    total_tokens?: DashboardTrendPoint[];
    total_cost?: DashboardTrendPoint[];
    failed_requests?: DashboardTrendPoint[];
    throughput_series?: DashboardThroughputPoint[];
    tenants?: DashboardTenantThroughputItem[];
  };
  meta?: {
    generated_at?: string;
    /** "tenant" for normal users; "all_tenants" for platform super-admins. */
    throughput_scope?: "tenant" | "all_tenants" | string;
  };
  counts: {
    api_keys: number;
    providers_total: number;
    gemini_keys: number;
    claude_keys: number;
    codex_keys: number;
    vertex_keys: number;
    openai_providers: number;
    auth_files: number;
  };
  days: number;
}

export interface DashboardTrendPoint {
  label: string;
  value: number;
}

export interface DashboardThroughputPoint {
  label: string;
  rpm: number;
  tpm: number;
}

export interface DashboardTenantThroughputItem {
  tenant_id: string;
  tenant_name?: string;
  throughput_series: DashboardThroughputPoint[];
  current_rpm: number;
  current_tpm: number;
}

export interface UsageChannelFilterOption {
  value: string;
  label: string;
  provider?: string;
  auth_type?: "oauth" | "api" | string;
  auth_index?: string;
}

export interface UsageLogItem {
  id: number;
  timestamp: string;
  /**
   * What the log row says about its key. A current backend never returns the
   * secret here: it is a mask ("sk-abc***wxyz") or a route / internal origin
   * ("POST /v1/models", "warmup"). Only a backend that predates that stored it.
   */
  api_key: string;
  api_key_id?: string;
  api_key_masked?: string;
  api_key_name: string;
  api_key_own_name?: string;
  end_user_display_name?: string;
  model: string;
  thinking_level?: string | null;
  upstream_model?: string;
  /** Model the upstream declared in its own response; absent when it declared none. */
  upstream_response_model?: string;
  /** Server-side verdict on upstream_response_model vs. the model we sent. */
  upstream_model_mismatch?: boolean;
  vision_fallback_model?: string;
  source: string;
  channel_name: string;
  provider?: string;
  auth_type?: "oauth" | "api" | string;
  auth_index: string;
  failed: boolean;
  streaming?: boolean;
  latency_ms: number;
  first_token_ms: number;
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cached_tokens: number;
  /**
   * Cache reads and writes, and the prompt size, from backends that store them
   * apart; null when the request's cache use is unknown. Absent on older
   * backends. See readRequestCacheUse.
   */
  cache_read_tokens?: number | null;
  cache_write_tokens?: number | null;
  prompt_tokens?: number | null;
  total_tokens: number;
  /** The real cost by the model's price, whatever the key was charged. */
  cost: number;
  /** The rate the key and its account were charged at; absent when that was 1. */
  billing_rate?: number;
  has_content: boolean;
  /**
   * Which loop protection check ended the request, "reply_loop" (the reply was cut)
   * or "tool_loop" (the gateway answered, nothing went upstream). Such a request is
   * also failed. Absent on backends without loop protection and on every other row;
   * a value this panel does not know is shown like the known ones.
   */
  guard_kind?: string;
  /**
   * The caller (request-log-clients): a normalized client id ("claude-code", or the first
   * product token of an unknown User-Agent), its version and the raw User-Agent (≤256 chars).
   * "" on old rows and requests without a User-Agent; absent on backends without the fields.
   */
  client_name?: string;
  client_version?: string;
  user_agent?: string;
}

export { readUsageLogsCapabilities } from "./usageLogsCapabilities";
export type { UsageLogsCapabilities } from "./usageLogsCapabilities";

export interface UsageLogsResponse {
  items: UsageLogItem[];
  total: number;
  page: number;
  size: number;
  capabilities: UsageLogsCapabilities;
  filters: {
    /** Key facet: stable key ids, "__system__" standing for system calls. */
    api_key_ids: string[];
    api_key_id_names: Record<string, string>;
    api_key_id_counts: Record<string, number>;
    /**
     * Key facet of a backend WITHOUT the api-key-id-filters capability, keyed by
     * client secret. Empty whenever the capability is declared. Only the
     * compatibility path of the request log filters reads these, and they are never
     * displayed as they are.
     */
    api_keys: string[];
    api_key_names: Record<string, string>;
    api_key_counts: Record<string, number>;
    models: string[];
    channels: string[];
    channel_options: UsageChannelFilterOption[];
    statuses: string[];
    /** The loop protection kinds present in the selection; empty without the loop-guard capability. */
    guard_kinds: string[];
    /** Agent facet; "__unknown__" stands for requests without a client name. */
    client_names: string[];
    client_name_counts: Record<string, number>;
    /** Requests and cost of every value of the long facets; absent on an older backend. */
    totals?: UsageLogsFacetTotals;
  };
  stats: {
    total: number;
    success_rate: number;
    total_tokens: number;
    total_cost: number;
  } & CacheRateFields;
}

type UsageLogsFilterPayload = {
  api_key_ids?: unknown;
  api_key_id_names?: unknown;
  api_key_id_counts?: unknown;
  api_keys?: unknown;
  api_key_names?: unknown;
  api_key_counts?: unknown;
  models?: unknown;
  channels?: unknown;
  channel_options?: unknown;
  statuses?: unknown;
  guard_kinds?: unknown;
  client_names?: unknown;
  client_name_counts?: unknown;
  totals?: unknown;
};

type UsageLogsPayload = {
  items?: UsageLogItem[] | null;
  total?: number | null;
  page?: number | null;
  size?: number | null;
  filters?: UsageLogsFilterPayload | null;
  stats?: Partial<UsageLogsResponse["stats"]> | null;
  capabilities?: unknown;
};

export interface LogContentResponse {
  id: number;
  input_content: string;
  output_content: string;
  model: string;
}

export interface LogContentPartResponse {
  id: number;
  model: string;
  part: LogContentPart;
  content: string;
}

export interface UsageLogEgressResponse {
  id: number;
  model?: string;
  route_kind?: string;
  proxy_source?: string;
  proxy_id?: string;
  proxy_name?: string;
  proxy_url_host?: string;
  effective_ip?: string;
  server_ip?: string;
  matches_server_ip?: boolean | null;
  using_proxy?: boolean;
  error?: string;
}

export type LogContentPart = "input" | "output" | "details";
