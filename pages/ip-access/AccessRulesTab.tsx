import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Plus, ShieldCheck, Trash2 } from "@code-proxy/ui/icons";
import {
  ipAccessApi,
  type IpAccessEffect,
  type IpAccessRule,
  type IpAccessSource,
  type ProtectedEntry,
} from "@code-proxy/api-client";
import {
  Button,
  GRID_WIDTH,
  ConfirmModal,
  confirmDialog,
  DataGrid,
  DataGridPagination,
  Select,
  GRID_ROW_ACTIONS_COLUMN,
  GridRowActions,
  TextInput,
  ToggleSwitch,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import { PermissionGate } from "@app/providers/PermissionGate";
import { RuleEditModal } from "./RuleEditModal";
import { RuleFormModal } from "./RuleFormModal";

const PAGE_SIZE_OPTIONS = [20, 50, 100];

interface AccessRulesTabProps {
  /** Pre-filled CIDR handed over from the overview tab's ban/allow shortcuts. */
  pendingRule: { cidr: string; effect: IpAccessEffect } | null;
  onPendingRuleHandled: () => void;
  onRulesChanged: () => void;
  refreshToken: number;
  protectedEntries: ProtectedEntry[];
}

export function AccessRulesTab({
  pendingRule,
  onPendingRuleHandled,
  onRulesChanged,
  refreshToken,
  protectedEntries,
}: AccessRulesTabProps) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [items, setItems] = useState<IpAccessRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [effect, setEffect] = useState<IpAccessEffect | "">("");
  const [source, setSource] = useState<IpAccessSource | "">("");
  const [search, setSearch] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const hasRuleFilters = Boolean(effect || source || search.trim());
  const clearRuleFilters = () => {
    setEffect("");
    setSource("");
    setSearch("");
  };
  const [selected, setSelected] = useState<string[]>([]);
  const [editTarget, setEditTarget] = useState<IpAccessRule | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IpAccessRule | null>(null);
  // 翻页不会清空勾选：批量删除确认时要列出的规则可能不在当前页，按 id 记住见过的每一条。
  const seenRules = useRef(new Map<string, IpAccessRule>());
  useEffect(() => {
    for (const item of items) seenRules.current.set(item.id, item);
  }, [items]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (nextPage: number, size: number) => {
      setLoading(true);
      try {
        const response = await ipAccessApi.rules({
          effect: effect || undefined,
          source: source || undefined,
          search: search || undefined,
          page: nextPage,
          size,
        });
        setItems(response.items ?? []);
        setTotal(response.total ?? 0);
        setPage(response.page || nextPage);
        setPageSize(response.size || size);
        setLoadError(null);
      } catch (error) {
        // 读不到时表格显示出错态和「重试」，不是一张看起来「没有规则」的空表。
        setLoadError(error instanceof Error ? error.message : "");
      } finally {
        setLoading(false);
      }
    },
    [effect, search, source],
  );

  useEffect(() => {
    void load(1, pageSize);
    // Filters reset to the first page; pageSize changes go through the handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setSelected([]);
  }, [effect, source, search, refreshToken]);

  useEffect(() => {
    if (pendingRule) setFormOpen(true);
  }, [pendingRule]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const toggleEnabled = useCallback(
    async (rule: IpAccessRule, enabled: boolean) => {
      setBusy(true);
      try {
        await ipAccessApi.updateRule(rule.id, { enabled });
        setItems((prev) => prev.map((row) => (row.id === rule.id ? { ...row, enabled } : row)));
        onRulesChanged();
      } catch (error) {
        notify({
          type: "error",
          message: error instanceof Error ? error.message : t("ip_access.save_failed"),
        });
      } finally {
        setBusy(false);
      }
    },
    [notify, onRulesChanged, t],
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await ipAccessApi.deleteRule(deleteTarget.id);
      setDeleteTarget(null);
      onRulesChanged();
      await load(page, pageSize);
      notify({ type: "success", message: t("ip_access.rule_deleted") });
    } catch (error) {
      notify({
        type: "error",
        message: error instanceof Error ? error.message : t("ip_access.save_failed"),
      });
    } finally {
      setBusy(false);
    }
  }, [deleteTarget, load, notify, onRulesChanged, page, pageSize, t]);

  const bulkApply = useCallback(
    async (body: { enabled?: boolean; delete?: boolean }) => {
      if (selected.length === 0) return;
      setBusy(true);
      try {
        const result = await ipAccessApi.bulkUpdateRules({ ids: selected, ...body });
        const failedCount = Object.keys(result.failed ?? {}).length;
        // Partial success is reported rather than swallowed: a rule another
        // operator just deleted must not look like the whole batch worked.
        notify({
          type: failedCount > 0 ? "warning" : "success",
          message:
            failedCount > 0
              ? t("ip_access.bulk_partial", { applied: result.applied.length, failed: failedCount })
              : t("ip_access.bulk_done", { count: result.applied.length }),
        });
        setSelected([]);
        onRulesChanged();
        await load(page, pageSize);
      } catch (error) {
        notify({
          type: "error",
          message: error instanceof Error ? error.message : t("ip_access.save_failed"),
        });
      } finally {
        setBusy(false);
      }
    },
    [load, notify, onRulesChanged, page, pageSize, selected, t],
  );

  // 批量删除和单条删除一样先确认：列出要删的地址，并按拒绝 / 放行分别说清删掉后会发生什么。
  const requestBulkDelete = useCallback(async () => {
    if (selected.length === 0) return;
    const targets = selected
      .map((id) => seenRules.current.get(id))
      .filter((rule): rule is IpAccessRule => rule !== undefined);
    const denyCount = targets.filter((rule) => rule.effect === "deny").length;
    const allowCount = targets.length - denyCount;
    const shown = targets.slice(0, 4);
    const hidden = selected.length - shown.length;
    const consequences = [
      denyCount > 0 ? t("ip_access.bulk_delete_consequence_deny", { count: denyCount }) : null,
      allowCount > 0 ? t("ip_access.bulk_delete_consequence_allow", { count: allowCount }) : null,
    ].filter((line): line is string => line !== null);
    const confirmed = await confirmDialog({
      title: t("ip_access.bulk_delete_title", { count: selected.length }),
      description: t("ip_access.delete_rule_lead"),
      subject: (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {shown.map((rule) => (
            <span key={rule.id} className="font-mono">
              {rule.cidr}
            </span>
          ))}
          {hidden > 0 ? (
            <span className="text-sn-label3">
              {t("ip_access.bulk_delete_more", { count: hidden })}
            </span>
          ) : null}
        </span>
      ),
      consequences,
      confirmText: t("ip_access.bulk_delete"),
    });
    if (confirmed) await bulkApply({ delete: true });
  }, [bulkApply, selected, t]);

  // Releasing a ban usually means "this one was wrong", and the next thing an
  // operator wants is for it not to happen again — so the two steps are one action.
  const unbanAndAllow = useCallback(
    async (rule: IpAccessRule) => {
      setBusy(true);
      try {
        await ipAccessApi.deleteRule(rule.id);
        await ipAccessApi.createRule({
          cidr: rule.cidr,
          effect: "allow",
          note: t("ip_access.unban_note"),
        });
        notify({ type: "success", message: t("ip_access.unban_done", { cidr: rule.cidr }) });
        onRulesChanged();
        await load(page, pageSize);
      } catch (error) {
        notify({
          type: "error",
          message: error instanceof Error ? error.message : t("ip_access.save_failed"),
        });
      } finally {
        setBusy(false);
      }
    },
    [load, notify, onRulesChanged, page, pageSize, t],
  );

  const selectedKeys = useMemo(() => new Set(selected), [selected]);

  const columns = useMemo<DataGridColumn<IpAccessRule>[]>(
    () => [
      {
        id: "cidr",
        header: t("ip_access.col_cidr"),
        width: GRID_WIDTH.name,
        overflowTooltip: true,
        cell: (item) => (
          <span className="min-w-0 truncate text-sm text-sn-label">
            <span className="font-mono leading-none">{item.cidr}</span>
          </span>
        ),
      },
      {
        id: "effect",
        header: t("ip_access.col_effect"),
        width: GRID_WIDTH.compact,
        cell: (item) => (
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              item.effect === "deny"
                ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {t(`ip_access.effect_${item.effect}`)}
          </span>
        ),
      },
      {
        id: "source",
        header: t("ip_access.col_rule_source"),
        width: GRID_WIDTH.compact,
        cell: (item) => (
          <span className="text-sm text-sn-label2">
            {t(`ip_access.source_${item.source}`)}
          </span>
        ),
      },
      {
        id: "expires",
        header: t("ip_access.col_expires"),
        width: GRID_WIDTH.timestamp,
        cell: (item) =>
          item.expires_at ? (
            new Date(item.expires_at).toLocaleString(i18n.language)
          ) : (
            <span className="text-sn-label3">{t("ip_access.never_expires")}</span>
          ),
      },
      {
        id: "hits",
        header: t("ip_access.col_hits"),
        width: GRID_WIDTH.numericWide,
        cell: (item) => <span className="tabular-nums">{item.hit_count}</span>,
      },
      {
        id: "note",
        header: t("ip_access.col_note"),
        width: GRID_WIDTH.composite,
        overflowTooltip: true,
        cell: (item) => (
          <span className="text-sm text-sn-label2">
            {item.note || item.reason || "—"}
          </span>
        ),
      },
      {
        id: "enabled",
        header: t("ip_access.col_enabled"),
        width: GRID_WIDTH.toggle,
        cell: (item) => (
          <PermissionGate
            permission="platform.ip_access.write"
            fallback={<span>{item.enabled ? t("common.yes") : t("common.no")}</span>}
          >
            <ToggleSwitch
              checked={item.enabled}
              disabled={busy}
              onCheckedChange={(next) => void toggleEnabled(item, next)}
              ariaLabel={t("ip_access.col_enabled")}
            />
          </PermissionGate>
        ),
      },
      {
        id: "actions",
        header: t("ip_access.col_actions"),
        ...GRID_ROW_ACTIONS_COLUMN,
        cell: (item) => (
          <PermissionGate permission="platform.ip_access.write">
            <GridRowActions
              actions={[
                {
                  key: "edit",
                  label: t("ip_access.edit_rule"),
                  icon: <Pencil />,
                  disabled: busy,
                  onClick: () => setEditTarget(item),
                },
                {
                  key: "unban",
                  label: t("ip_access.unban_and_allow"),
                  icon: <ShieldCheck />,
                  // 只有封禁规则能解封：放行规则这里留空，删除按钮不跟着挪位置。
                  unavailable: item.effect !== "deny",
                  disabled: busy,
                  onClick: () => void unbanAndAllow(item),
                },
                {
                  key: "delete",
                  label: t("ip_access.delete_rule"),
                  icon: <Trash2 />,
                  destructive: true,
                  disabled: busy,
                  onClick: () => setDeleteTarget(item),
                },
              ]}
            />
          </PermissionGate>
        ),
      },
    ],
    [busy, i18n.language, t, toggleEnabled, unbanAndAllow],
  );

  return (
    <>
      <div className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full min-[480px]:w-auto sm:w-[220px]">
            <TextInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("ip_access.search_placeholder")}
              size="sm"
            />
          </div>
          <div className="w-full min-[480px]:w-auto sm:w-[140px]">
            <Select
              value={effect}
              onChange={(value) => setEffect(value as IpAccessEffect | "")}
              options={[
                { value: "", label: t("ip_access.effect_all") },
                { value: "deny", label: t("ip_access.effect_deny") },
                { value: "allow", label: t("ip_access.effect_allow") },
              ]}
              size="sm"
              fullWidth
              aria-label={t("ip_access.col_effect")}
            />
          </div>
          <div className="w-full min-[480px]:w-auto sm:w-[140px]">
            <Select
              value={source}
              onChange={(value) => setSource(value as IpAccessSource | "")}
              options={[
                { value: "", label: t("ip_access.source_all") },
                { value: "manual", label: t("ip_access.source_manual") },
                { value: "auto", label: t("ip_access.source_auto") },
              ]}
              size="sm"
              fullWidth
              aria-label={t("ip_access.col_rule_source")}
            />
          </div>
          <PermissionGate permission="platform.ip_access.write">
            <Button
              variant="primary"
              className="ml-auto"
              onClick={() => setFormOpen(true)}
              aria-label={t("ip_access.add_rule")}
              title={t("ip_access.add_rule")}
            >
              <Plus size={16} aria-hidden="true" />
            </Button>
          </PermissionGate>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <DataGrid<IpAccessRule>
          fill
          id="ip-access-rules"
          label={t("ip_access.tab_rules")}
          rows={items}
          columns={columns}
          rowKey={(item) => item.id}
          loading={loading}
          error={loadError === null ? null : loadError || t("ip_access.load_failed")}
          onRetry={() => void load(page, pageSize)}
          // 批量启用 / 停用 / 删除：表头复选框全选本页、Shift 连选，选中后表头换成选择条。
          selectable
          rowLabel={(item) => item.cidr}
          selectedKeys={selectedKeys}
          onSelectedKeysChange={(keys) => setSelected([...keys])}
          selectionActions={() => (
            <PermissionGate permission="platform.ip_access.write">
              <Button size="xs" disabled={busy} onClick={() => void bulkApply({ enabled: false })}>
                {t("ip_access.bulk_disable")}
              </Button>
              <Button size="xs" disabled={busy} onClick={() => void bulkApply({ enabled: true })}>
                {t("ip_access.bulk_enable")}
              </Button>
              <Button
                size="xs"
                variant="secondary-danger"
                disabled={busy}
                onClick={() => void requestBulkDelete()}
              >
                {t("ip_access.bulk_delete")}
              </Button>
            </PermissionGate>
          )}
          empty={
            hasRuleFilters
              ? {
                  title: t("ip_access.no_rules"),
                  action: (
                    <Button size="sm" onClick={clearRuleFilters}>
                      {t("common.clear_filters")}
                    </Button>
                  ),
                }
              : { title: t("ip_access.no_rules") }
          }
          resetScrollKey={`${page}|${pageSize}|${effect}|${source}|${search}`}
          footer={
            <DataGridPagination
              page={page}
              pageSize={pageSize}
              total={total}
              pending={loading && items.length === 0 && total === 0}
              onPageChange={(next) => void load(Math.max(1, Math.min(next, totalPages)), pageSize)}
              onPageSizeChange={(size) => void load(1, size)}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
            />
          }
        />
      </div>

      {protectedEntries.length > 0 ? (
        <div className="pt-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="text-xs font-medium text-sn-label2">
              {t("ip_access.protected_title")}
            </span>
            {protectedEntries.map((entry) => (
              <span
                key={entry.cidr}
                title={t(`ip_access.protected_${entry.reason}`)}
                className="inline-flex items-center gap-1 rounded-full bg-sn-label/[0.05] px-2 py-0.5 font-mono text-xs text-sn-label2 dark:bg-white/[0.07]"
              >
                {entry.cidr}
              </span>
            ))}
            <span className="text-xs text-sn-label3">
              {t("ip_access.protected_hint")}
            </span>
          </div>
        </div>
      ) : null}



      <RuleFormModal
        open={formOpen}
        preset={pendingRule}
        onClose={() => {
          setFormOpen(false);
          onPendingRuleHandled();
        }}
        onCreated={() => {
          setFormOpen(false);
          onPendingRuleHandled();
          onRulesChanged();
          void load(1, pageSize);
        }}
      />

      <RuleEditModal
        rule={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => {
          setEditTarget(null);
          onRulesChanged();
          void load(page, pageSize);
        }}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("ip_access.delete_rule_title", { cidr: deleteTarget?.cidr ?? "" })}
        description={t("ip_access.delete_rule_lead")}
        subject={
          deleteTarget ? (
            <span className="flex min-w-0 items-center justify-between gap-3">
              <span className="truncate font-mono">{deleteTarget.cidr}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-sn-label3">
                <span
                  className={`rounded-full px-2 py-0.5 font-medium ${
                    deleteTarget.effect === "deny"
                      ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {t(`ip_access.effect_${deleteTarget.effect}`)}
                </span>
                {t(`ip_access.source_${deleteTarget.source}`)}
              </span>
            </span>
          ) : null
        }
        consequences={
          deleteTarget
            ? [
                t("ip_access.delete_rule_consequence_default"),
                deleteTarget.effect === "deny"
                  ? t("ip_access.delete_rule_consequence_deny")
                  : t("ip_access.delete_rule_consequence_allow"),
              ]
            : []
        }
        confirmText={t("ip_access.delete_rule")}
        cancelText={t("common.cancel")}
        variant="danger"
        busy={busy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
