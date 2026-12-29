import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { formatUsd } from "@code-proxy/domain";
import {
  portalBillingApi,
  type BillingOrder,
  type PortalBillingOverview,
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
  SearchableSelect,
  SkeletonSection,
  cn,
  gridRowActionsColumn,
  surface,
  useNarrowViewport,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import { formatExpiryRemaining, formatYuan, orderStatusMeta } from "./billingFormat";
import { CheckoutQrModal } from "./CheckoutQrModal";
import { PlanPickerPanel } from "./PlanPickerPanel";

/** 还没付、又留着付款码或链接的单子，可以接着付。 */
const isPayable = (order: BillingOrder): boolean =>
  order.status === "pending" && Boolean(order.qrcode_url || order.pay_url);

export function PortalBillingTab({
  active,
  onOrderFulfilled,
  ref,
}: {
  active: boolean;
  onOrderFulfilled?: () => void;
  ref?: Ref<{ refresh: () => Promise<boolean> }>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [overview, setOverview] = useState<PortalBillingOverview | null>(null);
  const [orders, setOrders] = useState<BillingOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedBindingId, setSelectedBindingId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeOrder, setActiveOrder] = useState<BillingOrder | null>(null);

  /** quiet：下拉刷新用。读不到就留着眼前的内容，由调用方去说；返回读成没有。 */
  const loadAll = useCallback(async (quiet = false): Promise<boolean> => {
    if (!quiet) {
      setLoading(true);
      setError("");
    }
    try {
      const [ov, ordRes] = await Promise.all([
        portalBillingApi.overview(),
        portalBillingApi.listOrders({ page: 1, size: 30 }),
      ]);
      setOverview(ov);
      setOrders(ordRes.items ?? []);
      setSelectedBindingId((prev) => {
        if (prev && ov.targets.some((item) => item.binding_id === prev)) return prev;
        return ov.targets[0]?.binding_id ?? "";
      });
      setError("");
      return true;
    } catch (err) {
      if (!quiet) setError(err instanceof Error ? err.message : t("billing.load_failed"));
      return false;
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (active) void loadAll();
  }, [active, loadAll]);
  useImperativeHandle(ref, () => ({ refresh: () => loadAll(true) }), [loadAll]);

  const currentTarget = useMemo(
    () =>
      overview?.targets.find((item) => item.binding_id === selectedBindingId) ??
      overview?.targets[0] ??
      null,
    [overview, selectedBindingId],
  );

  const handleCheckout = async (payload: {
    plan: PortalBillingPlan;
    channel: "wechat" | "alipay";
    customAmountCents?: number;
  }) => {
    if (!currentTarget) return;
    setSubmitting(true);
    try {
      const created = await portalBillingApi.createOrder({
        binding_id: currentTarget.binding_id,
        plan_id: payload.plan.id,
        pay_channel: payload.channel,
        ...(payload.customAmountCents ? { custom_amount_cents: payload.customAmountCents } : {}),
      });
      setActiveOrder(created);
      void portalBillingApi.listOrders({ page: 1, size: 30 }).then((r) => setOrders(r.items ?? []));
    } catch (err) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("billing.create_order_failed"),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const narrow = useNarrowViewport();
  const wideColumns = useMemo<DataGridColumn<BillingOrder>[]>(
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
        id: "target_label",
        header: t("billing.col_target"),
        width: 152,
        minWidth: 112,
        grow: 1,
        cell: (order) => (
          <span className="truncate font-medium text-sn-label">{order.target_label}</span>
        ),
      },
      {
        id: "plan_name",
        header: t("billing.col_plan"),
        width: 204,
        minWidth: 136,
        grow: 1.4,
        skeleton: "two-line",
        cell: (order) => (
          <div className="min-w-0 py-1">
            <div className="truncate text-sn-label">{order.plan_name}</div>
            {order.fulfillment_summary ? (
              <div className="truncate text-2xs text-sn-label3">{order.fulfillment_summary}</div>
            ) : null}
          </div>
        ),
      },
      {
        id: "order_no",
        header: t("billing.col_order_no", { defaultValue: "订单号" }),
        width: 176,
        minWidth: 128,
        grow: 0.9,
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
                unavailable: !isPayable(order),
                onClick: () => setActiveOrder(order),
              },
            ]}
          />
        ),
      },
    ],
    [t],
  );
  // 手机上七列要横着拖很远才看得全，收成两列：左边是买了什么，右边是多少钱、到哪一步了。
  const narrowColumns = useMemo<DataGridColumn<BillingOrder>[]>(
    () => [
      {
        id: "plan_name",
        header: t("billing.col_plan"),
        width: 200,
        minWidth: 96,
        grow: 1,
        skeleton: "two-line",
        cell: (order) => (
          <div className="min-w-0 py-1">
            <div className="truncate text-sn-label">{order.plan_name}</div>
            {order.fulfillment_summary ? (
              <div className="truncate text-2xs text-sn-label3">{order.fulfillment_summary}</div>
            ) : null}
            <div className="truncate text-2xs tabular-nums text-sn-label3">
              {new Date(order.paid_at || order.created_at).toLocaleString()}
            </div>
            <div className="truncate font-mono text-2xs text-sn-label3" title={order.order_no}>
              {order.order_no}
            </div>
          </div>
        ),
      },
      {
        id: "amount_cents",
        header: t("billing.col_amount"),
        align: "end",
        width: 152,
        minWidth: 152,
        cell: (order) => {
          const status = orderStatusMeta(order.status, t);
          return (
            <div className="flex flex-col items-end gap-1.5 py-1">
              <span className="font-mono font-semibold tabular-nums text-sn-label">
                {formatYuan(order.amount_cents)}
              </span>
              {isPayable(order) ? (
                <Button size="sm" onClick={() => setActiveOrder(order)}>
                  {t("billing.continue_pay")}
                </Button>
              ) : (
                <span className={`sn-tag sn-sm ${status.tagTone}`}>
                  <i />
                  {status.label}
                </span>
              )}
            </div>
          );
        },
      },
    ],
    [t],
  );

  if (loading && !overview) {
    return <SkeletonSection rows={4} label={t("common.loading")} />;
  }

  if (error) {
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

  if (!overview || !overview.enabled || overview.targets.length === 0) {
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

  const expiry = formatExpiryRemaining(currentTarget?.expires_at, t);
  const remainingUsd = currentTarget
    ? Math.max(0, currentTarget.lifetime_limit_usd - currentTarget.lifetime_used_usd)
    : 0;

  return (
    <div className="space-y-5">
      {currentTarget ? (
        <div className={`${surface({ tone: "card", radius: "2xl" })} space-y-3 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
              <span className="inline-flex shrink-0 items-center text-[var(--sn-label2)]">
                <Icon name={currentTarget.target_kind === "api_key" ? "key-round" : "user"} size={20} />
              </span>
              <div className="min-w-0 max-w-full">
                <div className="text-xs text-[var(--sn-label3)]">{t("billing.current_target_label")}</div>
                {overview.targets.length > 1 ? (
                  <SearchableSelect
                    size="sm"
                    className="max-w-full sm:max-w-[360px]"
                    value={currentTarget.binding_id}
                    onChange={(value) => setSelectedBindingId(value)}
                    searchPlaceholder={t("ui.search_placeholder")}
                    options={overview.targets.map((item) => ({
                      value: item.binding_id,
                      label: item.key_masked ? `${item.label} (${item.key_masked})` : item.label,
                      searchText: [item.label, item.key_masked, item.target_id]
                        .filter(Boolean)
                        .join(" "),
                    }))}
                  />
                ) : (
                  <div className="text-sm font-semibold text-[var(--sn-label)]">
                    {currentTarget.label}
                    {currentTarget.key_masked ? (
                      <span className="ml-2 font-mono text-xs font-normal text-[var(--sn-label3)]">
                        {currentTarget.key_masked}
                      </span>
                    ) : null}
                  </div>
                )}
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
                >
                  <Icon name="calendar" size={14} />
                  <span>{expiry ? expiry.text : t("billing.no_expiry_limit")}</span>
                </div>
              </div>
              {currentTarget.balance_hidden ? null : (
                <div className="space-y-0.5">
                  <div className="text-[var(--sn-label3)]">{t("billing.lifetime_quota_label")}</div>
                  <div className="font-mono font-semibold tabular-nums text-[var(--sn-label)]">
                    {currentTarget.lifetime_limit_usd > 0 ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <NumberFlow value={remainingUsd} format={(v) => formatUsd(v)} />
                        <span>/</span>
                        <NumberFlow
                          value={currentTarget.lifetime_limit_usd}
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

          {currentTarget.note ? (
            <div className="flex items-center gap-2 border-t border-[var(--sn-line)] pt-3 text-xs text-[var(--sn-label3)]">
              <Icon name="info" size={14} className="shrink-0" />
              <span>{currentTarget.note}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {currentTarget ? (
        <PlanPickerPanel
          target={currentTarget}
          channels={overview.channels}
          submitting={submitting}
          onCheckout={(payload) => void handleCheckout(payload)}
        />
      ) : null}

      <Card title={t("billing.my_orders_title")}>
        <DataGrid<BillingOrder>
          frame={false}
          fitColumns
          resizable={false}
          columnReorder={false}
          rowKey={(order) => order.id}
          label={t("billing.my_orders_title")}
          columns={narrow ? narrowColumns : wideColumns}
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
        pollOrder={(orderNo, sync) => portalBillingApi.getOrder(orderNo, sync)}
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
