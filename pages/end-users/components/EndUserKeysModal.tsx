import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCan } from "@app/providers/useCan";
import { CalendarClock, Layers, Plus, QrCode, RefreshCw, RotateCw, Trash2 } from "@code-proxy/ui/icons";
import {
  effectiveQuotaLimits,
  endUsersApi,
  pricingOver,
  quotaMatrixChanges,
  quotaMatrixToPatch,
  type ApiKeyDailySpendingResetEvent,
  type EndUser,
  type EndUserAPIKey,
  type EndUserAPIKeyMutationBody,
  type QuotaResetPeriod,
} from "@code-proxy/api-client";
import {
  Button,
  ConfirmModal,
  Modal,
  SecretRevealModal,
  Tag,
  copyTextToClipboard,
  useAppearance,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import {
  PolicyBadges,
  QuotaGrantModal,
  QuotaUsageCell,
  RateTag,
  WithAddQuota,
  describeWindowParts,
  measureQuotaColumnWidths,
  resettableWindows,
  samePricing,
  type KeyPolicyValue,
  type ModelOption,
  type QuotaGrantTarget,
} from "@features/access-policy";
import {
  OwnedApiKeysTable,
  PeriodQuotaResetModal,
  SpendingResetHistoryModal,
  formatQuotaValidationError,
} from "@features/period-spending";
import { SubjectPortalAccessModal, type PortalSubject } from "@features/portal-access";
import { useOwnedKeys } from "../hooks/useOwnedKeys";
import { endUserLabel } from "../endUserForm";
import { EndUserKeyPolicyModal } from "./EndUserKeyPolicyModal";
import { KeyRateCell } from "./KeyRateCell";

/** section 是打开编辑器时直接翻到的那一段。 */
type EditorState = { mode: "create" } | { mode: "edit"; key: EndUserAPIKey; section?: string } | null;

const sameRules = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 管理某个账号名下的全部 Key：名称、暂停 / 恢复、复制、轮换、子额度与按模型规则、重置、删除。
 *
 * 以前这里嵌入整张 Key 管理页（还会为复制顺带下载整个租户的 Key 明文）；现在是只服务账号 Key
 * 的一张表，明文在点复制时按需取一把。顶部常驻账号的额度用量：Key 的子额度不能超过它。
 */
export function EndUserKeysModal({
  user,
  catalog,
  canWrite,
  canReveal,
  usageById,
  onViewKeyUsage,
  onConfigureKeyBilling,
  onAccountChanged,
  onClose,
}: {
  user: EndUser | null;
  catalog: readonly ModelOption[];
  canWrite: boolean;
  /** 能不能取 Key 的明文；不能时不给「复制」。 */
  canReveal: boolean;
  /** 后端能按 Key 编号查用量：不必为了看用量去取一次明文。 */
  usageById: boolean;
  /** 打开一把 Key 的用量统计（父组件持有用量弹窗）。`secret` 只在旧后端上有。 */
  onViewKeyUsage: (key: EndUserAPIKey, secret: string | null) => void;
  /** 可选：跳转到支付与收款页为单把 Key 配置付费套餐/收款码。 */
  onConfigureKeyBilling?: (key: EndUserAPIKey) => void;
  /** 加额度也会加到账号上：让列表重读这个账号。 */
  onAccountChanged?: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const can = useCan();
  const { settings: appearance } = useAppearance();
  const owned = useOwnedKeys(user?.id ?? null);
  const { keys, capabilities, loading, busyKeyId, setBusyKeyId, load, resolveSecret } = owned;
  const [editor, setEditor] = useState<EditorState>(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [rotateTarget, setRotateTarget] = useState<EndUserAPIKey | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EndUserAPIKey | null>(null);
  const [resetTarget, setResetTarget] = useState<EndUserAPIKey | null>(null);
  const [resetError, setResetError] = useState("");
  const [portalKey, setPortalKey] = useState<PortalSubject | null>(null);
  const [grantTarget, setGrantTarget] = useState<QuotaGrantTarget | null>(null);
  const edit = useCallback((key: EndUserAPIKey, section?: string) => {
    setServerError("");
    setEditor({ mode: "edit", key, section });
  }, []);
  const openPortalAccess = (key: EndUserAPIKey) =>
    setPortalKey({ kind: "key", id: key.id, name: key.name || t("api_keys_page.unnamed") });
  const [historyTarget, setHistoryTarget] = useState<EndUserAPIKey | null>(null);
  const [historyEvents, setHistoryEvents] = useState<ApiKeyDailySpendingResetEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const policyCaps = capabilities.accessPolicy;
  const billingRates = capabilities.billingRates;
  const userId = user?.id ?? "";
  // 加给一把 Key，它的账号也会跟着加，所以要能改账号才行。
  const canAddQuota = capabilities.quotaGrants && can("end_users.write") && canWrite;
  const grantKey = keys.find((key) => key.id === grantTarget?.id);
  const accountLimits = user ? effectiveQuotaLimits(user) : undefined;
  // Key 没设到的模型用账号的倍率：账号自己的盖过模板的。
  const accountPricing = useMemo(
    () => (user ? pricingOver(user.pricing, user["profile-pricing"]) : undefined),
    [user],
  );

  // 弹窗里这一列很窄：按最长的那条额度文字定宽，金额不会被截断。
  const quotaColumnSizing = useMemo(
    () =>
      measureQuotaColumnWidths(
        keys.map((key) => ({
          limits: key["quota-limits"],
          usage: key["quota-usage"]?.total,
          inFlight: key["quota-usage"]?.["in-flight"],
        })),
        t,
        appearance,
      ),
    [appearance, keys, t],
  );

  const showSecret = (plain: string | undefined) => {
    if (!plain) return;
    setSecret(plain);
    void copyTextToClipboard(plain).catch(() => undefined);
  };

  const keyColumns = useMemo<DataGridColumn<EndUserAPIKey>[]>(() => {
    const cols: DataGridColumn<EndUserAPIKey>[] = [];
    if (policyCaps) {
      cols.push({
        id: "rules",
        header: t("access_policy.col_model_policy"),
        width: 132,
        minWidth: 96,
        grow: 1,
        overflowTooltip: false,
        cell: (row) => <PolicyBadges rules={row["model-rules"]} usage={row["quota-usage"]} />,
      });
    }
    if (billingRates) {
      cols.push({
        id: "rate",
        header: t("billing_rate.section"),
        width: 96,
        minWidth: 88,
        overflowTooltip: false,
        cell: (row) => (
          <KeyRateCell apiKey={row} account={accountPricing} onEdit={canWrite ? () => edit(row, "pricing") : undefined} />
        ),
      });
    }
    if (onConfigureKeyBilling) {
      cols.push({
        id: "billing",
        header: t("billing_admin.key_billing_col"),
        width: 128,
        minWidth: 108,
        overflowTooltip: false,
        cell: (row) => {
          const expMs = row.expires_at ? new Date(row.expires_at).getTime() : Number.NaN;
          const hasExpiry = !Number.isNaN(expMs);
          const expired = hasExpiry && expMs <= Date.now();
          return (
            <div className="flex flex-col items-start gap-0.5">
              {hasExpiry ? (
                <Tag
                  size="compact"
                  tone={expired ? "bad" : "neutral"}
                  title={new Date(expMs).toLocaleString()}
                >
                  <CalendarClock size={12} aria-hidden="true" />
                  {expired
                    ? t("billing.expiry_expired")
                    : new Date(expMs).toLocaleDateString()}
                </Tag>
              ) : null}
              <Button
                size="xs"
                variant="ghost"
                className="-ml-1.5"
                onClick={() => {
                  onClose();
                  onConfigureKeyBilling(row);
                }}
              >
                <QrCode size={14} />
                {t("billing_admin.key_qr_shortcut")}
              </Button>
            </div>
          );
        },
      });
    }
    return cols;
  }, [accountPricing, billingRates, canWrite, edit, onClose, onConfigureKeyBilling, policyCaps, t]);

  const submitKey = async (value: KeyPolicyValue) => {
    if (!user || !editor) return;
    setSaving(true);
    setServerError("");
    try {
      const body: EndUserAPIKeyMutationBody = {};
      const previous = editor.mode === "edit" ? editor.key : null;
      if (!previous || value.name !== previous.name) body.name = value.name;
      if (policyCaps) {
        const limits = previous
          ? quotaMatrixChanges(value.limits, previous["quota-limits"])
          : quotaMatrixToPatch(value.limits);
        if (Object.keys(limits).length > 0) body["quota-limits"] = limits;
        if (!previous || !sameRules(value.rules, previous["model-rules"])) body["model-rules"] = value.rules;
        if (value.pricing && !samePricing(value.pricing, previous?.pricing)) body.pricing = value.pricing;
      } else {
        // 旧后端只认识美元四周期子额度。
        body["daily-spending-limit"] = value.limits.cost.day;
        body["period-spending-limits"] = {
          "5h": value.limits.cost["5h"],
          day: value.limits.cost.day,
          week: value.limits.cost.week,
          month: value.limits.cost.month,
        };
      }
      if (previous) {
        if (Object.keys(body).length > 0) await endUsersApi.updateKey(user.id, previous.id, body);
        notify({ type: "success", message: t("api_keys_page.updated_success") });
      } else {
        const created = await endUsersApi.createKey(user.id, body);
        showSecret(created.plaintext_key);
        notify({ type: "success", message: t("api_keys_page.created_success") });
      }
      setEditor(null);
      await load();
    } catch (err) {
      setServerError(formatQuotaValidationError(err, t));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (keyId: string, action: () => Promise<void>, failure: string) => {
    setBusyKeyId(keyId);
    try {
      await action();
    } catch (err) {
      notify({ type: "error", message: err instanceof Error ? err.message : failure });
    } finally {
      setBusyKeyId(null);
    }
  };

  const rotate = () => {
    const target = rotateTarget;
    if (!target) return;
    void runAction(
      target.id,
      async () => {
        const rotated = await endUsersApi.rotateKey(userId, target.id);
        setRotateTarget(null);
        showSecret(rotated.plaintext_key);
        notify({ type: "success", message: t("end_users.rotate_key_success") });
        await load();
      },
      t("api_keys_page.operation_failed"),
    );
  };

  const remove = () => {
    const target = deleteTarget;
    if (!target) return;
    void runAction(
      target.id,
      async () => {
        // 账号至少保留一把 Key 由后端在账号接口上保证。
        await endUsersApi.deleteKey(userId, target.id);
        setDeleteTarget(null);
        notify({ type: "success", message: t("api_keys_page.deleted_success") });
        await load();
      },
      t("api_keys_page.delete_failed"),
    );
  };

  const reset = (periods: QuotaResetPeriod[]) => {
    const target = resetTarget;
    if (!target || periods.length === 0) return;
    setResetError("");
    void runAction(
      target.id,
      async () => {
        try {
          await endUsersApi.resetKeyPeriodSpending(userId, target.id, periods);
        } catch (err) {
          setResetError(err instanceof Error ? err.message : t("api_keys_page.reset_period_spending_failed"));
          return;
        }
        setResetTarget(null);
        notify({ type: "success", message: t("api_keys_page.reset_period_spending_success") });
        await load();
      },
      t("api_keys_page.reset_period_spending_failed"),
    );
  };

  const openHistory = async (key: EndUserAPIKey) => {
    setHistoryTarget(key);
    setHistoryEvents([]);
    setHistoryLoading(true);
    try {
      const response = await endUsersApi.listKeyDailySpendingResetHistory(userId, key.id, 200);
      setHistoryEvents(Array.isArray(response?.items) ? response.items : []);
    } catch (err) {
      notify({ type: "error", message: err instanceof Error ? err.message : t("api_keys_page.reset_history_load_failed") });
      setHistoryTarget(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  const viewUsage = async (key: EndUserAPIKey) => {
    if (usageById) {
      onViewKeyUsage(key, null);
      return;
    }
    setBusyKeyId(key.id);
    try {
      const plain = await resolveSecret(key);
      if (plain) onViewKeyUsage(key, plain);
    } finally {
      setBusyKeyId(null);
    }
  };

  const resetWindows = resetTarget
    ? resettableWindows(resetTarget["quota-limits"], resetTarget["model-rules"], resetTarget["quota-usage"])
    : [];
  const editing = editor?.mode === "edit" ? editor.key : null;

  return (
    <>
      <Modal
        open={Boolean(user)}
        onClose={onClose}
        title={user ? t("end_users.manage_keys_title_for", { name: endUserLabel(user) }) : t("end_users.manage_keys")}
        description={t("access_policy.keys_ceiling_hint")}
        size="xl"
        bodyHeightClassName="h-[min(42rem,calc(100dvh-12rem))]"
        bodyOverflowClassName="overflow-hidden"
        bodyClassName="!p-0"
        // 这里只是列表，改动都在里层弹窗里各自保存；点遮罩直接关闭。
        dirty={false}
      >
        <div className="flex h-full min-h-0 flex-col gap-3 px-5 pb-5 pt-2">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {accountLimits ? (
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="shrink-0 text-xs font-medium text-sn-label3">
                  {t("access_policy.account_ceiling")}
                </span>
                <RateTag pricing={accountPricing} />
                <QuotaUsageCell
                  limits={accountLimits}
                  usage={user?.["quota-usage"]?.total}
                  inFlight={user?.["quota-usage"]?.["in-flight"]}
                  max={4}
                  className="min-w-0 flex-1 sm:grid-cols-4"
                />
              </div>
            ) : (
              <div className="flex-1" />
            )}
            <div className="flex shrink-0 items-center gap-2">
              {canAddQuota && user ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setGrantTarget({ kind: "account", id: user.id, name: endUserLabel(user) })}
                >
                  {t("quota_grant.action_account")}
                </Button>
              ) : null}
              <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                {t("api_keys_page.refresh")}
              </Button>
              {canWrite ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setServerError("");
                    setEditor({ mode: "create" });
                  }}
                >
                  <Plus size={14} />
                  {t("api_keys_page.create_key")}
                </Button>
              ) : null}
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            {/* 标准 Satin 圆角细边表格框 + fitColumns：首末列保留 16px 呼吸留白，弹窗宽度内完整呈现零横滚。 */}
            <OwnedApiKeysTable
              t={t}
              id="end-user-owned-keys"
              fill
              frame
              fitColumns
              keys={keys}
              busyKeyId={busyKeyId}
              busy={saving}
              loading={loading}
              // 紧凑布局：密钥、状态并进名称格，弹窗宽度内放得下全部列，不用横向滚动。
              compact
              quotaLabel={policyCaps ? t("access_policy.col_quota") : undefined}
              canDelete={() => keys.length > 1}
              renderNameTag={(row) => (
                <>
                  {row.template_name ? (
                    <Tag size="compact" title={t("key_templates.follows_user", { name: row.template_name })}>
                      <Layers size={12} aria-hidden="true" />
                      <span className="max-w-32 truncate">{row.template_name}</span>
                    </Tag>
                  ) : null}
                </>
              )}
              copyOnDemand
              renderQuota={
                policyCaps
                  ? (row) => (
                      <WithAddQuota
                        onAdd={
                          canAddQuota
                            ? () =>
                                setGrantTarget({
                                  kind: "key",
                                  id: row.id,
                                  name: row.name || t("api_keys_page.unnamed"),
                                })
                            : undefined
                        }
                      >
                        <QuotaUsageCell
                          limits={row["quota-limits"]}
                          usage={row["quota-usage"]?.total}
                          inFlight={row["quota-usage"]?.["in-flight"]}
                          adaptiveColumns
                          columnSizing={quotaColumnSizing}
                        />
                      </WithAddQuota>
                    )
                  : undefined
              }
              canResetQuota={
                policyCaps ? (row) => resettableWindows(row["quota-limits"], row["model-rules"]).length > 0 : undefined
              }
              extraColumns={keyColumns}
              actions={{
                onViewUsage: (key) => void viewUsage(key),
                ...(canReveal ? { onCopy: (key: EndUserAPIKey) => void owned.copy(key) } : {}),
                ...(canWrite
                  ? {
                      onToggleDisabled: (key: EndUserAPIKey) => void owned.toggleDisabled(key),
                      onRotate: setRotateTarget,
                      onEdit: (key: EndUserAPIKey) => edit(key),
                      ...(billingRates
                        ? { onEditPricing: (key: EndUserAPIKey) => edit(key, "pricing") }
                        : {}),
                      onResetPeriodSpending: (key: EndUserAPIKey) => {
                        setResetError("");
                        setResetTarget(key);
                      },
                      onDelete: setDeleteTarget,
                    }
                  : {}),
                onViewResetHistory: (key) => void openHistory(key),
                ...(capabilities.portalSubjects ? { onPortalAccess: openPortalAccess } : {}),
              }}
            />
          </div>
        </div>
      </Modal>

      {user ? (
        <EndUserKeyPolicyModal
          open={editor !== null}
          mode={editor?.mode ?? "create"}
          keyId={editing?.id}
          initialSection={editor?.mode === "edit" ? editor.section : undefined}
          // 外层弹窗已写明账号：编辑时只标出是哪把 Key，新建时标出 Key 建在哪个账号下。
          subtitle={editing ? editing.name || t("api_keys_page.unnamed") : endUserLabel(user)}
          initial={
            editing
              ? {
                  name: editing.name,
                  limits: editing["quota-limits"],
                  rules: editing["model-rules"],
                  pricing: editing.pricing,
                }
              : undefined
          }
          limitsNote={
            editing?.template_name ? t("key_templates.admin_note", { name: editing.template_name }) : undefined
          }
          ceiling={effectiveQuotaLimits(user)}
          pricingBase={
            billingRates ? { label: t("billing_rate.source_account"), pricing: accountPricing } : undefined
          }
          allowedModels={user["allowed-models"]}
          capabilities={{ accessPolicy: policyCaps, modelFallback: capabilities.modelFallback }}
          catalog={catalog}
          usage={editing?.["quota-usage"]}
          existingNames={keys.filter((key) => key.id !== editing?.id).map((key) => key.name)}
          saving={saving}
          serverError={serverError}
          onOpenPortalAccess={editing && capabilities.portalSubjects ? () => openPortalAccess(editing) : undefined}
          onSubmit={(value) => void submitKey(value)}
          onClose={() => setEditor(null)}
        />
      ) : null}

      <ConfirmModal
        open={rotateTarget !== null}
        onClose={() => setRotateTarget(null)}
        title={t("end_users.rotate_key_title")}
        description={t("end_users.rotate_key_desc")}
        // 轮换换的是凭证、Key 本身还在：琥珀色 + 轮换图标，不用删除的红色。
        variant="warning"
        icon={<RotateCw />}
        subject={rotateTarget ? <span className="font-medium">{rotateTarget.name || t("api_keys_page.unnamed")}</span> : null}
        confirmText={t("end_users.rotate_key")}
        busy={busyKeyId === rotateTarget?.id}
        onConfirm={rotate}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t("api_keys_page.delete_key_title")}
        description={t("api_keys_page.delete_lead")}
        icon={<Trash2 />}
        subject={
          deleteTarget ? (
            <span className="flex min-w-0 items-center justify-between gap-3">
              <span className="truncate font-medium">{deleteTarget.name || t("api_keys_page.unnamed")}</span>
              <code className="shrink-0 font-mono text-xs text-sn-label3">{deleteTarget.key_masked}</code>
            </span>
          ) : null
        }
        consequences={[t("api_keys_page.delete_consequence_clients")]}
        confirmText={t("api_keys_page.confirm_delete_btn")}
        busy={busyKeyId === deleteTarget?.id}
        onConfirm={remove}
      />

      <PeriodQuotaResetModal
        open={resetTarget !== null}
        scope="key"
        subjectName={resetTarget?.name?.trim() || t("api_keys_page.unnamed")}
        configuredLimits={resetTarget?.["period-spending-limits"]}
        periodSpendingItems={resetTarget?.["period-spending"]}
        windows={
          policyCaps
            ? resetWindows.map((item) => ({ period: item.window, description: describeWindowParts(t, item.parts) }))
            : undefined
        }
        busy={busyKeyId === resetTarget?.id}
        error={resetError}
        onClose={() => setResetTarget(null)}
        onConfirm={reset}
      />

      <SpendingResetHistoryModal
        open={historyTarget !== null}
        onClose={() => setHistoryTarget(null)}
        namespace="api_keys_page"
        title={t("api_keys_page.reset_history_title", { name: historyTarget?.name || t("api_keys_page.unnamed") })}
        description={t("api_keys_page.reset_history_desc", { key: historyTarget?.key_masked ?? "" })}
        loading={historyLoading}
        events={historyEvents}
      />

      <SubjectPortalAccessModal subject={portalKey} can={can} onClose={() => setPortalKey(null)} />
      <QuotaGrantModal
        target={grantTarget}
        onClose={() => setGrantTarget(null)}
        onGranted={() => void Promise.all([load(), onAccountChanged?.()])}
        onReset={
          grantKey
            ? () => {
                setGrantTarget(null);
                setResetError("");
                setResetTarget(grantKey);
              }
            : undefined
        }
      />

      <SecretRevealModal
        open={Boolean(secret)}
        onClose={() => setSecret(null)}
        title={t("end_users.copy_secret")}
        secret={secret ?? ""}
        secretLabel={t("api_keys_page.form_key_label")}
        warning={t("end_users.copy_secret_hint")}
      />
    </>
  );
}
