import { useCallback, useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "@code-proxy/ui";

/** 复制之后「已复制」停多久。 */
const SHOWN_MS = 1800;

/** 复制一段字，并记着刚复制过：按钮据此就地变成「已复制」，过一会儿变回来。连着点从最后一次算。 */
export function useCopied(value: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(() => {
    void copyTextToClipboard(value).then((ok) => {
      if (!ok) return;
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), SHOWN_MS);
    });
  }, [value]);
  return { copied, copy };
}
