import {
  ApiError,
  MANAGEMENT_API_PREFIX,
  portalClient,
  publicApiClient,
} from "@code-proxy/api-client";

/** 将来的一天会回来多少。 */
export interface PeriodDue {
  day: string;
  /** 这天最早的一次在什么时候。 */
  at: string;
  /** 到期的那部分占整个账号池多少，0–1。 */
  share: number;
  /** 到期后能多出百分之几的额度（已经用掉的那部分）。 */
  returns: number;
}

/** 一家上游的账号池。只有占比，没有账号数和金额。下面几个数组都和 days 一一对应。 */
export interface VendorPeriods {
  vendor: string;
  window_seconds: number;
  /** 正在走的这一轮平均用掉了百分之几。 */
  used_percent?: number;
  /** 每天用掉整个账号池额度的百分之几；null 是那天没有记录。 */
  taken: (number | null)[];
  /** 每天有多大一部分重新开始计算，0–1；early 是其中提前到的。 */
  reset: number[];
  early: number[];
  due: PeriodDue[];
  /** 查询的这个人自己用了多少。费用没给看时 cost 是空数组。 */
  mine?: { requests: number[]; tokens: number[]; cost: number[] };
}

/** 后端 POST /v0/management/public/reset-periods 的响应。 */
export interface ResetPeriods {
  enabled: boolean;
  /** 到今天为止的每一天，YYYY-MM-DD，按服务器的日子。 */
  days?: string[];
  /** 从明天起的 7 天。 */
  ahead?: string[];
  /** 从哪天开始有记录。 */
  tracked_since?: string;
  vendors?: VendorPeriods[];
}

const PATH = "/reset-periods";
/** 手机上只画近两周，桌面画一个月；一次取齐，转屏不用再问。 */
const DAYS = 30;

/** 旧后端没有这个接口（404）返回 null；不给当前用户看时是 enabled: false。其他失败抛出。 */
export async function fetchResetPeriods(params: {
  apiKey: string;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<ResetPeriods | null> {
  try {
    const periods = params.portalAccount
      ? await portalClient.post<ResetPeriods>(
          `${MANAGEMENT_API_PREFIX}/public${PATH}`,
          { days: DAYS },
          { signal: params.signal },
        )
      : await publicApiClient.post<ResetPeriods>(
          PATH,
          { api_key: params.apiKey, days: DAYS },
          { signal: params.signal },
        );
    return periods && typeof periods === "object" ? periods : null;
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403, 404, 405].includes(error.status)) return null;
    throw error;
  }
}
