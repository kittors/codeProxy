import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatDurationMs, formatInteger, formatUsd, isDistinctModelIdentity } from "@code-proxy/domain";
import { copyTextToClipboard } from "@code-proxy/ui";
import { Check, Copy } from "@code-proxy/ui/icons";
import { loopStoppedExplanation, type RequestLogsRow } from "@features/request-log-viewer";
import { computeOutputTokensPerSecond } from "@features/request-log-viewer/requestLogMetrics";
import { VendorMark } from "../shell/VendorMark";
import "../styles/receipt.css";
import "../styles/printer.css";
import { formatRate } from "@code-proxy/domain";
import { Barcode, encodeBarcode } from "./Barcode";
import { clientLabel, promptUse, timing } from "./ledgerRows";
import { PrinterJaw, ReceiptPrinter } from "./ReceiptPrinter";
import { ReceiptPaper, tearOff } from "./paper/ReceiptPaper";

function CopyText({ value, label, children }: { value: string; label: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="dk-copy"
      data-copied={copied ? "" : undefined}
      aria-label={t(copied ? "request_logs.copied_value" : "request_logs.copy_value", { label })}
      onClick={() => void copyTextToClipboard(value).then(setCopied)}
    >
      <span>{children ?? value}</span>
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  );
}

function Line({ label, value, sub }: { label: string; value: ReactNode; sub?: boolean }) {
  return (
    <div className="dk-receipt-line" data-ink="" data-sub={sub ? "" : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * 一次请求的小票：用了多少、等了多久、花了多少钱，一行一项，最后是合计。
 * 右边是小票上不该有的东西——谁发的、实际是哪个模型答的、路上试了几次。
 */
export function RequestReceipt({
  row,
  footer,
}: {
  row: RequestLogsRow;
  footer?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const use = promptUse(row);
  const time = timing(row);
  const speed = computeOutputTokensPerSecond(row);
  const upstream = isDistinctModelIdentity(row.model, row.upstreamModel) ? row.upstreamModel : "";
  const vision = isDistinctModelIdentity(row.model, row.visionFallbackModel) ? row.visionFallbackModel : "";
  const at = Number.isFinite(row.timestampMs)
    ? new Intl.DateTimeFormat(language, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(row.timestampMs)
    : row.timestamp;
  const keyName = row.apiKeyOwnName || row.apiKeyName;
  const slot = useRef<HTMLDivElement | null>(null);
  const [run, setRun] = useState(0);
  const [printing, setPrinting] = useState(true);
  const bars = useMemo(() => encodeBarcode(row.id), [row.id]);
  const printed = useCallback(() => setPrinting(false), []);
  const reprint = () => {
    setPrinting(true);
    void tearOff(slot.current?.querySelector<HTMLElement>(".dk-receipt") ?? null).then(() => setRun((n) => n + 1));
  };

  return (
    <div className="dk-detail">
      <div ref={slot} className="dk-receipt-slot" data-printing={printing ? "" : undefined}>
        <ReceiptPrinter
          printing={printing}
          outcome={row.guardKind ? "stopped" : row.failed ? "failed" : "ok"}
          onReprint={reprint}
        />
        <ReceiptPaper id={row.id} run={run} slot={slot} bars={bars} onPrinted={printed}>
          <p className="dk-receipt-model" data-ink="">
            <VendorMark id={row.model} size={20} surface="light" />
            <span>{row.displayModel || row.model || "—"}</span>
          </p>
          <p className="dk-receipt-at" data-ink="">
            {at}
          </p>
          <i className="dk-receipt-rule" data-ink="" />
          <dl>
            <Line label={t("portal_desk.receipt.input")} value={formatInteger(use.prompt)} />
            {use.cacheRead ? <Line sub label={t("portal_desk.receipt.cache_read")} value={formatInteger(use.cacheRead)} /> : null}
            {use.cacheWrite ? <Line sub label={t("portal_desk.receipt.cache_write")} value={formatInteger(use.cacheWrite)} /> : null}
            <Line label={t("portal_desk.receipt.output")} value={formatInteger(row.outputTokens)} />
            <Line label={t("portal_desk.receipt.tokens")} value={formatInteger(row.totalTokens)} />
          </dl>
          <i className="dk-receipt-rule" data-ink="" />
          <dl>
            {time.first !== null ? <Line label={t("portal_desk.receipt.first")} value={formatDurationMs(time.first)} /> : null}
            {time.first !== null ? <Line label={t("portal_desk.receipt.generate")} value={formatDurationMs(time.total - time.first)} /> : null}
            <Line label={t("portal_desk.receipt.time")} value={time.total > 0 ? formatDurationMs(time.total) : "—"} />
            {speed !== null ? <Line label={t("portal_desk.receipt.speed")} value={formatRate(speed, { unit: " tok/s" })} /> : null}
          </dl>
          <i className="dk-receipt-rule" data-ink="" />
          <p className="dk-receipt-total" data-ink="">
            <span>{t("portal_desk.receipt.total")}</span>
            <strong>{formatUsd(row.cost, { minimumFractionDigits: 2, maximumFractionDigits: 6 })}</strong>
            {row.failed ? (
              <span className="dk-stamp" data-guard={row.guardKind ? "" : undefined} aria-hidden="true">
                {t(row.guardKind ? "portal_desk.stamp_stopped" : "portal_desk.stamp_failed")}
              </span>
            ) : null}
          </p>
          <span className="dk-barcode-spot">
            <Barcode code={bars} />
          </span>
        </ReceiptPaper>
        <PrinterJaw />
      </div>
      <div className="dk-facts">
        {row.failed ? (
          <p className="dk-fail" role="note">
            {row.guardKind ? loopStoppedExplanation(t, row.guardKind) : t("portal_desk.failed_explain")}
          </p>
        ) : null}
        <dl>
          <Fact label={t("portal_desk.fact.id")}>
            <CopyText value={row.id} label={t("portal_desk.fact.id")} />
          </Fact>
          {keyName || row.maskedApiKey ? (
            <Fact label={t("portal_desk.fact.key")}>
              {keyName} {row.maskedApiKey ? <code>{row.maskedApiKey}</code> : null}
            </Fact>
          ) : null}
          <Fact label={t("portal_desk.fact.client")}>
            {clientLabel(row, t)} {row.clientVersion}
          </Fact>
          <Fact label={t("portal_desk.fact.mode")}>
            {t(row.streaming ? "request_logs.mode_streaming" : "request_logs.mode_non_streaming")}
          </Fact>
          {upstream ? <Fact label={t("portal_desk.fact.upstream")}>{upstream}</Fact> : null}
          {vision ? <Fact label={t("portal_desk.fact.vision")}>{vision}</Fact> : null}
          {row.upstreamResponseModel ? (
            <Fact label={t("portal_desk.fact.answered")}>
              <span data-mismatch={row.upstreamModelMismatch ? "" : undefined}>{row.upstreamResponseModel}</span>
            </Fact>
          ) : null}
          <Fact label="User-Agent">
            {row.userAgent ? <CopyText value={row.userAgent} label="User-Agent" /> : t("request_logs.user_agent_missing")}
          </Fact>
        </dl>
        {footer}
      </div>
    </div>
  );
}
