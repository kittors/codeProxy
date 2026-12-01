import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatApiError } from "@code-proxy/api-client";
import {
  proxiesApi,
  type ProxyCheckResult,
  type ProxyPoolEntry,
} from "@code-proxy/api-client/endpoints/proxies";
import {
  normalizeProxyCheckResultForDisplay,
  readCachedProxyCheckState,
  writeCachedProxyCheckState,
  type ProxyCheckState,
} from "./proxy-utils";

export function useProxyPoolChecks(entries: ProxyPoolEntry[], active: boolean): ProxyCheckState {
  const { t } = useTranslation();
  const autoCheckedProxyIDs = useRef<Set<string>>(new Set());
  const [checkState, setCheckState] = useState<ProxyCheckState>(() => readCachedProxyCheckState());

  useEffect(() => {
    if (!active) {
      autoCheckedProxyIDs.current.clear();
      return;
    }
    setCheckState(readCachedProxyCheckState());
  }, [active]);

  const storeProxyCheckResult = useCallback(
    (id: string, result: ProxyCheckResult) => {
      const normalized = normalizeProxyCheckResultForDisplay(t, result);
      setCheckState((prev) => {
        const next = { ...prev, [id]: normalized };
        writeCachedProxyCheckState(next);
        return next;
      });
    },
    [t],
  );

  useEffect(() => {
    if (!active || entries.length === 0) return;

    const pendingEntries = entries.filter((entry) => {
      const id = entry.id.trim();
      if (!id || autoCheckedProxyIDs.current.has(id)) return false;
      const result = checkState[id];
      return typeof result?.latencyMs !== "number";
    });
    if (pendingEntries.length === 0) return;

    setCheckState((prev) => {
      const next = { ...prev };
      for (const entry of pendingEntries) {
        const id = entry.id.trim();
        autoCheckedProxyIDs.current.add(id);
        next[id] = { ...next[id], checking: true };
      }
      return next;
    });

    pendingEntries.forEach((entry) => {
      const id = entry.id.trim();
      void proxiesApi
        .check({ id })
        .then((result) => storeProxyCheckResult(id, result))
        .catch((error) => {
          const formatted = formatApiError(error, t, t("common.error"));
          storeProxyCheckResult(id, {
            ok: false,
            code: formatted.code,
            errorSummary: formatted.title,
            errorDetail: formatted.detail,
            suggestion: formatted.suggestion,
            message: formatted.title,
          });
        });
    });
  }, [active, checkState, entries, storeProxyCheckResult, t]);

  return checkState;
}
