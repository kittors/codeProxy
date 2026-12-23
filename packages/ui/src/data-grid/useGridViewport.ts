import { useEffect, useState } from "react";

export function readRootScale(): number {
  if (typeof window === "undefined") return 1;
  const fs = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(fs) && fs > 0 ? Math.max(1, fs / 16) : 1;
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
