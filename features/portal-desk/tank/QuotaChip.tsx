import { useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { formatLeft } from "./quotaFormat";
import { quotaTone, tightestReading, type QuotaReading } from "./quotaReadings";

/** 元素不在视口里（滚过去了，或这一页根本没有它）时为 true。 */
export function useOutOfView(ref: RefObject<HTMLElement | null>, key: unknown): boolean {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) {
      setOut(true);
      return undefined;
    }
    setOut(false);
    if (typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => setOut(!entry.isIntersecting), { rootMargin: "-72px 0px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, key]);
  return out;
}

/** 水箱滚出视口后，顶栏留一小格读数：看明细时也随时知道还剩多少，点一下回到水箱。 */
export function QuotaChip({
  readings,
  visible,
  onClick,
}: {
  readings: readonly QuotaReading[];
  visible: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const reading = tightestReading(readings);
  if (!reading) return null;
  return (
    <button
      type="button"
      className="dk-chip"
      data-tone={quotaTone(reading)}
      data-visible={visible ? "" : undefined}
      data-testid="portal-quota-chip"
      inert={!visible}
      onClick={onClick}
      title={t(`portal_desk.left_title.${reading.period}`)}
    >
      <i className="dk-vial" aria-hidden="true">
        <b style={{ height: `${Math.max(reading.remaining > 0 ? 12 : 0, reading.left * 100)}%` }} />
      </i>
      <span className="sr-only">{t(`portal_desk.left_title.${reading.period}`)} </span>
      {formatLeft(reading.unit, reading.remaining)}
      {reading.unit === "usd" ? null : ` ${t(`portal_desk.unit.${reading.unit}`)}`}
    </button>
  );
}
