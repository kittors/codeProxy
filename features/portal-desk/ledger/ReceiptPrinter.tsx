/** 小票从这里出来：一条横放的出纸口，左边一盏状态灯。 */
export function ReceiptPrinter({
  printing,
  outcome,
}: {
  printing: boolean;
  outcome: "ok" | "failed" | "stopped";
}) {
  return (
    <span
      className="dk-printer"
      data-printing={printing ? "" : undefined}
      data-outcome={outcome}
      aria-hidden="true"
    >
      <i className="dk-printer-led" />
    </span>
  );
}

/** 出纸口的上半边，压在纸上面，纸才像是从中间出来的。 */
export function PrinterJaw() {
  return <span className="dk-printer-jaw" aria-hidden="true" />;
}
