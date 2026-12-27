import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";

const STEPS = 28;

/**
 * 忙闲条：一排越来越高的小柱，点亮到当前的忙碌程度，颜色从绿走到橙、红。
 * 数值是当前请求量占今天峰值的比例。
 */
export function LoadMeter({ percent }: { percent: number }) {
  const { t } = useTranslation();
  const value = Math.max(0, Math.min(100, percent));
  const lit = Math.max(1, Math.round((value / 100) * STEPS));
  return (
    <figure
      className="dk-load"
      role="meter"
      aria-label={t("portal_desk.load_label")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      title={t("portal_desk.load_hint", { percent: Math.round(value) })}
    >
      <figcaption>
        <span>{t("portal_desk.load_low")}</span>
        <span>{t("portal_desk.load_high")}</span>
      </figcaption>
      <div className="dk-load-bars" aria-hidden="true">
        {Array.from({ length: STEPS }, (_, index) => (
          <i
            key={index}
            data-on={index < lit ? "" : undefined}
            data-heat={index >= STEPS * 0.86 ? "hot" : index >= STEPS * 0.64 ? "warm" : undefined}
            style={{ "--i": index, height: `${34 + (index / (STEPS - 1)) * 66}%` } as CSSProperties}
          />
        ))}
      </div>
    </figure>
  );
}
