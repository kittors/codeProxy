import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { CircleOff, Download, Power, Share2, Trash2, X, Zap } from "@code-proxy/ui/icons";
import { useAuthFilePermissions } from "../hooks/useAuthFilePermissions";

interface AuthFilesSelectionToolbarProps {
  selectedFileNames: string[];
  setSelectedFileNames: (names: string[]) => void;
  deletingAll: boolean;
  batchStatusUpdating: boolean;
  onSetSelectionDisabled: (names: string[], disabled: boolean) => void;
  onDeleteSelection: (names: string[]) => void;
  onDownloadSelection: (names: string[]) => void;
  onBatchWarmup?: (names: string[]) => void;
  batchWarmupBusy?: boolean;
  /** 平台共享：只有能管理共享（平台管理员、系统租户视角）时才传。 */
  onShareSelection?: (names: string[]) => void;
}

/**
 * 选中账号后浮在列表底部的批量操作条，和表格的批量条同一个样子；浮着，所以选中、取消都不会把列表
 * 顶上顶下。启用和停用两个都在：只能停用的话，停掉的账号就只剩卡片上那个电源键能救回来。
 */
export function AuthFilesSelectionToolbar({
  selectedFileNames,
  setSelectedFileNames,
  deletingAll,
  batchStatusUpdating,
  onSetSelectionDisabled,
  onDeleteSelection,
  onDownloadSelection,
  onBatchWarmup,
  batchWarmupBusy,
  onShareSelection,
}: AuthFilesSelectionToolbarProps) {
  const { t } = useTranslation();
  const { canWrite, canExport } = useAuthFilePermissions();
  const open = selectedFileNames.length > 0;
  // 收起的那一下还写着刚才的数量，不先闪成 0。
  const last = useRef(selectedFileNames.length);
  if (open) last.current = selectedFileNames.length;
  const count = last.current;
  const busy = deletingAll || batchStatusUpdating;
  const names = () => [...selectedFileNames];

  return (
    <div
      className={[
        "sn-bulk z-20 overflow-x-auto [scrollbar-width:none] max-md:!fixed max-md:!bottom-4 md:!bottom-16",
        open ? "sn-on" : "",
      ].join(" ")}
      role="toolbar"
      aria-label={t("auth_files.selection_actions")}
      aria-hidden={open ? undefined : true}
      inert={!open}
    >
      <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
        {t("auth_files.batch_selected", { count })}
      </span>
      <span className="sn-sep shrink-0" aria-hidden="true" />
      {canWrite ? (
        <>
          <button
            type="button"
            className="sn-bb"
            onClick={() => onSetSelectionDisabled(names(), false)}
            disabled={busy}
          >
            <Power size={16} aria-hidden="true" />
            {t("auth_files.batch_enable")}
          </button>
          <button
            type="button"
            className="sn-bb"
            onClick={() => onSetSelectionDisabled(names(), true)}
            disabled={busy}
          >
            <CircleOff size={16} aria-hidden="true" />
            {t("auth_files.batch_disable")}
          </button>
        </>
      ) : null}
      {canExport ? (
        <button
          type="button"
          className="sn-bb"
          onClick={() => onDownloadSelection(names())}
          disabled={busy}
        >
          <Download size={16} aria-hidden="true" />
          {t("auth_files.batch_download_action", { count })}
        </button>
      ) : null}
      {onShareSelection ? (
        <button
          type="button"
          className="sn-bb"
          onClick={() => onShareSelection(names())}
          disabled={busy}
        >
          <Share2 size={16} aria-hidden="true" />
          {t("resource_sharing.batch_share_action", { count })}
        </button>
      ) : null}
      {onBatchWarmup && canWrite ? (
        <button
          type="button"
          className="sn-bb"
          onClick={() => onBatchWarmup(names())}
          disabled={busy || batchWarmupBusy}
        >
          <Zap size={16} aria-hidden="true" />
          {t("antigravity_quota.warmup_batch_button", { count })}
        </button>
      ) : null}
      {canWrite ? (
        <button
          type="button"
          className="sn-bb sn-bad"
          onClick={() => onDeleteSelection(names())}
          disabled={busy}
        >
          <Trash2 size={16} aria-hidden="true" />
          {t("auth_files.batch_delete_action", { count })}
        </button>
      ) : null}
      <span className="sn-sep shrink-0" aria-hidden="true" />
      <button
        type="button"
        className="sn-bb"
        aria-label={t("auth_files.batch_clear")}
        title={t("auth_files.batch_clear")}
        onClick={() => setSelectedFileNames([])}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
