import { apiClient } from "../client/client";

/** 租户发给使用者的公告（/announcements）。后端用 capabilities.announcements 声明有没有。 */
export type AnnouncementLevel = "normal" | "important";
/** everyone 是门户用户和 Key 都看得到；accounts 只有登录门户的人；keys 只有拿 Key 打开查询页的人。 */
export type AnnouncementAudience = "everyone" | "accounts" | "keys" | "selected";
export type AnnouncementStatus = "scheduled" | "live" | "over";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  level: AnnouncementLevel;
  audience: AnnouncementAudience;
  account_ids: string[];
  key_ids: string[];
  starts_at: string;
  ends_at?: string;
  revised_at: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  version: number;
  /** 后端按自己的时钟判断。 */
  status: AnnouncementStatus;
}

export interface AnnouncementList {
  items: Announcement[];
  title_max: number;
  body_max: number;
  selected_max: number;
}

export interface AnnouncementRecipients {
  accounts: { id: string; username: string; display_name?: string }[];
  /** account_id：这把 Key 归哪个门户用户。 */
  keys: { id: string; name: string; account_id?: string }[];
}

export interface AnnouncementDraft {
  title: string;
  body: string;
  level: AnnouncementLevel;
  audience: AnnouncementAudience;
  account_ids: string[];
  key_ids: string[];
  /** null 就是马上发布。 */
  starts_at: string | null;
  /** null 就是一直挂着，直到撤下。 */
  ends_at: string | null;
}

export interface AnnouncementChange extends AnnouncementDraft {
  /** 打开编辑时的版本；中途被别人改过，后端回 409 announcement_changed。 */
  version: number;
  /** 只是小改：收起过的人不再看一遍。 */
  quiet?: boolean;
}

const itemPath = (id: string) => `/announcements/${encodeURIComponent(id)}`;

export const announcementsApi = {
  list: () => apiClient.get<AnnouncementList>("/announcements"),
  recipients: () => apiClient.get<AnnouncementRecipients>("/announcements/audience"),
  publish: (draft: AnnouncementDraft) => apiClient.post<Announcement>("/announcements", draft),
  change: (id: string, change: AnnouncementChange) =>
    apiClient.put<Announcement>(itemPath(id), change),
  withdraw: (id: string) => apiClient.post<Announcement>(`${itemPath(id)}/withdraw`),
  remove: (id: string) => apiClient.delete<void>(itemPath(id)),
};
