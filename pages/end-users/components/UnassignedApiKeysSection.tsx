import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "@code-proxy/ui/icons";
import { apiKeyEntriesApi, type ApiKeyEntry } from "@code-proxy/api-client";
import {
  Button,
  Checkbox,
  ConfirmModal,
  DataGrid,
  Tag,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";

export interface UnassignedApiKeyRow {
  entry: ApiKeyEntry;
  /** 原始列表下标：仅在后端条目没有 id 时作为删除回退。 */
  originalIndex: number;
  rowKey: string;
}

export const isUnassignedApiKey = (entry: ApiKeyEntry): boolean => {
  if (entry.end_user_id?.trim()) return false;
  const key = entry.key?.trim() ?? "";
  if (entry.disabled && key.startsWith("sk-deleted-")) return false;
  return true;
};

/** 无论 Key 多短都不回显完整明文。 */
export const maskUnassignedApiKey = (key: string | undefined): string => {
  const trimmed = key?.trim() ?? "";
  if (!trimmed) return "—";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 5)}${"•".repeat(Math.min(trimmed.length - 8, 12))}${trimmed.slice(-3)}`;
};

/** 删除报错或提示里绝不出现完整 Key 明文。 */
export const sanitizeUnassignedKeyError = (
  err: unknown,
  secretKey: string | undefined,
  fallback: string,
): string => {
  const raw = err instanceof Error && err.message.trim() ? err.message.trim() : fallback;
  const secret = secretKey?.trim() ?? "";
  if (!secret) return raw;
  const masked = maskUnassignedApiKey(secret);
  let sanitized = raw.split(secret).join(masked);
  if (secretKey && secretKey !== secret) {
    sanitized = sanitized.split(secretKey).join(masked);
  }
  return sanitized;
};

export const collectUnassignedApiKeys = (entries: readonly ApiKeyEntry[]): UnassignedApiKeyRow[] =>
  entries.flatMap((entry, originalIndex) => {
    if (!isUnassignedApiKey(entry)) return [];
    const rowKey = entry.id?.trim() ? `id:${entry.id.trim()}` : `idx:${originalIndex}`;
    return [{ entry, originalIndex, rowKey }];
  });

export const removeUnassignedApiKey = (
  entries: readonly ApiKeyEntry[],
  row: UnassignedApiKeyRow,
): ApiKeyEntry[] => {
  const deletedId = row.entry.id?.trim();
  return entries.filter((item, idx) =>
    deletedId ? item.id?.trim() !== deletedId : idx !== row.originalIndex,
  );
};

const readOptionalTimestamp = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && Number.isFinite(Date.parse(trimmed)) ? trimmed : undefined;
};

const readLastUsedAt = (entry: ApiKeyEntry): string | undefined => {
  const record = entry as unknown as Record<string, unknown>;
  return (
    readOptionalTimestamp(record.last_used_at) ??
    readOptionalTimestamp(record["last-used-at"]) ??
    readOptionalTimestamp(record.lastUsedAt)
  );
};

const formatDateTime = (iso: string | undefined, language: string): string => {
  if (!iso) return "—";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "—";
  try {
    return new Intl.DateTimeFormat(language || undefined, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(parsed));
  } catch {
    return new Date(parsed).toLocaleString();
  }
};

const getUnassignedRowKey = (row: UnassignedApiKeyRow) => row.rowKey;

export function UnassignedApiKeysSection({
  rows,
  loading,
  canWrite,
  onReload,
  onDeleted,
}: {
  rows: readonly UnassignedApiKeyRow[];
  loading: boolean;
  canWrite: boolean;
  onReload: () => Promise<void>;
  onDeleted?: (row: UnassignedApiKeyRow) => void;
}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [deleteTarget, setDeleteTarget] = useState<UnassignedApiKeyRow | null>(null);
  const [deleteLogs, setDeleteLogs] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const language = i18n.resolvedLanguage ?? "en";

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError("");
    setDeleteLogs(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    const id = deleteTarget.entry.id?.trim();
    try {
      await apiKeyEntriesApi.delete(
        id ? { id, deleteLogs } : { index: deleteTarget.originalIndex, deleteLogs },
      );
      notify({ type: "success", message: t("end_users.unassigned_keys_deleted") });
      onDeleted?.(deleteTarget);
      setDeleteTarget(null);
      setDeleteLogs(true);
      await onReload();
    } catch (err) {
      const message = sanitizeUnassignedKeyError(
        err,
        deleteTarget.entry.key,
        t("end_users.unassigned_keys_delete_failed"),
      );
      setDeleteError(message);
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo<DataGridColumn<UnassignedApiKeyRow>[]>(
    () => [
      {
        id: "name",
        header: t("end_users.unassigned_keys_col_name"),
        width: 220,
        minWidth: 160,
        cell: (row) => (
          <span className="truncate font-medium text-sn-label">
            {row.entry.name?.trim() || t("api_keys_page.unnamed")}
          </span>
        ),
      },
      {
        id: "key",
        header: t("end_users.unassigned_keys_col_key"),
        width: 240,
        minWidth: 180,
        cell: (row) => (
          <code className="font-mono text-xs text-sn-label2">
            {maskUnassignedApiKey(row.entry.key)}
          </code>
        ),
      },
      {
        id: "status",
        header: t("end_users.status"),
        width: 120,
        minWidth: 100,
        cell: (row) => (
          <Tag tone={row.entry.disabled ? "neutral" : "ok"}>
            {row.entry.disabled
              ? t("end_users.unassigned_keys_status_disabled")
              : t("end_users.unassigned_keys_status_enabled")}
          </Tag>
        ),
      },
      {
        id: "createdAt",
        header: t("end_users.unassigned_keys_col_created"),
        width: 180,
        minWidth: 150,
        cell: (row) => (
          <span className="tabular-nums text-xs text-sn-label2">
            {formatDateTime(row.entry["created-at"], language)}
          </span>
        ),
      },
      {
        id: "lastUsedAt",
        header: t("end_users.unassigned_keys_col_last_used"),
        width: 180,
        minWidth: 150,
        cell: (row) => (
          <span className="tabular-nums text-xs text-sn-label2">
            {formatDateTime(readLastUsedAt(row.entry), language)}
          </span>
        ),
      },
      ...(canWrite
        ? [
            {
              id: "actions",
              header: t("common.actions"),
              align: "end" as const,
              width: 110,
              minWidth: 96,
              cell: (row: UnassignedApiKeyRow) => {
                const display = row.entry.name?.trim() || maskUnassignedApiKey(row.entry.key);
                return (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
                    aria-label={t("end_users.unassigned_keys_delete_aria", { name: display })}
                    onClick={() => {
                      setDeleteError("");
                      setDeleteLogs(true);
                      setDeleteTarget(row);
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    {t("common.delete")}
                  </Button>
                );
              },
            },
          ]
        : []),
    ],
    [canWrite, language, t],
  );

  return (
    <>
      <p className="mb-3 text-xs leading-5 text-sn-label3">{t("end_users.unassigned_keys_hint")}</p>
      <DataGrid
        fill
        fitColumns
        id="unassigned-api-keys"
        label={t("end_users.unassigned_keys_tab")}
        loading={loading}
        rows={rows}
        columns={columns}
        rowKey={getUnassignedRowKey}
      />
      <ConfirmModal
        open={deleteTarget !== null}
        onClose={closeDeleteModal}
        title={t("end_users.unassigned_keys_delete_title")}
        description={t("end_users.unassigned_keys_delete_desc")}
        icon={<Trash2 />}
        subject={
          deleteTarget ? (
            <span className="flex min-w-0 items-center justify-between gap-3">
              <span className="truncate font-medium">
                {deleteTarget.entry.name?.trim() || t("api_keys_page.unnamed")}
              </span>
              <code className="shrink-0 font-mono text-xs text-sn-label3">
                {maskUnassignedApiKey(deleteTarget.entry.key)}
              </code>
            </span>
          ) : null
        }
        consequences={[
          t("end_users.unassigned_keys_consequence_immediate"),
          t("end_users.unassigned_keys_consequence_irreversible"),
        ]}
        confirmText={t("end_users.unassigned_keys_delete_confirm")}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
      >
        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm text-sn-label">
            <Checkbox checked={deleteLogs} disabled={deleting} onCheckedChange={setDeleteLogs} />
            <span className="min-w-0">
              <span className="block font-medium">
                {t("end_users.unassigned_keys_delete_logs_label")}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-sn-label3">
                {t("end_users.unassigned_keys_delete_logs_hint")}
              </span>
            </span>
          </label>
          {deleteError ? (
            <p role="alert" className="text-xs leading-5 text-rose-600 dark:text-rose-400">
              {deleteError}
            </p>
          ) : null}
        </div>
      </ConfirmModal>
    </>
  );
}
