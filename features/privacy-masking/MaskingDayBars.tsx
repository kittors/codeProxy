import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { formatInteger } from "@code-proxy/domain";
import type { MaskDay } from "@code-proxy/api-client";

/**
 * 每天脱敏了多少处：一天一根柱，今天是实色，其余淡一档；没有的日子只留一截底线，看得出「那天
 * 没有」而不是「数据缺了」。指着一根柱，上面那行字跟过去说这一天的处数和请求数。
 */
export function MaskingDayBars({ days }: { days: MaskDay[] }) {
  const { t, i18n } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  if (days.length === 0) return null;
  const max = Math.max(1, ...days.map((day) => day.places));
  const last = days.length - 1;
  const dayName = (index: number) =>
    index === last
      ? t("privacy_masking.today")
      : new Date(`${days[index].day}T00:00:00`).toLocaleDateString(i18n.language, {
          month: "numeric",
          day: "numeric",
        });
  const total = days.reduce((sum, day) => sum + day.places, 0);
  const at = hover ?? last;
  // 字跟着柱走，但两头不能伸出去：柱在左边就左对齐，在右边就右对齐，中间按比例过渡。
  const along = last > 0 ? (100 * at) / last : 100;

  return (
    <div
      className="pm-days"
      role="img"
      aria-label={t("privacy_masking.days_aria", { count: total, days: days.length })}
      onPointerLeave={() => setHover(null)}
    >
      <div className="pm-days-tip" data-shown={hover === null ? undefined : ""} aria-hidden="true">
        <span style={{ left: `${along}%`, translate: `-${along}% 0` }}>
          {t("privacy_masking.day_tip", {
            day: dayName(at),
            places: formatInteger(days[at].places),
            requests: formatInteger(days[at].requests),
          })}
        </span>
      </div>
      <div className="pm-days-row" data-dense={days.length > 14 ? "" : undefined}>
        {days.map((day, index) => (
          <span
            key={day.day}
            className="pm-day"
            data-today={index === last ? "" : undefined}
            data-on={hover === index ? "" : undefined}
            data-none={day.places === 0 ? "" : undefined}
            onPointerEnter={() => setHover(index)}
            onPointerDown={() => setHover(index)}
          >
            <i
              style={
                {
                  "--h": day.places > 0 ? Math.max(0.1, day.places / max) : 0,
                  "--i": index / days.length,
                } as CSSProperties
              }
            />
          </span>
        ))}
      </div>
      <div className="pm-days-axis" aria-hidden="true">
        <span>{dayName(0)}</span>
        <span>{dayName(last)}</span>
      </div>
    </div>
  );
}
