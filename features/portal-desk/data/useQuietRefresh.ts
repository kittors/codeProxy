import { useEffect, useRef } from "react";

/** 和服务状态同一个节奏；后端的汇总也不会更新得更勤。 */
const EVERY_MS = 60_000;
/** 切回标签页时，数据超过这么久才重读：来回切两下不用每次都问。 */
const STALE_MS = 20_000;

/**
 * 页面开着的时候自己保持新鲜：前台每分钟读一次，切回来时补读一次。不转圈、不变淡、失败了也不出声，
 * 下一次再试。run 为 null 时停着（没登录、正在看展开的明细、翻到了后面几页）。
 * scope 变了（换标签、换账号、换时间范围）说明页面刚自己读过，从头计时。
 */
export function useQuietRefresh(run: (() => Promise<unknown>) | null, scope: string) {
  const latest = useRef(run);
  latest.current = run;
  const active = run !== null;

  useEffect(() => {
    if (!active) return undefined;
    let timer = 0;
    let readAt = Date.now();
    let stopped = false;
    const plan = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, EVERY_MS);
    };
    const read = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      readAt = Date.now();
      void Promise.resolve(latest.current?.())
        .catch(() => undefined)
        .finally(() => {
          if (!stopped) plan();
        });
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - readAt >= STALE_MS) read();
      else plan();
    };
    plan();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, scope]);
}
