import { useCallback, useEffect, useRef, useState } from "react";
import { fetchServiceStatus, type ServiceStatus } from "./serviceStatusApi";

/** 后端把结果缓存 30 秒，读得更勤也只会拿到同一份。 */
const REFRESH_MS = 60_000;

/**
 * 当前查询对象能看到的服务状态。标签页在前台时每分钟更新一次，切回来时立刻更新；一次失败保留上一份，
 * 不会因为网络抖动让整块消失。subject 为空（没登录、没查询）时什么都不请求。
 * 第二个返回值是「现在就读一次」，给下拉刷新用。
 */
export function useServiceStatus(
  subject: { apiKey: string; portal: boolean; accountId?: string } | null,
): [status: ServiceStatus | null, readNow: () => void] {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const portal = subject?.portal ?? false;
  const apiKey = portal ? "" : (subject?.apiKey ?? "");
  // 门户的请求只带会话，看不出换了账号；不同账号可能属于不同租户，看到的服务也不同。
  const accountId = subject?.accountId ?? "";
  const active = portal || apiKey !== "";
  const readRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    setStatus(null);
    if (!active) return undefined;
    const controller = new AbortController();
    let timer = 0;
    let supported = true;
    const read = () => {
      window.clearTimeout(timer);
      if (!supported || document.visibilityState === "hidden") return;
      fetchServiceStatus({ apiKey, portalAccount: portal, signal: controller.signal })
        .then((next) => {
          if (controller.signal.aborted) return;
          // null 是「这个后端没有」，不必再问。
          supported = next !== null;
          setStatus(next);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted && supported) timer = window.setTimeout(read, REFRESH_MS);
        });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") read();
    };
    readRef.current = read;
    read();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      readRef.current = () => undefined;
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [accountId, active, apiKey, portal]);

  return [status, useCallback(() => readRef.current(), [])];
}
