import { useMemo, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { formatCompactNumber, formatInteger, formatUsd } from "@code-proxy/domain";
import type { ChartDataResponse } from "../data/types";
import { formatDayHeading } from "../shell/deskTime";
import { buildSpendDays, type SpendDay, type SpendMetric } from "./spendSeries";

const YEAR = 365;
/** 365 天加上开头最多 6 个空格，正好 53 周。前半年 26 列，后半年 27 列。 */
const FIRST_HALF_CELLS = 26 * 7;

/** 按有用量的那些天分四档：用最大值分档时，一个异常大的日子会把其余全压成最浅。 */
function levelsOf(days: readonly SpendDay[], metric: SpendMetric): (day: SpendDay) => number {
  const values = days.map((day) => day[metric]).filter((value) => value > 0).sort((a, b) => a - b);
  const at = (share: number) => values[Math.floor((values.length - 1) * share)] ?? 0;
  const cuts = [at(0.25), at(0.5), at(0.8)];
  return (day) => {
    const value = day[metric];
    if (value <= 0) return 0;
    return 1 + cuts.filter((cut) => value > cut).length;
  };
}

/**
 * 过去一年的日历。左边是最早、右边是今天；手机上折成上下两个半年，整年都在一屏宽里。
 * 鼠标或手指在格子上移动时，标题右侧写那一天的情况。
 */
export function YearCalendar({
  series,
  metric,
  costs,
  now,
}: {
  series: NonNullable<ChartDataResponse["heatmap_series"]>;
  metric: SpendMetric;
  costs: boolean;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const days = useMemo(() => buildSpendDays(series, YEAR, now), [series, now]);
  const levelOf = useMemo(() => levelsOf(days, metric), [days, metric]);
  const [picked, setPicked] = useState<number | null>(null);
  // 周一起：第一列前面空出几格，让每一行都是同一个星期几。
  const lead = (new Date(days[0].atMs).getDay() + 6) % 7;
  const halves = useMemo(() => {
    const names = new Intl.DateTimeFormat(language, { month: "short" });
    const cut = FIRST_HALF_CELLS - lead;
    return [
      { from: 0, blanks: lead, days: days.slice(0, cut) },
      { from: cut, blanks: 0, days: days.slice(cut) },
    ].map((half) => ({
      ...half,
      months: half.days.flatMap((day, index) => {
        const date = new Date(day.atMs);
        return date.getDate() === 1
          ? [{ column: Math.floor((index + half.blanks) / 7) + 1, name: names.format(date) }]
          : [];
      }),
    }));
  }, [days, language, lead]);

  const day = picked === null ? null : days[picked];
  const used = days.filter((item) => item.requests > 0).length;
  const pick = (target: EventTarget) => {
    const index = target instanceof HTMLElement ? target.dataset.day : undefined;
    if (index !== undefined) setPicked(Number(index));
  };
  // 手指按下后，浏览器会把后面的移动事件都算在起点那一格上；放开这个捕获，划过去才会逐格跟着读。
  const press = (event: PointerEvent) => {
    if (event.target instanceof Element && event.target.hasPointerCapture?.(event.pointerId)) {
      event.target.releasePointerCapture(event.pointerId);
    }
    pick(event.target);
  };

  return (
    <div className="dk-year" data-testid="portal-year">
      <p className="dk-year-read">
        <strong>{t("portal_desk.year_title")}</strong>
        <span>
          {day
            ? day.requests > 0
              ? t(costs ? "portal_desk.year_day" : "portal_desk.year_day_plain", {
                  date: formatDayHeading(day.atMs, now, language),
                  cost: formatUsd(day.cost),
                  requests: formatInteger(day.requests),
                  tokens: formatCompactNumber(day.tokens),
                })
              : t("portal_desk.year_day_none", { date: formatDayHeading(day.atMs, now, language) })
            : t("portal_desk.year_used", { used: formatInteger(used) })}
        </span>
      </p>
      <div
        className="dk-year-map"
        role="img"
        aria-label={`${t("portal_desk.year_title")} ${t("portal_desk.year_used", { used: formatInteger(used) })}`}
        onPointerMove={(event) => pick(event.target)}
        onPointerDown={press}
        onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
      >
        {halves.map((half) => (
          <div key={half.from} className="dk-year-half">
            {half.months.map((month) => (
              <span key={month.column} className="dk-year-month" style={{ gridColumn: month.column }}>
                {month.name}
              </span>
            ))}
            <div className="dk-year-grid">
              {Array.from({ length: half.blanks }, (_, index) => (
                <span key={`blank-${index}`} />
              ))}
              {half.days.map((item, index) => {
                const at = half.from + index;
                return (
                  <i key={item.date} data-day={at} data-date={item.date} data-level={levelOf(item)} data-active={at === picked ? "" : undefined} />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
