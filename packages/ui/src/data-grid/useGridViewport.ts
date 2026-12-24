import { useEffect, useState } from "react";

export function readRootScale(): number {
  if (typeof window === "undefined") return 1;
  const style = window.getComputedStyle(document.documentElement);
  const fs = Number.parseFloat(style.fontSize);
  const rootScale = Number.isFinite(fs) && fs > 0 ? Math.max(1, fs / 16) : 1;
  const ts = Number.parseFloat(style.getPropertyValue("--sn-pref-text-scale"));
  const textScale = Number.isFinite(ts) && ts > 0 ? Math.max(1, ts) : 1;
  return rootScale * textScale;
}

export function useNarrowViewport(query = "(max-width: 639px)"): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia(query);
    const sync = () => setMatches(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, [query]);

  return matches;
}
