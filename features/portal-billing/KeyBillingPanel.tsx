import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { formatUsd } from "@code-proxy/domain";
import {
  apiKeyBillingApi,
  type APIKeyBillingOverview,
  type BillingOrder,
  type PortalBillingPlan,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  Card,
  DataGrid,
  EmptyState,
  GRID_WIDTH,
  GridRowActions,
  NumberFlow,
  SkeletonSection,
  cn,
  gridRowActionsColumn,
  surface,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import { formatExpiryRemaining, formatYuan, orderStatusMeta } from "./billingFormat";
import { CheckoutQrModal } from "./CheckoutQrModal";
import { PlanPickerPanel } from "./PlanPickerPanel";

export function KeyBillingPanel({
  apiKey,
  initialOverview,
  onOverviewUpdated,
  onOrderFulfilled,
  ref,
}: {
  apiKey: string;
  initialOverview?: APIKeyBillingOverview | null;
  onOverviewUpdated?: (overview: APIKeyBillingOverview) => void;
  onOrderFulfilled?: () => void;
  ref?: Ref<{ refresh: () => Promise<boolean> }>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [overview, setOverview] = useState<APIKeyBillingOverview | null>(initialOverview ?? null);
  const [orders, setOrders] = useState<BillingOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeOrder, setActiveOrder] = useState<BillingOrder | null>(null);

  useEffect(() => {
    if (initialOverview) setOverview(initialOverview);
  }, [initialOverview]);

  /** quiet：下拉刷新用。读不到就留着眼前的内容，由调用方去说；返回读成没有。 */
  const loadAll = useCallback(async (quiet = false): Promise<boolean> => {
    const trimmed = apiKey.trim();
    if (!trimmed) return false;
    if (!quiet) {
      setLoading(true);
      setError("");
    }
    try {
      const [ov, ordRes] = await Promise.all([
        apiKeyBillingApi.overview(trimmed),
        apiKeyBillingApi.listOrders(trimmed, { page: 1, size: 30 }),
      ]);
      setOverview(ov);
      setOrders(ordRes.items ?? []);
      onOverviewUpdated?.(ov);
      setError("");
      return true;
    } catch (err) {
      if (!quiet) setError(err instanceof Error ? err.message : t("billing.load_failed"));
      return false;
    } finally {
      setLoading(false);
    }
  }, [apiKey, onOverviewUpdated, t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);
  useImperativeHandle(ref, () => ({ refresh: () => loadAll(true) }), [loadAll]);

  const handleCheckout = async (payload: {
    plan: PortalBillingPlan;
    channel: "wechat" | "alipay";
    customAmountCents?: number;
  }) => {
    setSubmitting(true);
    try {
      const created = await apiKeyBillingApi.createOrder(apiKey.trim(), {
        plan_id: payload.plan.id,
        pay_channel: payload.channel,
        ...(payload.customAmountCents ? { custom_amount_cents: payload.customAmountCents } : {}),
      });
      setActiveOrder(created);
      void apiKeyBillingApi
        .listOrders(apiKey.trim(), { page: 1, size: 30 })
        .then((r) => setOrders(r.items ?? []));
    } catch (err) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("billing.create_order_failed"),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const orderColumns = useMemo<DataGridColumn<BillingOrder>[]>(
    () => [
      {
        id: "paid_at",
        header: t("billing.col_time"),
        sortable: true,
        sortFirst: "desc",
        sortValue: (order) => new Date(order.paid_at || order.created_at).getTime(),
        width: 156,
        minWidth: 132,
        cell: (order) => (
          <span className="font-mono text-xs tabular-nums text-sn-label3">
            {new Date(order.paid_at || order.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        id: "plan_name",
        header: t("billing.col_plan"),
        width: 210,
        minWidth: 140,
        grow: 1.5,
        skeleton: "two-line",
        cell: (order) => (
          <div className="min-w-0 py-1">
            <div className="truncate font-medium text-sn-label">{order.plan_name}</div>
            {order.fulfillment_summary ? (
              <div className="truncate text-2xs text-sn-label3">{order.fulfillment_summary}</div>
            ) : null}
          </div>
        ),
      },
      {
        id: "order_no",
        header: t("billing.col_order_no", { defaultValue: "订单号" }),
        width: 184,
        minWidth: 132,
        grow: 1,
        cell: (order) => (
          <span className="truncate font-mono text-xs text-sn-label3">{order.order_no}</span>
        ),
      },
      {
        id: "amount_cents",
        header: t("billing.col_amount"),
        align: "end",
        sortable: true,
        sortValue: (order) => order.amount_cents,
        width: 100,
        minWidth: 84,
        cell: (order) => (
          <span className="font-mono font-semibold tabular-nums text-sn-label">
            {formatYuan(order.amount_cents)}
          </span>
        ),
      },
      {
        id: "status",
        header: t("billing.col_status"),
        align: "center",
        width: GRID_WIDTH.status,
        minWidth: 80,
        cell: (order) => {
          const status = orderStatusMeta(order.status, t);
          return (
            <span className={`sn-tag sn-sm ${status.tagTone}`}>
              <i />
              {status.label}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: t("common.actions", { defaultValue: "操作" }),
        ...gridRowActionsColumn(1),
        cell: (order) => (
          <GridRowActions
            maxInline={1}
            actions={[
              {
                key: "pay",
                label: t("billing.continue_pay"),
                icon: <Icon name="scan" size={16} />,
                unavailable: !(order.status === "pending" && (order.qrcode_url || order.pay_url)),
                onClick: () => setActiveOrder(order),
              },
            ]}
          />
        ),
      },
    ],
    [t],
  );

  if (loading && !overview) {
    return <SkeletonSection rows={4} label={t("common.loading")} />;
  }

  if (error && !overview) {
    return (
      <Callout
        tone="danger"
        title={t("billing.load_failed")}
        actions={
          <Button size="sm" variant="secondary" onClick={() => void loadAll()}>
            {t("common.retry")}
          </Button>
        }
      >
        {error}
      </Callout>
    );
  }

  if (!overview || (!overview.enabled && !overview.has_billing_info)) {
    return (
      <Card>
        <EmptyState
          fill
          scene="wallet"
          title={t("billing.portal_unavailable_title")}
          description={t("billing.portal_unavailable_desc")}
        />
      </Card>
    );
  }

  const target = overview.target;
  const expiry = formatExpiryRemaining(target.expires_at, t);
  const remainingUsd = Math.max(0, target.lifetime_limit_usd - target.lifetime_used_usd);

  return (
    <div className="space-y-5">
      <div className={`${surface({ tone: "card", radius: "2xl" })} space-y-3 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 items-center text-[var(--sn-label2)]">
              <Icon name="key-round" size={20} />
            </span>
            <div>
              <div className="text-xs text-[var(--sn-label3)]">{t("billing.current_target_label")}</div>
              <div className="text-sm font-semibold text-[var(--sn-label)]">
                {target.label}
                {target.key_masked ? (
                  <span className="ml-2 font-mono text-xs font-normal text-[var(--sn-label3)]">
                    {target.key_masked}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="space-y-0.5">
              <div className="text-[var(--sn-label3)]">{t("billing.subscription_expiry_label")}</div>
              <div
                className={cn(
                  "inline-flex items-center gap-1.5 font-medium",
                  expiry?.expired
                    ? "text-[var(--sn-danger)]"
                    : expiry?.soon
                      ? "text-[var(--sn-warning)]"
                      : "text-[var(--sn-label)]",
                )}
                title={target.expires_at ? new Date(target.expires_at).toLocaleString() : undefined}
              >
                <Icon name="calendar" size={14} />
                <span>
                  {target.expires_at
                    ? `${new Date(target.expires_at).toLocaleString()} (${expiry?.text ?? ""})`
                    : t("billing.no_expiry_limit")}
                </span>
              </div>
            </div>
            {target.balance_hidden ? null : (
              <div className="space-y-0.5">
                <div className="text-[var(--sn-label3)]">{t("billing.lifetime_quota_label")}</div>
                <div className="font-mono font-semibold tabular-nums text-[var(--sn-label)]">
                  {target.lifetime_limit_usd > 0 ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <NumberFlow value={remainingUsd} format={(v) => formatUsd(v)} />
                      <span>/</span>
                      <NumberFlow
                        value={target.lifetime_limit_usd}
                        format={(v) => formatUsd(v)}
                      />
                    </span>
                  ) : (
                    t("billing.unlimited_quota")
                  )}
                </div>
              </div>
            )}
            <Button size="sm" variant="secondary" data-refresh="" onClick={() => void loadAll()} disabled={loading}>
              <Icon name="refresh-cw" size={14} className={loading ? "animate-spin" : ""} />
              {t("common.refresh")}
            </Button>
          </div>
        </div>

        {target.note ? (
          <div className="flex items-center gap-2 border-t border-[var(--sn-line)] pt-3 text-xs text-[var(--sn-label3)]">
            <Icon name="info" size={14} className="shrink-0" />
            <span>{target.note}</span>
          </div>
        ) : null}
      </div>

      {overview.enabled && target.plans.length > 0 ? (
        <PlanPickerPanel
          target={target}
          channels={overview.channels}
          submitting={submitting}
          onCheckout={(payload) => void handleCheckout(payload)}
        />
      ) : null}

      <Card title={t("billing.key_orders_title")}>
        <DataGrid<BillingOrder>
          frame={false}
          fitColumns
          resizable={false}
          columnReorder={false}
          rowKey={(order) => order.id}
          label={t("billing.key_orders_title")}
          columns={orderColumns}
          rows={orders}
          empty={{
            scene: "wallet",
            title: t("billing.no_orders_title"),
            description: t("billing.no_orders_desc"),
          }}
        />
      </Card>

      <CheckoutQrModal
        order={activeOrder}
        pollOrder={(orderNo, sync) => apiKeyBillingApi.getOrder(apiKey.trim(), orderNo, sync)}
        onPaid={() => {
          notify({ type: "success", message: t("billing.pay_success_toast") });
          void loadAll();
          onOrderFulfilled?.();
        }}
        onClose={() => setActiveOrder(null)}
      />
    </div>
  );
}
