import { ApiError, MANAGEMENT_API_PREFIX, portalClient, publicApiClient } from "@code-proxy/api-client";

/** 后端 internal/servicestatus 的响应：只有比例和档位，没有账号、渠道、模型名，也没有请求总数。 */
export type ServiceState = "idle" | "operational" | "degraded" | "down";

export interface ServiceHour {
  start: string;
  state: ServiceState;
  success_rate?: number;
  /** 这一小时的请求量相对该厂商最忙的一小时，0–1。 */
  activity: number;
}

export interface ServicePool {
  window_key: string;
  window_seconds: number;
  remaining_percent: number;
  earliest_reset_at?: string;
  projected_exhaustion_at?: string;
  observed_at?: string;
}

export interface ServiceVendor {
  id: string;
  state: ServiceState;
  window_minutes: number;
  success_rate?: number;
  first_token_ms?: number;
  since?: string;
  hours: ServiceHour[];
  available_percent?: number;
  pools?: ServicePool[];
}

export interface ServiceStatus {
  enabled: boolean;
  pools: boolean;
  notice?: string;
  notice_at?: string;
  generated_at?: string;
  state?: ServiceState;
  load_percent?: number;
  vendors?: ServiceVendor[];
}

const PATH = "/service-status";

/**
 * 读服务状态。旧后端没有这个接口（404），租户也可能没有公开：两种都返回 null 或 enabled: false，
 * 页面不显示这一块，不当成错误。其他失败抛出，由调用方保留上一次的结果。
 */
export async function fetchServiceStatus(params: {
  apiKey: string;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<ServiceStatus | null> {
  try {
    const status = params.portalAccount
      ? await portalClient.post<ServiceStatus>(`${MANAGEMENT_API_PREFIX}/public${PATH}`, {}, { signal: params.signal })
      : await publicApiClient.post<ServiceStatus>(PATH, { api_key: params.apiKey }, { signal: params.signal });
    return status && typeof status === "object" ? status : null;
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403, 404, 405].includes(error.status)) return null;
    throw error;
  }
}
