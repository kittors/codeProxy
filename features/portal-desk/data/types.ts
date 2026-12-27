import type { PeriodSpendingItem, QuotaMatrix, QuotaUsageView } from "@code-proxy/api-client";

export interface PublicChannelFilterOption {
  value: string;
  label: string;
  provider?: string;
  auth_type?: "oauth" | "api" | string;
  auth_index?: string;
}

export interface PublicLogItem {
  id: number;
  timestamp: string;
  api_key?: string;
  api_key_id?: string;
  api_key_masked?: string;
  api_key_name?: string;
  api_key_own_name?: string;
  end_user_display_name?: string;
  channel_name?: string;
  provider?: string;
  auth_type?: "oauth" | "api" | string;
  model: string;
  upstream_model?: string;
  /** Model the upstream declared in its own response; absent when it declared none. */
  upstream_response_model?: string;
  /** Server-side verdict on upstream_response_model vs. the model we sent. */
  upstream_model_mismatch?: boolean;
  vision_fallback_model?: string;
  failed: boolean;
  /** The loop protection check that ended the request; absent for every other request and on older backends. */
  guard_kind?: string;
  streaming?: boolean;
  latency_ms: number;
  first_token_ms?: number;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  /** Absent on older backends, null when the request's cache use is unknown. */
  cache_read_tokens?: number | null;
  cache_write_tokens?: number | null;
  /** 整个提示的大小（含缓存读取）；旧后端没有。 */
  prompt_tokens?: number | null;
  total_tokens: number;
  cost: number;
  has_content: boolean;
  /** 调用方（后端支持时每行都有，旧行与没带 User-Agent 的请求是空串）；旧后端没有这三个键。 */
  client_name?: string;
  client_version?: string;
  user_agent?: string;
}

export interface PublicLogsResponse {
  items: PublicLogItem[];
  total: number;
  page: number;
  size: number;
  api_key_name?: string;
  stats: {
    total: number;
    success_rate: number;
    total_tokens: number;
    total_sessions?: number;
    total_cost: number;
  };
  filters: {
    api_key_ids?: string[];
    api_key_id_names?: Record<string, string>;
    api_key_id_counts?: Record<string, number>;
    models: string[];
    channels: string[];
    channel_options?: PublicChannelFilterOption[];
    statuses: string[];
    /** Agent 筛选项；"__unknown__" 代表没有客户端名的请求。旧后端没有。 */
    client_names?: string[];
    client_name_counts?: Record<string, number>;
  };
}

export interface ChartDataResponse {
  daily_series: Array<{
    date: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
  }>;
  heatmap_series?: Array<{
    date: string;
    requests: number;
    sessions: number;
    tokens: number;
    cost: number;
  }>;
  model_distribution: Array<{
    model: string;
    requests: number;
    tokens: number;
    /** 旧后端没有。 */
    cost?: number;
  }>;
  api_key_distribution?: Array<{
    api_key_id: string;
    name: string;
    requests: number;
    tokens: number;
    /** 旧后端没有。 */
    cost?: number;
  }>;
  api_key_name?: string;
  stats: {
    total: number;
    success_rate: number;
    total_tokens: number;
    total_sessions?: number;
    total_cost: number;
  };
}

/** Only present fields mean that limit is configured on the key. */
export interface PublicUsageLimits {
  "daily-limit"?: number;
  "daily-used"?: number;
  "total-quota"?: number;
  "total-used"?: number;
  "spending-limit"?: number;
  "spending-used"?: number;
  "daily-spending-limit"?: number;
  "daily-spending-used"?: number;
}

export interface PublicQuotaScope {
  scope: "account" | "key";
  "period-spending": PeriodSpendingItem[];
  "daily-spending-used": number;
  "lifetime-spending-used": number;
  /** 整张额度表和对应的用量。旧后端没有，那时只能从 period-spending 和 limits 里凑。 */
  "quota-limits"?: QuotaMatrix;
  "quota-usage"?: Pick<QuotaUsageView, "total" | "five-hour-window-start" | "five-hour-resets-at">;
}

export interface PublicUsageSummaryResponse {
  found: boolean;
  range: string;
  stats: {
    total_calls: number;
    quota_cost: number;
  };
  limits?: PublicUsageLimits | null;
  "quota-scopes"?: PublicQuotaScope[];
}

export interface TableColumn<T> {
  key: string;
  label: string;
  width?: string;
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T, index: number) => React.ReactNode;
}
