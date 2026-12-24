import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import {
  billingAdminApi,
  type BillingManualExtendMode,
  type BillingOrder,
  type BillingOrderListResult,
  type BillingPlan,
  type BillingTargetKind,
} from "@code-proxy/api-client";
import { formatCentsInput, formatInteger } from "@code-proxy/domain";
import {
  Button,
  DataGrid,
  DataGridPagination,
  DateTimePicker,
  FormField,
  GRID_WIDTH,
  GridRowActions,
  GridSearchInput,
  Modal,
  NumberFlow,
  SearchableSelect,
  Select,
  StatusTag,
  TextInput,
  gridRowActionsColumn,
  useToast,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { formatYuan, orderStatusMeta } from "@features/portal-billing";
import { BillingTargetSelect } from "./BillingTargetSelect";

const MANUAL_ORDER_FORM_ID = "billing-manual-order-form";

function formatOrderTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function toStatusTagTone(tagTone: string): StatusTagTone {
  switch (tagTone) {
    case "sn-ok":
      return "ok";
    case "sn-warn":
      return "warn";
    case "sn-bad":
      return "bad";
    case "sn-need":
      return "need";
    case "sn-run":
      return "run";
    default:
      return "neutral";
  }
}

export function OrdersTab({
  plans,
  canWrite,
  onOrderMutated,
}: {
  plans: BillingPlan[];
  canWrite: boolean;
  onOrderMutated: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [data, setData] = useState<BillingOrderListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busyOrderNo, setBusyOrderNo] = useState<string | null>(null);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualKind, setManualKind] = useState<BillingTargetKind>("api_key");
  const [manualTargetId, setManualTargetId] = useState("");
  const [manualPlanId, setManualPlanId] = useState("");
  const [manualYuan, setManualYuan] = useState("");
  const [manualPaidAtLocal, setManualPaidAtLocal] = useState("");
  const [manualDurationDays, setManualDurationDays] = useState("");
  const [manualExtendMode, setManualExtendMode] = useState<BillingManualExtendMode>("extend_current");
  const [manualNote, setManualNote] = useState("");
  const [creatingManual, setCreatingManual] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await billingAdminApi.listOrders({
        status: statusFilter,
        search: search.trim() || undefined,
        page,
        size: 20,
      });
      setData(res);
    } catch (err) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("billing.load_failed"),
      });
    } finally {
      setLoading(false);
    }
  }, [notify, page, search, statusFilter, t]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openManualModal = () => {
    const firstPlan = plans[0];
    setManualKind("api_key");
    setManualTargetId("");
    setManualPlanId(firstPlan?.id ?? "");
    setManualYuan(firstPlan ? formatCentsInput(firstPlan.price_cents) : "");
    setManualPaidAtLocal("");
    setManualDurationDays(
      firstPlan?.kind === "subscription" && firstPlan.duration_days > 0
        ? String(firstPlan.duration_days)
        : "",
    );
    setManualExtendMode("extend_current");
    setManualNote("");
    setManualOpen(true);
  };

  const handleSync = useCallback(
    async (order: BillingOrder) => {
      setBusyOrderNo(order.order_no);
      try {
        const updated = await billingAdminApi.syncOrder(order.order_no);
        notify({
          type: updated.status === "fulfilled" ? "success" : "info",
          message:
            updated.status === "fulfilled"
              ? t("billing_admin.order_synced_fulfilled")
              : t("billing_admin.order_synced_unchanged"),
        });
        await Promise.all([loadOrders(), onOrderMutated()]);
      } catch (err) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("billing_admin.order_action_failed"),
        });
      } finally {
        setBusyOrderNo(null);
      }
    },
    [loadOrders, notify, onOrderMutated, t],
  );

  const handleFulfill = useCallback(
    async (order: BillingOrder) => {
      setBusyOrderNo(order.order_no);
      try {
        await billingAdminApi.fulfillOrder(order.order_no);
        notify({ type: "success", message: t("billing_admin.order_fulfilled_toast") });
        await Promise.all([loadOrders(), onOrderMutated()]);
      } catch (err) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("billing_admin.order_action_failed"),
        });
      } finally {
        setBusyOrderNo(null);
      }
    },
    [loadOrders, notify, onOrderMutated, t],
  );

  const submitManual = async () => {
    if (!manualTargetId || !manualPlanId || creatingManual) return;
    setCreatingManual(true);
    try {
      const cents = Math.max(0, Math.round((Number.parseFloat(manualYuan) || 0) * 100));
      const days = Number.parseInt(manualDurationDays, 10);
      const paidAtIso = manualPaidAtLocal ? new Date(manualPaidAtLocal).toISOString() : undefined;
      await billingAdminApi.createManualOrder({
        target_kind: manualKind,
        target_id: manualTargetId,
        plan_id: manualPlanId,
        amount_cents: cents,
        custom_amount_cents: cents,
        ...(paidAtIso ? { paid_at: paidAtIso } : {}),
        ...(Number.isFinite(days) && days > 0 ? { duration_days: days } : {}),
        extend_mode: manualExtendMode,
        note: manualNote.trim(),
      });
      setManualOpen(false);
      notify({ type: "success", message: t("billing_admin.manual_order_created") });
      await Promise.all([loadOrders(), onOrderMutated()]);
    } catch (err) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("billing_admin.order_action_failed"),
      });
    } finally {
      setCreatingManual(false);
    }
  };

  const summary = data?.summary;
  const items = data?.items ?? [];
  const totalOrders = data?.total ?? 0;

  const orderColumns = useMemo<DataGridColumn<BillingOrder>[]>(() => {
    const columns: DataGridColumn<BillingOrder>[] = [
      {
        id: "order_no",
        header: t("billing_admin.col_order_no"),
        pin: "start",
        width: 204,
        minWidth: 156,
        grow: 1.1,
        skeleton: "two-line",
        overflowTooltip: (o) =>
          o.provider_order_id ? `${o.order_no} / ${o.provider_order_id}` : o.order_no,
        cell: (o) => (
          <div className="min-w-0 py-1">
            <div className="truncate font-mono text-xs font-medium text-sn-label">{o.order_no}</div>
            {o.provider_order_id ? (
              <div className="truncate font-mono text-2xs text-sn-label3">{o.provider_order_id}</div>
            ) : null}
          </div>
        ),
      },
      {
        id: "target_label",
        header: t("billing.col_target"),
        width: 164,
        minWidth: 112,
        grow: 1,
        cell: (o) => <span className="min-w-0 truncate font-medium text-sn-label">{o.target_label}</span>,
      },
      {
        id: "plan_name",
        header: t("billing.col_plan"),
        width: 204,
        minWidth: 136,
        grow: 1.4,
        skeleton: "two-line",
        overflowTooltip: (o) => o.fulfillment_summary || o.fulfillment_error || o.plan_name,
        cell: (o) => (
          <div className="min-w-0 py-1">
            <div className="truncate text-sn-label">{o.plan_name}</div>
            {o.fulfillment_summary ? (
              <div className="truncate text-2xs text-sn-success">{o.fulfillment_summary}</div>
            ) : o.fulfillment_error ? (
              <div className="truncate text-2xs text-sn-danger">{o.fulfillment_error}</div>
            ) : null}
          </div>
        ),
      },
      {
        id: "pay_channel",
        header: t("billing_admin.col_channel"),
        width: 92,
        minWidth: 80,
        cell: (o) => (
          <span className="truncate text-sn-label2">
            {o.pay_channel === "wechat"
              ? t("billing.channel_wechat")
              : o.pay_channel === "alipay"
                ? t("billing.channel_alipay")
                : t("billing_admin.channel_manual")}
          </span>
        ),
      },
      {
        id: "amount_cents",
        header: t("billing.col_amount"),
        align: "end",
        sortable: true,
        sortValue: (o) => o.amount_cents,
        width: 100,
        minWidth: 84,
        cell: (o) => (
          <span className="font-mono font-semibold tabular-nums text-sn-label">
            {formatYuan(o.amount_cents)}
          </span>
        ),
      },
      {
        id: "status",
        header: t("billing.col_status"),
        align: "center",
        width: GRID_WIDTH.status,
        minWidth: 80,
        skeleton: "pill",
        cell: (o) => {
          const status = orderStatusMeta(o.status, t);
          return <StatusTag tone={toStatusTagTone(status.tagTone)}>{status.label}</StatusTag>;
        },
      },
      {
        id: "paid_at",
        header: t("billing.col_time"),
        align: "end",
        sortable: true,
        sortFirst: "desc",
        sortValue: (o) => new Date(o.paid_at || o.created_at).getTime(),
        width: 176,
        minWidth: 168,
        cell: (o) => (
          <span className="whitespace-nowrap font-mono text-xs tabular-nums text-sn-label3">
            {formatOrderTime(o.paid_at || o.created_at)}
          </span>
        ),
      },
    ];

    if (canWrite) {
      columns.push({
        id: "actions",
        header: t("common.actions", { defaultValue: "操作" }),
        ...gridRowActionsColumn(2),
        cell: (o) => {
          const busy = busyOrderNo === o.order_no;
          const actionable = o.status !== "fulfilled" && o.status !== "closed";
          return (
            <GridRowActions
              maxInline={2}
              actions={[
                {
                  key: "sync",
                  label: t("billing_admin.sync_order"),
                  icon: <Icon name="refresh-cw" size={16} className={busy ? "animate-spin" : ""} />,
                  disabled: busy,
                  unavailable: !actionable || o.provider !== "xunhupay",
                  onClick: () => void handleSync(o),
                },
                {
                  key: "fulfill",
                  label: t("billing_admin.manual_fulfill"),
                  icon: <Icon name="circle-check" size={16} />,
                  disabled: busy,
                  unavailable: !actionable,
                  onClick: () => void handleFulfill(o),
                },
              ]}
            />
          );
        },
      });
    }

    return columns;
  }, [busyOrderNo, canWrite, handleFulfill, handleSync, t]);

  const selectedPlan = plans.find((p) => p.id === manualPlanId);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sn-label3">
          <span className="inline-flex items-center gap-1.5">
            <span>{t("billing_admin.kpi_today_revenue")}</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-sn-label">
              {summary ? (
                <NumberFlow value={summary.today_amount_cents} format={formatYuan} />
              ) : (
                <span className="text-sn-label3">—</span>
              )}
            </span>
          </span>
          <span aria-hidden="true" className="text-sn-label-off">|</span>
          <span className="inline-flex items-center gap-1.5">
            <span>{t("billing_admin.kpi_month_revenue")}</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-sn-label">
              {summary ? (
                <NumberFlow value={summary.month_amount_cents} format={formatYuan} />
              ) : (
                <span className="text-sn-label3">—</span>
              )}
            </span>
          </span>
          <span aria-hidden="true" className="text-sn-label-off">|</span>
          <span className="inline-flex items-center gap-1.5">
            <span>{t("billing_admin.kpi_paid_orders")}</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-sn-label">
              {summary ? (
                <NumberFlow
                  value={summary.paid_count}
                  format={(v) => formatInteger(v)}
                />
              ) : (
                <span className="text-sn-label3">—</span>
              )}
            </span>
          </span>
          <span aria-hidden="true" className="text-sn-label-off">|</span>
          <span className="inline-flex items-center gap-1.5">
            <span>{t("billing_admin.kpi_pending_orders")}</span>
            <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-sn-label">
              {summary ? (
                <>
                  <NumberFlow
                    value={summary.pending_count}
                    format={(v) => formatInteger(v)}
                  />
                  <span className="text-sn-label3">/</span>
                  <NumberFlow
                    value={summary.failed_count}
                    format={(v) => formatInteger(v)}
                  />
                </>
              ) : (
                <span className="text-sn-label3">—</span>
              )}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GridSearchInput
            className="w-48"
            value={search}
            placeholder={t("billing_admin.order_search_placeholder")}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
          <div className="w-28">
            <Select
              size="default"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { value: "all", label: t("billing_admin.filter_all_status") },
                { value: "fulfilled", label: t("billing.order_status.fulfilled") },
                { value: "pending", label: t("billing.order_status.pending") },
                { value: "failed", label: t("billing.order_status.failed") },
                { value: "expired", label: t("billing.order_status.expired") },
              ]}
            />
          </div>
          <Button size="md" variant="secondary" onClick={() => void loadOrders()} disabled={loading}>
            <Icon name="refresh-cw" size={14} className={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </Button>
          {canWrite ? (
            <Button
              size="md"
              variant="primary"
              onClick={openManualModal}
              disabled={plans.length === 0}
            >
              <Icon name="plus" size={14} />
              {t("billing_admin.record_manual_order")}
            </Button>
          ) : null}
        </div>
      </div>

      <DataGrid<BillingOrder>
        id="billing-orders"
        fill
        fitColumns
        label={t("billing_admin.tab_orders")}
        loading={loading && items.length === 0}
        columns={orderColumns}
        rows={items}
        rowKey={(o) => o.id}
        empty={{
          scene: "inbox",
          title: t("billing.no_orders_title"),
          description: t("billing_admin.no_orders_desc"),
        }}
        footer={
          totalOrders > 0 ? (
            <DataGridPagination
              page={page}
              pageSize={20}
              total={totalOrders}
              pending={loading && !data}
              onPageChange={setPage}
            />
          ) : undefined
        }
      />

      <Modal
        open={manualOpen}
        title={t("billing_admin.record_manual_order")}
        description={t("billing_admin.manual_order_desc")}
        size="md"
        onClose={() => setManualOpen(false)}
        onSubmitShortcut={() => void submitManual()}
        footer={
          <>
            <Button variant="secondary" onClick={() => setManualOpen(false)} disabled={creatingManual}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              form={MANUAL_ORDER_FORM_ID}
              variant="primary"
              loading={creatingManual}
              disabled={!manualTargetId || !manualPlanId}
            >
              {t("billing_admin.confirm_manual_order")}
            </Button>
          </>
        }
      >
        <form
          id={MANUAL_ORDER_FORM_ID}
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submitManual();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            <FormField label={t("billing_admin.target_kind_label")}>
              <Select
                value={manualKind}
                onChange={(v) => {
                  const next = v as BillingTargetKind;
                  setManualKind(next);
                  setManualTargetId("");
                }}
                options={[
                  { value: "api_key", label: t("billing_admin.target_kind.api_key") },
                  { value: "end_user", label: t("billing_admin.target_kind.end_user") },
                ]}
              />
            </FormField>
            <FormField label={t("billing_admin.manual_plan_label")} required>
              <SearchableSelect
                fullWidth
                value={manualPlanId}
                onChange={(pid) => {
                  setManualPlanId(pid);
                  const found = plans.find((p) => p.id === pid);
                  if (found) {
                    setManualYuan(formatCentsInput(found.price_cents));
                    setManualDurationDays(
                      found.kind === "subscription" && found.duration_days > 0
                        ? String(found.duration_days)
                        : "",
                    );
                  }
                }}
                searchPlaceholder={t("billing_admin.plan_search_placeholder", {
                  defaultValue: "搜索套餐名称…",
                })}
                options={plans.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.kind === "custom_quota" ? t("billing.custom_price_label") : formatYuan(p.price_cents)})`,
                }))}
              />
            </FormField>
          </div>

          <FormField label={t("billing_admin.target_select_label")} required>
            <BillingTargetSelect
              kind={manualKind}
              value={manualTargetId}
              onChange={setManualTargetId}
              active={manualOpen}
              autoSelectFirst
              aria-label={t("billing_admin.target_select_label")}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={t("billing_admin.manual_amount_label")}
              description={t("billing_admin.manual_amount_desc")}
            >
              <TextInput
                type="number"
                step="0.01"
                min="0"
                value={manualYuan}
                onChange={(e) => setManualYuan(e.target.value)}
              />
            </FormField>
            <FormField
              label={t("billing_admin.manual_paid_at_label")}
              optional
              description={t("billing_admin.manual_paid_at_desc")}
            >
              <DateTimePicker
                value={manualPaidAtLocal}
                onChange={setManualPaidAtLocal}
                aria-label={t("billing_admin.manual_paid_at_label")}
              />
            </FormField>
          </div>

          {selectedPlan?.kind === "subscription" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={t("billing_admin.manual_duration_days_label")}
                description={t("billing_admin.manual_duration_days_desc")}
              >
                <TextInput
                  type="number"
                  min="1"
                  max="3650"
                  value={manualDurationDays}
                  onChange={(e) => setManualDurationDays(e.target.value)}
                />
              </FormField>
              <FormField label={t("billing_admin.manual_extend_mode_label")}>
                <Select
                  value={manualExtendMode}
                  onChange={(v) => setManualExtendMode(v as BillingManualExtendMode)}
                  options={[
                    { value: "extend_current", label: t("billing_admin.extend_mode.extend_current") },
                    { value: "from_paid_at", label: t("billing_admin.extend_mode.from_paid_at") },
                    { value: "record_only", label: t("billing_admin.extend_mode.record_only") },
                  ]}
                />
              </FormField>
            </div>
          ) : null}

          <FormField label={t("billing_admin.manual_note_label")} optional>
            <TextInput
              value={manualNote}
              placeholder={t("billing_admin.manual_note_placeholder")}
              onChange={(e) => setManualNote(e.target.value)}
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
