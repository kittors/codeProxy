import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Clock, ExternalLink, RefreshCw, XCircle } from "@code-proxy/ui/icons";
import type { BillingOrder } from "@code-proxy/api-client";
import { safeExternalHref } from "@code-proxy/domain";
import { Button, Modal } from "@code-proxy/ui";
import { formatYuan, orderStatusMeta } from "./billingFormat";
import { QrCodeSvg } from "./QrCodeSvg";

export function CheckoutQrModal({
  order,
  pollOrder,
  onPaid,
  onClose,
}: {
  order: BillingOrder | null;
  pollOrder: (orderNo: string, sync: boolean) => Promise<BillingOrder>;
  onPaid?: (order: BillingOrder) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [liveOrder, setLiveOrder] = useState<BillingOrder | null>(order);
  const [checking, setChecking] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const paidNotifiedRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const activeOrderNoRef = useRef<string | null>(order?.order_no ?? null);
  const pollInFlightRef = useRef(false);
  const onPaidRef = useRef(onPaid);

  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeOrderNoRef.current = null;
    };
  }, []);

  useEffect(() => {
    activeOrderNoRef.current = order?.order_no ?? null;
    pollInFlightRef.current = false;
    setChecking(false);
    setLiveOrder(order);
    setImgFailed(false);
    setNowMs(Date.now());
    paidNotifiedRef.current = null;
  }, [order]);

  const checkStatus = useCallback(
    async (sync: boolean) => {
      const orderNo = activeOrderNoRef.current;
      if (!orderNo || pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      setChecking(true);
      try {
        const next = await pollOrder(orderNo, sync);
        if (!mountedRef.current || activeOrderNoRef.current !== orderNo) return;
        setLiveOrder(next);
        if (next.status === "fulfilled" && paidNotifiedRef.current !== next.order_no) {
          paidNotifiedRef.current = next.order_no;
          onPaidRef.current?.(next);
        }
      } catch {
        // Transient network hiccup; next poll will retry.
      } finally {
        if (activeOrderNoRef.current === orderNo) {
          pollInFlightRef.current = false;
        }
        if (mountedRef.current && activeOrderNoRef.current === orderNo) {
          setChecking(false);
        }
      }
    },
    [pollOrder],
  );

  const activeOrderNo = liveOrder?.order_no ?? null;
  const isPending = liveOrder?.status === "pending";

  useEffect(() => {
    if (!activeOrderNo || !isPending) return;
    const pollTimer = window.setInterval(() => {
      void checkStatus(true);
    }, 3500);
    const clockTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(pollTimer);
      window.clearInterval(clockTimer);
    };
  }, [activeOrderNo, checkStatus, isPending]);

  if (!liveOrder) return null;

  const isSuccess = liveOrder.status === "fulfilled";
  const isExpired = liveOrder.status === "expired" || liveOrder.status === "closed";
  const isFailed = liveOrder.status === "failed";
  const expireMs = Date.parse(liveOrder.expires_at);
  const remainingSec = Number.isNaN(expireMs) ? 0 : Math.max(0, Math.floor((expireMs - nowMs) / 1000));
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const secs = String(remainingSec % 60).padStart(2, "0");
  const channelName =
    liveOrder.pay_channel === "alipay" ? t("billing.channel_alipay") : t("billing.channel_wechat");
  const statusInfo = orderStatusMeta(liveOrder.status, t);
  const safePayUrl = safeExternalHref(liveOrder.pay_url);
  const safeQrCodeUrl = safeExternalHref(liveOrder.qrcode_url, { allowDataImage: true });

  return (
    <Modal
      open={Boolean(order)}
      title={t("billing.checkout_modal_title")}
      description={`${liveOrder.target_label} · ${liveOrder.plan_name}`}
      size="sm"
      dirty={false}
      onClose={onClose}
      footer={
        isSuccess ? (
          <Button variant="primary" onClick={onClose}>
            {t("common.done")}
          </Button>
        ) : (
          <>
            {!isExpired && safePayUrl ? (
              <a
                href={safePayUrl}
                target="_blank"
                rel="noreferrer"
                className="sn-btn sn-secondary"
              >
                <ExternalLink size={14} />
                {t("billing.open_mobile_pay", { channel: channelName })}
              </a>
            ) : null}
            <Button
              variant="primary"
              onClick={() => void checkStatus(true)}
              disabled={checking}
            >
              <RefreshCw size={14} className={checking ? "animate-spin" : ""} />
              {t("billing.ive_paid_check")}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col items-center gap-4 py-1 text-center">
        <div className="space-y-1">
          <div className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-sn-label">
            {formatYuan(liveOrder.amount_cents)}
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-sn-label3">
            <span>{channelName}</span>
            <span>·</span>
            <span className="font-mono">{liveOrder.order_no}</span>
          </div>
        </div>

        {isSuccess ? (
          <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-sn-subtle px-5 py-6">
            <CheckCircle2 size={44} className="text-sn-success" />
            <div className="text-base font-semibold text-sn-label">{t("billing.pay_success_title")}</div>
            {liveOrder.fulfillment_summary ? (
              <p className="text-xs text-sn-label2">{liveOrder.fulfillment_summary}</p>
            ) : null}
          </div>
        ) : isExpired || isFailed ? (
          <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-sn-subtle px-5 py-6">
            <XCircle size={40} className="text-sn-danger" />
            <div className="text-sm font-semibold text-sn-label">{statusInfo.label}</div>
            {liveOrder.fulfillment_error ? (
              <p className="text-xs text-sn-label3">{liveOrder.fulfillment_error}</p>
            ) : null}
          </div>
        ) : (
          <>
            <div className="rounded-xl bg-white p-3">
              {safeQrCodeUrl && !imgFailed ? (
                <img
                  src={safeQrCodeUrl}
                  alt={t("billing.scan_qr_alt")}
                  className="h-52 w-52 object-contain"
                  onError={() => setImgFailed(true)}
                />
              ) : liveOrder.pay_url ? (
                <QrCodeSvg value={liveOrder.pay_url} size={208} label={t("billing.scan_qr_alt")} />
              ) : (
                <div className="flex h-52 w-52 items-center justify-center text-xs text-sn-label3">
                  {t("billing.qr_unavailable")}
                </div>
              )}
            </div>

            <div className="space-y-1 text-xs text-sn-label2">
              <div className="flex items-center justify-center gap-1.5">
                <Clock size={13} className="text-sn-label3" />
                <span>
                  {t("billing.scan_hint", {
                    channel: channelName,
                    remaining: remainingSec > 0 ? `${mins}:${secs}` : "00:00",
                  })}
                </span>
              </div>
              <p className="text-sn-label3">{t("billing.auto_detect_hint")}</p>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
