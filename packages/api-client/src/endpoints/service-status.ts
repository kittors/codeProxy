import { apiClient } from "../client/client";

/** 租户对门户用户公开什么（GET/PUT /service-status）。默认什么都不公开。 */
export interface ServiceStatusSettings {
  /** 公开每家上游的状态。 */
  enabled: boolean;
  /** 再公开各家账号池还剩多少；只有 enabled 时才生效。 */
  show_pools: boolean;
  /** 显示在用量页顶部的公告；空字符串就是没有。单独生效，不要求公开状态。 */
  notice: string;
  /** 发布时间，也是「看过没有」的依据：小改时不变。 */
  notice_at?: string;
  notice_max_length: number;
  /** 后端认得 notice_base 和 notice_quiet。 */
  notice_edits?: boolean;
}

export interface ServiceStatusChange extends Partial<Pick<ServiceStatusSettings, "enabled" | "show_pools" | "notice">> {
  /** 改之前看到的公告。中途被别人换掉时后端回 409 notice_changed，不会悄悄盖掉。 */
  notice_base?: string;
  /** 只是小改：保留发布时间，收起过的人不再看一遍。 */
  notice_quiet?: boolean;
}

export const serviceStatusSettingsApi = {
  get: () => apiClient.get<ServiceStatusSettings>("/service-status"),
  update: (change: ServiceStatusChange) => apiClient.put<ServiceStatusSettings>("/service-status", change),
};
