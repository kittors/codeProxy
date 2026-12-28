import { useTranslation } from "react-i18next";
import { RefreshCw } from "@code-proxy/ui/icons";

/** 小票从这里出来：一条横放的出纸口，左边一盏状态灯，右边是重打。 */
export function ReceiptPrinter({
  printing,
  outcome,
  onReprint,
}: {
  printing: boolean;
  outcome: "ok" | "failed" | "stopped";
  onReprint: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="dk-printer" data-printing={printing ? "" : undefined} data-outcome={outcome}>
      <span className="dk-printer-led" aria-hidden="true" />
      <button
        type="button"
        className="dk-printer-key"
        aria-label={t("portal_desk.receipt.reprint")}
        title={t("portal_desk.receipt.reprint")}
        disabled={printing}
        onClick={onReprint}
      >
        <RefreshCw size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

/** 出纸口的上半边，压在纸上面，纸才像是从中间出来的。 */
export function PrinterJaw() {
  return <span className="dk-printer-jaw" aria-hidden="true" />;
}
