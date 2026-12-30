import type {
  PeriodSpendingItem,
  QuotaMatrix,
  QuotaMetric,
  QuotaUsageView,
  QuotaWindow,
} from "@code-proxy/api-client";

/**
 * 管理员让看哪几样自己的数字。不让看的后端根本不发，那几处缺失或是 0；页面靠它区分「没给看」和
 * 「就是 0」。旧后端没有这个字段，什么都给看，但也没有概览卡要的数据。
 */
export interface PortalDisplay {
  "today-usage": boolean;
  "requests-left": boolean;
  balance: boolean;
  "request-costs": boolean;
}

/** 每次请求、每天、每个模型花了多少钱，给不给看。 */
export const showsCosts = (answer: { display?: PortalDisplay } | null | undefined): boolean =>
  answer?.display?.["request-costs"] !== false;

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
  display?: PortalDisplay;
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
  display?: PortalDisplay;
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

/** 一道额度还剩多少：Key 和它的账号都有上限时，是两者里剩得少的那个。 */
export interface PublicQuotaLeft {
  metric: QuotaMetric;
  window: QuotaWindow;
  left: number;
  /** 查的是一把 Key，卡住它的是整个账号的额度。 */
  shared?: boolean;
  /** 只有 5 小时窗口有准确时刻，其余按日历恢复。 */
  "resets-at"?: string;
}

export interface PublicUsageSummaryResponse {
  found: boolean;
  range: string;
  /** 今天的合计；管理员不让看时整个没有。 */
  stats?: {
    total_calls: number;
    /** 旧后端没有。 */
    total_tokens?: number;
    quota_cost: number;
  };
  limits?: PublicUsageLimits | null;
  "quota-scopes"?: PublicQuotaScope[];
  "quota-left"?: PublicQuotaLeft[];
  display?: PortalDisplay;
  /** 拿 Key 来查的人有哪几页（登录的用户看 /auth/me 的）；旧后端没有。 */
  features?: Record<string, boolean>;
  /** 管理员定的外观（shell/portalLook.ts）；旧后端没有。 */
  appearance?: unknown;
}

export interface TableColumn<T> {
  key: string;
  label: string;
  width?: string;
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T, index: number) => React.ReactNode;
}
