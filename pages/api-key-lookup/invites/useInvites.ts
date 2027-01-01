import { useCallback, useEffect, useRef, useState } from "react";
import {
  extractApiErrorCode,
  isApiClientError,
  portalInvitesApi,
  type PortalInvites,
} from "@code-proxy/api-client";
import { useQuietRefresh } from "@features/portal-desk";

export const PAGE_SIZE = 10;

/** closed：管理员把邀请关了；failed：没读到，可以再试。 */
type Failure = "closed" | "failed";

const failureOf = (error: unknown): Failure =>
  isApiClientError(error) && extractApiErrorCode(error.payload) === "invites_closed"
    ? "closed"
    : "failed";

/**
 * 邀请页的数据。第一次打开才读；之后离开再回来先画上次的，后台补读一遍，不再出骨架。
 * 翻页时旧的一页留着，新的到了才换上。
 */
export function useInvites(active: boolean) {
  const [data, setData] = useState<PortalInvites | null>(null);
  const [page, setPage] = useState(1);
  /** 正在翻到第几页。 */
  const [turning, setTurning] = useState<number | null>(null);
  const [turnFailed, setTurnFailed] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const turn = useRef(0);
  const at = useRef(1);

  /** 读成了返回 true；被更新的一次读取顶掉的不算失败。 */
  const read = useCallback(async (next: number, quiet: boolean): Promise<boolean> => {
    const mine = (turn.current += 1);
    try {
      const result = await portalInvitesApi.get(next, PAGE_SIZE);
      if (mine !== turn.current) return true;
      at.current = next;
      setData(result);
      setPage(next);
      setTurning(null);
      setTurnFailed(false);
      setFailure(null);
      return true;
    } catch (error) {
      if (mine !== turn.current) return true;
      const reason = failureOf(error);
      setTurning(null);
      // 关掉了就如实说；别的失败不动眼前的内容。
      if (reason === "closed") setFailure("closed");
      else if (!quiet) setFailure((known) => known ?? "failed");
      return false;
    }
  }, []);

  const refresh = useCallback(() => read(at.current, true), [read]);
  const retry = useCallback(() => {
    setFailure(null);
    void read(at.current, false);
  }, [read]);
  const go = useCallback(
    (next: number) => {
      setTurning(next);
      setTurnFailed(false);
      void read(next, true).then((ok) => {
        if (!ok) setTurnFailed(true);
      });
    },
    [read],
  );

  const loaded = useRef(false);
  useEffect(() => {
    if (!active) return;
    void read(at.current, loaded.current);
    loaded.current = true;
  }, [active, read]);
  // 翻到后面几页时停着，别把正在看的名单换掉。
  useQuietRefresh(
    active && data && page === 1 && turning === null ? refresh : null,
    `${active}|${page}`,
  );

  return {
    data,
    page,
    turning,
    turnFailed,
    failure: data && failure === "failed" ? null : failure,
    refresh,
    retry,
    go,
  };
}
