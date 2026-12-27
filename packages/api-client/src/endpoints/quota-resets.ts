import { apiClient } from "../client/client";

/** 公开页面给的双语文字；俄语界面用英文那份。 */
export interface QuotaResetText {
  zh: string;
  en: string;
}

export interface QuotaResetEvent {
  id: string;
  /** direct 是额度直接回满，card 是发一张可以自己挑时间用的重置卡。 */
  kind: "direct" | "card";
  /** 谁确认的：官方发帖，或那个页面的站长。 */
  confirmed: "official" | "owner";
  /** 确认那天的北京日期，YYYY-MM-DD；不是到账时间。 */
  date: string;
  title: QuotaResetText;
  detail: QuotaResetText;
  url?: string;
}

/** 已经预告、还没确认完成的重置。 */
export interface QuotaResetUpcoming {
  id: string;
  detail: QuotaResetText;
  deadline?: string;
  url?: string;
}

export interface QuotaResetNews {
  updated_at?: string;
  upcoming?: QuotaResetUpcoming;
  events: QuotaResetEvent[];
  checked_at: string;
  /** 太久没读到新内容。 */
  stale: boolean;
  source_url: string;
}

/** 管理端看到的重置情况（GET /quota-resets）：带账号数和读取失败的原因。 */
export interface QuotaResetsOverview {
  provider: string;
  accounts: number;
  waves: { started_at: string; ended_at: string; accounts: number; total: number }[];
  next_due_at?: string;
  last_due_at?: string;
  news?: QuotaResetNews;
  /** 有没有在读公开页面：没有任何人被允许看时不读。 */
  reading: boolean;
  failed_at?: string;
  error?: string;
}

export const quotaResetsApi = {
  get: () => apiClient.get<QuotaResetsOverview>("/quota-resets"),
};
