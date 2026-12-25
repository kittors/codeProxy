import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@code-proxy/ui";
import type { ProviderSimpleConfig } from "@code-proxy/api-client";
import { invalidateConfiguredModelAvailability } from "@features/model-availability";
import {
  eligibleForBatchAction,
  isBatchActionBlocked,
  loadProviderList,
  locateSelected,
  saveProviderList,
  setProviderItemEnabled,
  type ProviderBatchAction,
  type ProviderListItem,
  type SelectedProvider,
} from "../provider-batch";
import type { ProviderImportKind } from "../provider-import-export";
import type { ProviderUsageProvider } from "../provider-usage-config";

/** 查用量会真的打到上游，和页面自动刷新一样每次最多两条；测延迟轻一些。 */
const USAGE_CONCURRENCY = 2;
const LATENCY_CONCURRENCY = 3;

const NOTHING_RUNNING: ReadonlySet<ProviderBatchAction> = new Set();

async function runLimited<T>(
  targets: readonly T[],
  limit: number,
  work: (target: T) => Promise<unknown>,
): Promise<void> {
  const queue = [...targets];
  const worker = async () => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) await work(next);
  };
  await Promise.all(Array.from({ length: Math.min(limit, targets.length) }, worker));
}

/** 把几句提示接成一段。中文句号后面不留空格。 */
const sentences = (...parts: string[]) =>
  parts.filter(Boolean).join(" ").replace(/。 /g, "。");

interface UseProviderBatchActionsArgs {
  kind: ProviderImportKind | null;
  selected: readonly SelectedProvider[];
  clearSelection: () => void;
  /** 把一份新列表放进页面状态和缓存。 */
  applyList: (kind: ProviderImportKind, items: ProviderListItem[]) => void;
  /** 保存之后在后台重新取这一类的列表，以后端为准。 */
  reload: (kind: ProviderImportKind) => void;
  /** 查一条用量，返回成没成功；失败原因显示在那张卡片上。 */
  refreshUsage: (
    provider: ProviderUsageProvider,
    item: ProviderSimpleConfig,
    index: number,
  ) => Promise<boolean>;
  checkLatency: (key: string, baseUrl: string) => Promise<void>;
}

/**
 * 批量操作的执行流程。启用、停用、删除都是「取最新列表 → 改选中的 → 整表保存一次」：
 * 一次写入、一次热重载，要么全成要么全不动；查用量和测延迟逐条进行，结果各自显示在卡片上。
 */
export function useProviderBatchActions({
  kind,
  selected,
  clearSelection,
  applyList,
  reload,
  refreshUsage,
  checkLatency,
}: UseProviderBatchActionsArgs) {
  const { t } = useTranslation();
  const { notify } = useToast();
  // 按供应商分开记：在一类上查着用量切到另一类，不该挡住那边的操作。
  const [runningByKind, setRunningByKind] = useState<
    Partial<Record<ProviderImportKind, ReadonlySet<ProviderBatchAction>>>
  >({});
  const running = (kind && runningByKind[kind]) || NOTHING_RUNNING;

  const setRunning = useCallback(
    (target: ProviderImportKind, action: ProviderBatchAction, active: boolean) => {
      setRunningByKind((prev) => {
        const next = new Set(prev[target]);
        if (active) next.add(action);
        else next.delete(action);
        return { ...prev, [target]: next };
      });
    },
    [],
  );

  const rewrite = useCallback(
    async (
      target: ProviderImportKind,
      action: "enable" | "disable" | "delete",
      targets: readonly SelectedProvider[],
    ) => {
      const latest = await loadProviderList(target);
      const found = locateSelected(target, latest, targets);
      const missing = targets.length - found.size;
      if (found.size === 0) {
        applyList(target, latest);
        notify({ type: "error", message: t("providers.batch_all_missing") });
        return;
      }

      const next =
        action === "delete"
          ? latest.filter((_, index) => !found.has(index))
          : latest.map((item, index) =>
              found.has(index) ? setProviderItemEnabled(target, item, action === "enable") : item,
            );
      await saveProviderList(target, next);
      applyList(target, next);
      invalidateConfiguredModelAvailability();
      // 删除后位置前移，留着的勾选会指到别的卡片上。
      if (action === "delete") clearSelection();

      const done = {
        enable: "providers.batch_enabled_done",
        disable: "providers.batch_disabled_done",
        delete: "providers.batch_deleted_done",
      }[action];
      notify({
        type: "success",
        message: sentences(
          t(done, { count: found.size }),
          missing > 0 ? t("providers.batch_missing", { count: missing }) : "",
        ),
      });
      reload(target);
    },
    [applyList, clearSelection, notify, reload, t],
  );

  const probe = useCallback(
    async (
      target: ProviderImportKind,
      action: "refreshUsage" | "testLatency",
      targets: readonly SelectedProvider[],
      skipped: number,
    ) => {
      if (action === "testLatency") {
        await runLimited(targets, LATENCY_CONCURRENCY, ({ item }) =>
          checkLatency((item as ProviderSimpleConfig).apiKey, item.baseUrl ?? ""),
        );
        notify({
          type: "success",
          message: sentences(
            t("providers.batch_latency_done", { count: targets.length }),
            skipped > 0 ? t("providers.batch_latency_skipped", { count: skipped }) : "",
          ),
        });
        return;
      }

      let failed = 0;
      await runLimited(targets, USAGE_CONCURRENCY, async ({ item, index }) => {
        const ok = await refreshUsage(
          target as ProviderUsageProvider,
          item as ProviderSimpleConfig,
          index,
        );
        if (!ok) failed += 1;
      });
      notify({
        type: failed > 0 ? "error" : "success",
        message: sentences(
          failed > 0
            ? t("providers.batch_usage_partial", { success: targets.length - failed, failed })
            : t("providers.batch_usage_done", { count: targets.length }),
          skipped > 0 ? t("providers.batch_usage_skipped", { count: skipped }) : "",
        ),
      });
    },
    [checkLatency, notify, refreshUsage, t],
  );

  const run = useCallback(
    async (action: Exclude<ProviderBatchAction, "export">) => {
      if (!kind || isBatchActionBlocked(action, running)) return;
      const targets = eligibleForBatchAction(kind, action, selected);
      if (targets.length === 0) return;

      setRunning(kind, action, true);
      try {
        if (action === "refreshUsage" || action === "testLatency") {
          await probe(kind, action, targets, selected.length - targets.length);
        } else {
          await rewrite(kind, action, targets);
        }
      } catch (err: unknown) {
        notify({
          type: "error",
          message:
            err instanceof Error
              ? err.message
              : t(action === "delete" ? "providers.delete_failed" : "providers.update_failed"),
        });
      } finally {
        setRunning(kind, action, false);
      }
    },
    [kind, notify, probe, rewrite, running, selected, setRunning, t],
  );

  return useMemo(() => ({ running, run }), [run, running]);
}
