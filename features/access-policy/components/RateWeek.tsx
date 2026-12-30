import { useTranslation } from "react-i18next";
import { billingClockNow, type RateWindow } from "@code-proxy/api-client";
import { cn } from "@code-proxy/ui";
import { MINUTES_PER_DAY, WEEKDAYS, daySegments, rateAt } from "../model/rateSchedule";

const share = (minutes: number) => `${(minutes / MINUTES_PER_DAY) * 100}%`;

/** 比平时便宜是绿，贵是琥珀，一样是灰；差得越多颜色越实。 */
const toneOf = (rate: number, usual: number) =>
  rate === usual
    ? "bg-sn-label/[0.07] text-sn-label3 dark:bg-white/[0.09]"
    : rate < usual
      ? "bg-emerald-500/20 text-emerald-800 dark:bg-emerald-400/25 dark:text-emerald-200"
      : "bg-amber-500/25 text-amber-900 dark:bg-amber-400/25 dark:text-amber-200";

/** 一周七行、一天从左到右，哪段是几倍一眼看完；今天那行有一根现在的线。 */
export function RateWeek({ rate, schedule }: { rate: number; schedule: readonly RateWindow[] }) {
  const { t } = useTranslation();
  const now = billingClockNow();
  const current = rateAt(rate, schedule, now);
  return (
    <figure className="mt-3" aria-label={t("billing_rate.week_label", { rate: current })}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-0.5 text-2xs text-sn-label3" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <div key={day} className="contents">
            <span className={cn("w-6 text-right", day === now.day && "font-semibold text-sn-label")}>
              {t(`billing_rate.day_short.${day}`)}
            </span>
            <div className="relative flex h-4 gap-px overflow-hidden rounded-[5px]">
              {daySegments(rate, schedule, day).map((segment) => (
                <span
                  key={segment.from}
                  className={cn(
                    "flex min-w-0 items-center justify-center overflow-hidden leading-4 tabular-nums",
                    toneOf(segment.rate, rate),
                  )}
                  style={{ width: share(segment.to - segment.from) }}
                >
                  {segment.to - segment.from >= 120 ? segment.rate : null}
                </span>
              ))}
              {day === now.day ? (
                <i className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-sn-label" style={{ left: share(now.minute) }} />
              ) : null}
            </div>
          </div>
        ))}
        <span />
        <div className="relative h-4">
          {[0, 6, 12, 18, 24].map((hour) => (
            <span
              key={hour}
              className={cn("absolute tabular-nums", hour === 0 ? "" : hour === 24 ? "-translate-x-full" : "-translate-x-1/2")}
              style={{ left: share(hour * 60) }}
            >
              {hour}
            </span>
          ))}
        </div>
      </div>
      <figcaption className="mt-1 text-xs text-sn-label2">{t("billing_rate.now", { rate: current })}</figcaption>
    </figure>
  );
}
