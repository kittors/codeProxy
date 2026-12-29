import { useCallback, useMemo, useSyncExternalStore } from "react";

/*
 * 哪些公告已经收起。只记在这个浏览器里，门户和 Key 查询页共用一份：同一个人在哪边点过「知道了」，
 * 另一边、另一个标签页、换个账号登录，都不再当新公告弹出来。
 */
const KEY = "code-proxy-portal-notice-read";
/** 一家可以同时挂着好几条，在几个租户的账号之间来回切换时每家的都要记得住。 */
const KEEP = 80;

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

/** 收起过的公告，和「把这一条收起来」。 */
export function useNoticesRead(): [read: ReadonlySet<string>, putAway: (id: string) => void] {
  const raw = useSyncExternalStore(subscribe, readRaw);
  const read = useMemo(() => new Set(readIds(raw)), [raw]);
  const putAway = useCallback((id: string) => {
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
  }, []);
  return [read, putAway];
}
