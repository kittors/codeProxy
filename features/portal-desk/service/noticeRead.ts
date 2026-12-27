import { useCallback, useSyncExternalStore } from "react";

/*
 * 哪些公告已经收起。只记在这个浏览器里，门户和 Key 查询页共用一份：同一个人在哪边点过「知道了」，
 * 另一边、另一个标签页、换个账号登录，都不再当新公告弹出来。
 */
const KEY = "code-proxy-portal-notice-read";
/** 在几个租户的账号之间来回切换时，每家的公告都要记得住。 */
const KEEP = 12;

const listeners = new Set<() => void>();
/** 浏览器不让存（隐私模式、存满）时，至少这次打开期间记得。 */
let unsaved: string | null = null;

function readRaw(): string {
  if (unsaved !== null) return unsaved;
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function readIds(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * 公告靠发布时间区分：管理员只改了错别字时后端保留原来的时间，收起过的人不会再看到一遍。
 * 没有时间的（更旧的后端）退回按内容区分。
 */
export const noticeId = (notice: { notice?: string; notice_at?: string }): string =>
  notice.notice_at ?? `text:${notice.notice?.trim() ?? ""}`;

export function useNoticeRead(id: string): [read: boolean, putAway: () => void] {
  const raw = useSyncExternalStore(subscribe, readRaw);
  const putAway = useCallback(() => {
    const next = JSON.stringify(
      [id, ...readIds(readRaw()).filter((item) => item !== id)].slice(0, KEEP),
    );
    try {
      localStorage.setItem(KEY, next);
      unsaved = null;
    } catch {
      unsaved = next;
    }
    for (const notify of listeners) notify();
  }, [id]);
  return [readIds(raw).includes(id), putAway];
}
