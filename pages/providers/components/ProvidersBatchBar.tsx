import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BusyIcon, Button, ConfirmModal } from "@code-proxy/ui";
import {
  CircleCheck,
  CircleOff,
  Download,
  RefreshCw,
  Timer,
  Trash2,
  X,
} from "@code-proxy/ui/icons";
import type { OpenAIProvider, ProviderSimpleConfig } from "@code-proxy/api-client";
import {
  PROVIDER_BATCH_ACTIONS,
  eligibleForBatchAction,
  isBatchActionBlocked,
  type ProviderBatchAction,
  type SelectedProvider,
} from "../provider-batch";
import type { ProviderImportKind } from "../provider-import-export";
import { maskApiKey } from "../providers-helpers";

const ICONS: Record<ProviderBatchAction, typeof RefreshCw> = {
  refreshUsage: RefreshCw,
  testLatency: Timer,
  enable: CircleCheck,
  disable: CircleOff,
  export: Download,
  delete: Trash2,
};

const LABELS: Record<ProviderBatchAction, string> = {
  refreshUsage: "providers.channel_usage_refresh",
  testLatency: "providers.batch_test_latency",
  enable: "providers.batch_enable",
  disable: "providers.batch_disable",
  export: "providers.batch_export",
  delete: "providers.delete",
};

/** 选中的一条都轮不到这个操作时，按钮置灰并说明为什么。 */
const NOTHING_TO_DO: Partial<Record<ProviderBatchAction, string>> = {
  refreshUsage: "providers.batch_hint_no_usage",
  testLatency: "providers.batch_hint_no_base_url",
  enable: "providers.batch_hint_all_enabled",
  disable: "providers.batch_hint_all_disabled",
};

const MAX_LISTED_NAMES = 4;

/**
 * 选中卡片后浮在列表底部的批量操作条，和全站表格的选择条是同一个（satin 的 `.sn-bulk`）。
 * 只列这类供应商真正支持、当前账号也有权限做的操作。放不下时先收图标（1024–1280，按最长的
 * 俄语量过），再窄就只留图标。
 */
export function ProvidersBatchBar({
  kind,
  selected,
  running,
  canWrite,
  canQueryUsage,
  canTestLatency,
  onRun,
  onExport,
  onClear,
}: {
  kind: ProviderImportKind;
  selected: readonly SelectedProvider[];
  running: ReadonlySet<ProviderBatchAction>;
  canWrite: boolean;
  canQueryUsage: boolean;
  canTestLatency: boolean;
  onRun: (action: Exclude<ProviderBatchAction, "export">) => void;
  onExport: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  if (selected.length === 0) return null;

  const allowed: Record<ProviderBatchAction, boolean> = {
    refreshUsage: canQueryUsage,
    testLatency: canTestLatency,
    enable: canWrite,
    disable: canWrite,
    export: true,
    delete: canWrite,
  };
  const trigger = (action: ProviderBatchAction) => {
    if (action === "export") onExport();
    else if (action === "delete") setDeleteOpen(true);
    else onRun(action);
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label={t("providers.batch_bar_label")}
        data-testid="providers-batch-bar"
        className="sn-bulk sn-on z-10 overflow-x-auto motion-safe:animate-[fadeInUp_0.22s_ease-out]"
      >
        <span
          className="shrink-0 whitespace-nowrap font-semibold tabular-nums max-lg:mr-1"
          aria-live="polite"
        >
          {t("providers.batch_selected", { count: selected.length })}
        </span>
        <span className="sn-sep shrink-0 max-lg:hidden" aria-hidden="true" />
        {PROVIDER_BATCH_ACTIONS[kind]
          .filter((action) => allowed[action])
          .map((action) => {
            const busy = running.has(action);
            const Icon = ICONS[action];
            const label = t(LABELS[action]);
            const idle = eligibleForBatchAction(kind, action, selected).length === 0;
            const hint = idle ? NOTHING_TO_DO[action] : undefined;
            return (
              <Button
                key={action}
                size="sm"
                variant={action === "delete" ? "secondary-danger" : "secondary"}
                className="shrink-0 max-lg:px-2"
                disabled={idle || isBatchActionBlocked(action, running)}
                aria-busy={busy || undefined}
                aria-label={label}
                title={hint ? t(hint) : label}
                onClick={() => trigger(action)}
              >
                {!busy ? (
                  <Icon size={14} className="lg:max-xl:hidden" />
                ) : action === "refreshUsage" ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <BusyIcon size={14} />
                )}
                <span className="max-lg:hidden">{label}</span>
              </Button>
            );
          })}
        <button
          type="button"
          className="sn-bb shrink-0"
          aria-label={t("providers.batch_clear")}
          title={t("providers.batch_clear")}
          onClick={onClear}
        >
          <X size={14} className="lg:hidden" />
          <span className="max-lg:hidden">{t("providers.batch_clear")}</span>
        </button>
      </div>

      <ProviderBatchDeleteConfirm
        open={deleteOpen}
        kind={kind}
        selected={selected}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          onRun("delete");
        }}
      />
    </>
  );
}

function ProviderBatchDeleteConfirm({
  open,
  kind,
  selected,
  onClose,
  onConfirm,
}: {
  open: boolean;
  kind: ProviderImportKind;
  selected: readonly SelectedProvider[];
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const listed = selected.slice(0, MAX_LISTED_NAMES);
  const more = selected.length - listed.length;
  const describe = ({ item }: SelectedProvider): { name: string; detail: ReactNode } =>
    kind === "openai"
      ? { name: item.name || t("providers.unnamed"), detail: (item as OpenAIProvider).baseUrl }
      : {
          name: item.name || t("providers.unnamed"),
          detail: maskApiKey((item as ProviderSimpleConfig).apiKey),
        };

  return (
    <ConfirmModal
      open={open}
      title={t("providers.batch_delete_title")}
      description={t("providers.batch_delete_lead", { count: selected.length })}
      subject={
        <ul className="space-y-2">
          {listed.map((entry) => {
            const { name, detail } = describe(entry);
            return (
              <li key={entry.index} className="min-w-0">
                <span className="block truncate font-medium">{name}</span>
                {detail ? (
                  <span className="block truncate font-mono text-xs text-sn-label3">{detail}</span>
                ) : null}
              </li>
            );
          })}
          {more > 0 ? (
            <li className="text-xs text-sn-label3">
              {t("providers.batch_delete_more", { count: more })}
            </li>
          ) : null}
        </ul>
      }
      consequences={[
        kind === "openai"
          ? t("providers.batch_delete_consequence_openai")
          : t("providers.batch_delete_consequence_config"),
      ]}
      confirmText={t("providers.delete")}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
