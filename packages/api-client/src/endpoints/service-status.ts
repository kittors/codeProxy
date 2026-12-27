import { apiClient } from "../client/client";

/** 租户对门户用户公开什么（GET/PUT /service-status）。默认什么都不公开。 */
export interface ServiceStatusSettings {
  /** 公开每家上游的状态。 */
  enabled: boolean;
  /** 再公开各家账号池还剩多少；只有 enabled 时才生效。 */
  show_pools: boolean;
  /** 显示在用量页顶部的公告；空字符串就是没有。单独生效，不要求公开状态。 */
  notice: string;
  notice_at?: string;
  notice_max_length: number;
}

export const serviceStatusSettingsApi = {
  get: () => apiClient.get<ServiceStatusSettings>("/service-status"),
  update: (change: Partial<Pick<ServiceStatusSettings, "enabled" | "show_pools" | "notice">>) =>
    apiClient.put<ServiceStatusSettings>("/service-status", change),
};
