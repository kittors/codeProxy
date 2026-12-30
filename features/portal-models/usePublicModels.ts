import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { localizeLookupError } from "@features/portal-desk";
import { fetchAvailableModels, type PublicModelItem } from "@features/portal-desk/data/publicUsageApi";
import { readStoredModelsCache, samePublicModelArray, writeStoredModelsCache } from "./modelsCache";

const NONE: PublicModelItem[] = [];

export interface PublicModels {
  models: PublicModelItem[];
  loading: boolean;
  error: string | null;
  /** 重读一遍，返回读成没有。quiet 是后台更新：读不到就留着上一份，不报错。 */
  refresh: (options?: { quiet?: boolean }) => Promise<boolean>;
}

/**
 * 一把 Key 能用哪些模型、多少钱。看着这一页（active）才去读；先显示上次读到的，换了 Key 绝不留着上一把的。
 */
export function usePublicModels(apiKey: string, active: boolean): PublicModels {
  const { t } = useTranslation();
  const key = apiKey.trim();
  const [held, setHeld] = useState({ key: "", models: NONE });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      if (!key) return false;
      const mine = ++latest.current;
      const cached = readStoredModelsCache(key);
      setHeld((prev) => (prev.key === key ? prev : { key, models: cached ?? NONE }));
      setLoading(true);
      setError(null);
      try {
        const models = await fetchAvailableModels(key);
        if (mine !== latest.current) return true;
        writeStoredModelsCache(key, models);
        setHeld((prev) => (prev.key === key && samePublicModelArray(prev.models, models) ? prev : { key, models }));
        return true;
      } catch (reason) {
        if (mine !== latest.current) return true;
        if (!cached && !quiet) setError(localizeLookupError(t, reason, "apikey_lookup.load_models_failed"));
        return false;
      } finally {
        if (mine === latest.current) setLoading(false);
      }
    },
    [key, t],
  );

  useEffect(() => {
    if (active && key) void refresh();
  }, [active, key, refresh]);

  return { models: held.key === key ? held.models : NONE, loading, error, refresh };
}
