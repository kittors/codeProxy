import { useTranslation } from "react-i18next";

/**
 * 台式热敏打印机的正面：掀盖上开着一扇烟色小窗，看得见里面的纸卷；右边是液晶屏、指示灯和走纸键；
 * 最下面是出纸口，切纸刀压在纸上，前唇托着纸往外走。
 *
 * 带 data-feed 的几处跟着走纸一起转，"比例/一圈多长" 由 ReceiptPaper 每一帧读。
 */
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
  const code = printing ? "PRINT" : { ok: "OK", failed: "ERR", stopped: "STOP" }[outcome];
  return (
    <div className="dk-printer" data-printing={printing ? "" : undefined} data-outcome={outcome}>
      <span className="dk-printer-body" aria-hidden="true">
        <i className="dk-printer-window">
          <i className="dk-printer-roll">
            <i data-feed="0.6/24" />
          </i>
          <i className="dk-printer-glare" />
        </i>
        <i className="dk-printer-lcd">
          <b>{code}</b>
          <i />
        </i>
        <i className="dk-printer-led" />
      </span>
      <button
        type="button"
        className="dk-printer-key"
        aria-label={t("portal_desk.receipt.reprint")}
        title={t("portal_desk.receipt.reprint")}
        disabled={printing}
        onClick={onReprint}
      />
      <span className="dk-printer-knob" aria-hidden="true">
        <i data-feed="0.5/4" />
      </span>
    </div>
  );
}

/** 出纸口上沿：压着纸的那一截机身和切纸刀，画在纸的上面。 */
export function PrinterJaw() {
  return (
    <span className="dk-printer-jaw" aria-hidden="true">
      <i />
    </span>
  );
}
