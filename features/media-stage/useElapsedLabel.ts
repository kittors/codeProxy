import { useEffect, useRef, useState } from "react";

/**
 * 「00:12」：从开始跑到现在多久。停下来以后停在最后的数上，重新开始就从零算起；
 * 一次都没跑过是 null。
 */
export function useElapsedLabel(running: boolean): string | null {
  const [elapsed, setElapsed] = useState<number | null>(null);
  const since = useRef(0);
  useEffect(() => {
    if (!running) return undefined;
    since.current = Date.now();
    const tick = () => setElapsed(Date.now() - since.current);
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(id);
      tick();
    };
  }, [running]);
  if (elapsed === null) return null;
  const seconds = Math.floor(elapsed / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
