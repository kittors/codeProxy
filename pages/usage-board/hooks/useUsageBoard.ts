import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  usageBoardApi,
  type DailyConsumersResponse,
  type UsageBoardResponse,
} from "@code-proxy/api-client";

/** 回到这个标签页时，数据比这旧就悄悄再取一次；后端自己也缓存 30 秒。 */
const STALE_AFTER_MS = 60_000;

export interface UsageBoardData {
  board: UsageBoardResponse;
  /** 没有监控中心的权限，或这一半没取到时为 null：账号那一半照常显示。 */
  consumers: DailyConsumersResponse | null;
  /** 收到数据的时刻：「几天后重置」以它为现在，渲染时不读时钟。 */
  receivedAt: number;
}

export function useUsageBoard(days: number, withConsumers: boolean) {
  const [data, setData] = useState<UsageBoardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const receivedAt = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    Promise.all([
      usageBoardApi.accounts(days, { signal }),
      withConsumers ? usageBoardApi.consumers(days, { signal }).catch(() => null) : null,
    ])
      .then(([board, consumers]) => {
        if (signal.aborted) return;
        receivedAt.current = Date.now();
        setData({ board, consumers, receivedAt: receivedAt.current });
        setError(null);
      })
      .catch((reason: unknown) => {
        if (signal.aborted) return;
        // 面板跟随最新发布，后端不一定：旧后端没有这个接口。
        if (reason instanceof ApiError && reason.status === 404) setUnsupported(true);
        else setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [days, withConsumers, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden && Date.now() - receivedAt.current > STALE_AFTER_MS) reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return { data, error, unsupported, loading, reload };
}
