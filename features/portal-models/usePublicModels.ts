import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { localizeLookupError } from "@features/portal-desk";
import { fetchAvailableModels, type PublicModelItem } from "@features/portal-desk/data/publicUsageApi";
import { readStoredModelsCache, samePublicModelArray, writeStoredModelsCache } from "./modelsCache";

const NONE: PublicModelItem[] = [];
/** 再远的不用等：页面不会开那么久，定时器也有上限。 */
const MAX_WAIT = 24 * 60 * 60 * 1000;

export interface PublicModels {
  models: PublicModelItem[];
  loading: boolean;
  error: string | null;
  /** 价格按登录账号的倍率算，不是按这把 Key 的。 */
  forAccount?: boolean;
  /** 重读一遍，返回读成没有。quiet 是后台更新：读不到就留着上一份，不报错。 */
  refresh: (options?: { quiet?: boolean }) => Promise<boolean>;
}

/**
 * 一把 Key 能用哪些模型、多少钱。看着这一页（active）才去读；先显示上次读到的，换了 Key 绝不留着上一把的。
 * forAccount 是登录了的主人在看：主人给 Key 单独定了倍率时，他要看的是自己账号的价格。
 */
export function usePublicModels(apiKey: string, active: boolean, forAccount = false): PublicModels {
  const { t } = useTranslation();
  const secret = apiKey.trim();
  // 同一把 Key 有两种价格，缓存分开放，不能串。
  const key = secret && forAccount ? `${secret}|account` : secret;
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
        const models = await fetchAvailableModels(secret, { portalAccount: forAccount });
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
    [forAccount, key, secret, t],
  );

  useEffect(() => {
    if (active && key) void refresh();
  }, [active, key, refresh]);

  const models = held.key === key ? held.models : NONE;
  // 倍率到点就变：开着这一页的人不用自己刷新。晚两秒再问，免得正好踩在变之前那一刻。
  const changesAt = Math.min(...models.map((model) => model.rateNext?.at ?? Infinity));
  useEffect(() => {
    const wait = changesAt - Date.now() + 2000;
    if (!active || !(wait > 0 && wait < MAX_WAIT)) return;
    const timer = window.setTimeout(() => void refresh({ quiet: true }), wait);
    return () => window.clearTimeout(timer);
  }, [active, changesAt, refresh]);

  return { models, loading, error, forAccount, refresh };
}
