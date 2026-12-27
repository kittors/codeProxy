import { useCallback, useEffect, useRef, useState } from "react";

export interface PublicSubject {
  apiKey: string;
  portal: boolean;
  accountId?: string;
}

export type ReadPublic<T> = (params: {
  apiKey: string;
  portalAccount: boolean;
  signal: AbortSignal;
}) => Promise<T | null>;

/**
 * 当前查询对象能看到的一份公开数据。标签页在前台时按间隔更新，切回来时立刻更新；一次失败保留上一份，
 * 不会因为网络抖动让整块消失。subject 为空（没登录、没查询、没有权限）时什么都不请求。
 *
 * value：undefined 是还没读到，null 是没有（后端没这个接口，或不给看）。readNow 给下拉刷新用。
 * read 要用模块级的函数，不要每次渲染新建。
 */
export function usePublicReading<T>(
  subject: PublicSubject | null,
  read: ReadPublic<T>,
  refreshMs: number,
): [value: T | null | undefined, readNow: () => void] {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  const portal = subject?.portal ?? false;
  const apiKey = portal ? "" : (subject?.apiKey ?? "");
  // 门户的请求只带会话，看不出换了账号；不同账号可能属于不同租户，看到的也不同。
  const accountId = subject?.accountId ?? "";
  const active = portal || apiKey !== "";
  const readRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    setValue(active ? undefined : null);
    if (!active) return undefined;
    const controller = new AbortController();
    let timer = 0;
    let supported = true;
    const readNow = () => {
      window.clearTimeout(timer);
      if (!supported || document.visibilityState === "hidden") return;
      read({ apiKey, portalAccount: portal, signal: controller.signal })
        .then((next) => {
          if (controller.signal.aborted) return;
          // null 是「这个后端没有」，不必再问。
          supported = next !== null;
          setValue(next);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted && supported)
            timer = window.setTimeout(readNow, refreshMs);
        });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") readNow();
    };
    readRef.current = readNow;
    readNow();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      readRef.current = () => undefined;
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [accountId, active, apiKey, portal, read, refreshMs]);

  return [value, useCallback(() => readRef.current(), [])];
}
