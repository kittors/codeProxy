import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, apiClient } from "@code-proxy/api-client";
import { getActiveCacheTenantId } from "@code-proxy/domain";
import { useToast } from "@code-proxy/ui";
import {
  defaultOpenRouterSyncState,
  normalizeOpenRouterSyncResult,
  normalizeOpenRouterSyncState,
  readOpenRouterSyncCache,
  syncIntervalHoursValue,
  syncIntervalMinutesFromHours,
  writeOpenRouterSyncCache,
} from "../modelsUtils";
import type { OpenRouterModelSyncState } from "../types";

const SYNC_PATH = "/model-openrouter-sync";

type Busy = "loading" | "saving" | "syncing" | "checking" | null;

/**
 * 模型库与 OpenRouter 的两条自动更新：价格（默认开，只改价格）和目录（补新模型与模型信息）。
 * 两者共用一份服务端状态。
 */
export function useCatalogSync({
  active,
  onCatalogChanged,
}: {
  active: boolean;
  onCatalogChanged: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const tenantKey = getActiveCacheTenantId();
  const [state, setState] = useState<OpenRouterModelSyncState>(
    () => readOpenRouterSyncCache(tenantKey) ?? defaultOpenRouterSyncState,
  );
  const [intervalHours, setIntervalHours] = useState(() =>
    syncIntervalHoursValue(state.intervalMinutes),
  );
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  // 改完间隔直接点「同步」时，保存和同步会同时在跑：先结束的那件不能把另一件的进行中状态清掉。
  const finish = useCallback(
    (done: Busy) => setBusy((current) => (current === done ? null : current)),
    [],
  );

  const accept = useCallback(
    (next: OpenRouterModelSyncState) => {
      writeOpenRouterSyncCache(tenantKey, next);
      setState(next);
      setIntervalHours(syncIntervalHoursValue(next.intervalMinutes));
    },
    [tenantKey],
  );

  const load = useCallback(async () => {
    // 有上次的状态就先留着它，只有第一次才显示「加载中」。
    if (!readOpenRouterSyncCache(tenantKey)) setBusy("loading");
    setError(null);
    try {
      accept(normalizeOpenRouterSyncState(await apiClient.get(SYNC_PATH)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("models_page.openrouter_sync_load_failed"));
    } finally {
      finish("loading");
    }
  }, [accept, finish, t, tenantKey]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const saveSync = useCallback(
    async (enabled: boolean) => {
      setBusy("saving");
      setError(null);
      try {
        accept(
          normalizeOpenRouterSyncState(
            await apiClient.put(SYNC_PATH, {
              enabled,
              interval_minutes: syncIntervalMinutesFromHours(intervalHours),
            }),
          ),
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : t("models_page.openrouter_sync_save_failed");
        setError(message);
        notify({ type: "error", message });
      } finally {
        finish("saving");
      }
    },
    [accept, finish, intervalHours, notify, t],
  );

  const runSync = useCallback(async () => {
    setBusy("syncing");
    setError(null);
    try {
      const payload = await apiClient.post<{ result?: unknown; state?: unknown }>(
        `${SYNC_PATH}/run`,
      );
      const result = normalizeOpenRouterSyncResult(payload?.result);
      accept({
        ...normalizeOpenRouterSyncState(payload?.state ?? payload),
        ...(result
          ? {
              lastSeen: result.seen,
              lastAdded: result.added,
              lastUpdated: result.updated,
              lastSkipped: result.skipped,
            }
          : {}),
        running: false,
      });
      await onCatalogChanged();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : t("models_page.openrouter_sync_run_failed");
      setError(message);
      notify({ type: "error", message });
    } finally {
      finish("syncing");
    }
  }, [accept, finish, notify, onCatalogChanged, t]);

  const setPriceRefresh = useCallback(
    async (enabled: boolean) => {
      setBusy("saving");
      try {
        accept(
          normalizeOpenRouterSyncState(
            await apiClient.put(SYNC_PATH, { price_refresh_enabled: enabled }),
          ),
        );
      } catch (err: unknown) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("models_page.price_refresh_save_failed"),
        });
      } finally {
        finish("saving");
      }
    },
    [accept, finish, notify, t],
  );

  const checkPrices = useCallback(async () => {
    setBusy("checking");
    try {
      const payload = await apiClient.post<{ changed?: number; state?: unknown }>(
        `${SYNC_PATH}/run?scope=prices`,
      );
      accept(normalizeOpenRouterSyncState(payload?.state));
      const count = Number(payload?.changed ?? 0);
      notify({
        type: "success",
        message:
          count > 0
            ? t("models_page.price_refresh_updated", { count })
            : t("models_page.price_refresh_up_to_date"),
      });
      if (count > 0) await onCatalogChanged();
    } catch (err: unknown) {
      const running = err instanceof ApiError && err.status === 409;
      const message = err instanceof Error ? err.message : t("models_page.price_refresh_failed");
      notify({
        type: "error",
        message: running ? t("models_page.price_refresh_running") : message,
      });
    } finally {
      finish("checking");
    }
  }, [accept, finish, notify, onCatalogChanged, t]);

  /** 离开输入框时保存间隔；没改过就不发请求。 */
  const saveInterval = useCallback(() => {
    if (syncIntervalMinutesFromHours(intervalHours) !== state.intervalMinutes)
      void saveSync(state.enabled);
  }, [intervalHours, saveSync, state.enabled, state.intervalMinutes]);

  return {
    state,
    busy,
    error,
    intervalHours,
    setIntervalHours,
    saveInterval,
    saveSync,
    runSync,
    setPriceRefresh,
    checkPrices,
  };
}
