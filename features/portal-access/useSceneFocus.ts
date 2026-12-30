import { useCallback, useEffect, useRef, useState } from "react";
import type { KnownPortalFeature } from "./model";
import { scenePageOf, type ScenePage } from "./PortalScene";

/** 指针停够这么久才算在看，划过去不让画面来回翻页。 */
const SETTLE_MS = 90;

/** 清单看到哪一项，画面就翻到它所在的那一页并描一圈；离开后停在原页，不跳回去。 */
export function useSceneFocus() {
  const [lit, setLit] = useState<KnownPortalFeature | null>(null);
  const [page, setPage] = useState<ScenePage>("usage");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = useCallback((id: KnownPortalFeature) => {
    window.clearTimeout(timer.current);
    setLit(id);
    setPage((current) => scenePageOf(id) ?? current);
  }, []);
  const look = useCallback(
    (id: KnownPortalFeature | null) => {
      window.clearTimeout(timer.current);
      if (id) timer.current = window.setTimeout(() => show(id), SETTLE_MS);
      else setLit(null);
    },
    [show],
  );
  /** 直接翻到某一页，不描哪一项。 */
  const turnTo = useCallback((next: ScenePage) => {
    window.clearTimeout(timer.current);
    setLit(null);
    setPage(next);
  }, []);
  return { lit, page, look, show, turnTo };
}
