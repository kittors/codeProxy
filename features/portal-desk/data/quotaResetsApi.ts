import {
  ApiError,
  MANAGEMENT_API_PREFIX,
  portalClient,
  publicApiClient,
  type QuotaResetNews,
} from "@code-proxy/api-client";

/** 账号池里看到的一次提前回满。只有占比，没有账号数。 */
export interface PoolReset {
  started_at: string;
  ended_at: string;
  /** 回满的账号占比，0–1。 */
  share: number;
}

/** 后端 POST /v0/management/public/quota-resets 的响应。 */
export interface QuotaResets {
  enabled: boolean;
  /** 租户自己的 Codex 账号；没有这类账号时不带。 */
  pool?: { resets: PoolReset[]; next_due_at?: string; last_due_at?: string };
  /** 从公开页面读到的消息；还没读到过时不带。 */
  news?: QuotaResetNews;
}

const PATH = "/quota-resets";

/** 旧后端没有这个接口（404）返回 null；不给当前用户看时是 enabled: false。其他失败抛出。 */
export async function fetchQuotaResets(params: {
  apiKey: string;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<QuotaResets | null> {
  try {
    const resets = params.portalAccount
      ? await portalClient.post<QuotaResets>(
          `${MANAGEMENT_API_PREFIX}/public${PATH}`,
          {},
          { signal: params.signal },
        )
      : await publicApiClient.post<QuotaResets>(
          PATH,
          { api_key: params.apiKey },
          { signal: params.signal },
        );
    return resets && typeof resets === "object" ? resets : null;
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403, 404, 405].includes(error.status)) return null;
    throw error;
  }
}
