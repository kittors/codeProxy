import type { PublicAnnouncement } from "../data/announcementsApi";
import type { ServiceStatus } from "../data/serviceStatusApi";

/** 页面顶上的一封信。 */
export interface Notice {
  /** 「看过没有」按它记。 */
  id: string;
  title?: string;
  text: string;
  at?: string;
  important?: boolean;
}

/**
 * 现在要给这个人看的公告。announcements 为 undefined 是还没读到，先什么都不放；null 是旧后端没有
 * 公告接口，用服务状态里带的那一条：它靠发布时间区分，更旧的连时间都没有，退回按内容区分。
 */
export function noticesOf(
  announcements: PublicAnnouncement[] | null | undefined,
  status: ServiceStatus | null,
): Notice[] {
  if (announcements === undefined) return [];
  if (announcements !== null) {
    return announcements.map((item) => ({
      id: `${item.id}@${item.revision}`,
      title: item.title?.trim() || undefined,
      text: item.body.trim(),
      at: item.published_at,
      important: item.level === "important",
    }));
  }
  const text = status?.notice?.trim();
  if (!text) return [];
  return [{ id: status?.notice_at ?? `text:${text}`, text, at: status?.notice_at }];
}
