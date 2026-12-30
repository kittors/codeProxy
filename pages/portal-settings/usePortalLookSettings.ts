import { useCallback, useEffect, useRef, useState } from "react";
import { portalAppearanceApi, type PortalAppearance } from "@code-proxy/api-client";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * 门户的外观：选了就存，先按选的样子显示，没存上再变回来。
 *
 * 一次只存一个，按选的顺序排队；每次只写改的那一项，别人同时改了另一项不会被盖掉。
 */
export function usePortalLookSettings(supported: boolean, onError: (message: string) => void) {
  const [saved, setSaved] = useState<PortalAppearance | null>(null);
  const [pending, setPending] = useState<Partial<PortalAppearance>>({});
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const turn = useRef(0);

  const load = useCallback(() => {
    if (!supported) return;
    let cancelled = false;
    setError("");
    portalAppearanceApi
      .get()
      .then((next) => {
        if (!cancelled) setSaved(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [supported]);
  useEffect(() => load(), [load]);

  const choose = (change: Partial<PortalAppearance>) => {
    const mine = ++turn.current;
    setPending((prev) => ({ ...prev, ...change }));
    setStatus("saving");
    queue.current = queue.current.then(async () => {
      let ok = false;
      try {
        setSaved(await portalAppearanceApi.update(change));
        ok = true;
      } catch (reason) {
        onError(messageOf(reason));
      }
      // 存的时候又选了别的，等最后那次的结果，中间不闪回去。
      if (turn.current !== mine) return;
      setPending({});
      setStatus(ok ? "saved" : "idle");
    });
  };

  return { look: saved ? { ...saved, ...pending } : null, error, status, choose, reload: load };
}

export type PortalLookSettings = ReturnType<typeof usePortalLookSettings>;
