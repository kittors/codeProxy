import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatCompactNumber, formatInteger, formatUsd } from "@code-proxy/domain";
import type { ChartDataResponse } from "../data/types";
import { formatDayHeading } from "../shell/deskTime";
import { buildSpendDays, type SpendDay, type SpendMetric } from "./spendSeries";

const YEAR = 365;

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
 * 过去一年的日历。左边是最早、右边是今天，手机上放不下时默认滚到今天那一头。
 * 鼠标或手指在格子上移动时，标题右侧写那一天的情况。
 */
export function YearCalendar({
  series,
  metric,
  now,
}: {
  series: NonNullable<ChartDataResponse["heatmap_series"]>;
  metric: SpendMetric;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const days = useMemo(() => buildSpendDays(series, YEAR, now), [series, now]);
  const levelOf = useMemo(() => levelsOf(days, metric), [days, metric]);
  const [picked, setPicked] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  // 周一起：第一列前面空出几格，让每一行都是同一个星期几。
  const lead = (new Date(days[0].atMs).getDay() + 6) % 7;
  const months = useMemo(() => {
    const names = new Intl.DateTimeFormat(language, { month: "short" });
    return days.flatMap((day, index) => {
      const date = new Date(day.atMs);
      return date.getDate() === 1 ? [{ column: Math.floor((index + lead) / 7) + 1, name: names.format(date) }] : [];
    });
  }, [days, language, lead]);

  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, []);

  const day = picked === null ? null : days[picked];
  const used = days.filter((item) => item.requests > 0).length;
  const pick = (target: EventTarget) => {
    const index = target instanceof HTMLElement ? target.dataset.day : undefined;
    if (index !== undefined) setPicked(Number(index));
  };

  return (
    <div className="dk-year" data-testid="portal-year">
      <p className="dk-year-read">
        <strong>{t("portal_desk.year_title")}</strong>
        <span>
          {day
            ? day.requests > 0
              ? t("portal_desk.year_day", {
                  date: formatDayHeading(day.atMs, now, language),
                  cost: formatUsd(day.cost),
                  requests: formatInteger(day.requests),
                  tokens: formatCompactNumber(day.tokens),
                })
              : t("portal_desk.year_day_none", { date: formatDayHeading(day.atMs, now, language) })
            : t("portal_desk.year_used", { used: formatInteger(used) })}
        </span>
      </p>
      <div className="dk-year-scroll" ref={scroller}>
        <div className="dk-year-months" aria-hidden="true">
          {months.map((month) => (
            <span key={month.column} style={{ gridColumn: month.column }}>
              {month.name}
            </span>
          ))}
        </div>
        <div
          className="dk-year-grid"
          role="img"
          aria-label={`${t("portal_desk.year_title")} ${t("portal_desk.year_used", { used: formatInteger(used) })}`}
          onPointerMove={(event) => pick(event.target)}
          onPointerDown={(event) => pick(event.target)}
          onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
        >
          {Array.from({ length: lead }, (_, index) => (
            <span key={`lead-${index}`} />
          ))}
          {days.map((item, index) => (
            <i key={item.date} data-day={index} data-date={item.date} data-level={levelOf(item)} data-active={index === picked ? "" : undefined} />
          ))}
        </div>
      </div>
    </div>
  );
}
