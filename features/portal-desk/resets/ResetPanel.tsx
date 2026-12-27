import { useId, useState, type CSSProperties } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@code-proxy/ui";
import { ArrowUpRight, ChevronDown } from "@code-proxy/ui/icons";
import type { QuotaResetText } from "@code-proxy/api-client";
import type { QuotaResets } from "../data/quotaResetsApi";
import { formatClock, formatDay, formatMoment, sentenceGap } from "../shell/deskTime";
import {
  mergeResets,
  poolEcho,
  resetDays,
  resetHeadline,
  type ResetDay,
  type ResetHeadline,
  type ResetKind,
  type ResetMark,
} from "./resetView";
import "../styles/resets.css";

/** 列表先给这么多次，再早的去来源页面看。 */
const LISTED = 8;

function Drop({ kind }: { kind: ResetKind }) {
  return kind === "card" ? (
    <svg viewBox="0 0 20 24" data-kind="card" aria-hidden="true">
      <path d="M4.5 5h11A2.5 2.5 0 0 1 18 7.5v2.2a2.4 2.4 0 0 0 0 4.6v2.2a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 16.5v-2.2a2.4 2.4 0 0 0 0-4.6V7.5A2.5 2.5 0 0 1 4.5 5Z" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 24" data-kind="direct" aria-hidden="true">
      <path d="M10 1.5c.9 2.9 7.5 7.6 7.5 13.3a7.5 7.5 0 0 1-15 0C2.5 9.1 9.1 4.4 10 1.5Z" />
    </svg>
  );
}

const pickText = (text: QuotaResetText, language?: string) =>
  language?.startsWith("zh") ? text.zh : text.en;

/** 俄语界面里那段文字是英文，读屏要按英文念。 */
const textLang = (language?: string) => (language?.startsWith("zh") ? undefined : "en");

/** 「06:39 重置，40% 的账号回满」；都回满了就不写 100%。 */
function poolLine(
  t: TFunction,
  key: "day_pool" | "row_pool",
  pool: NonNullable<ResetMark["pool"]>,
  language?: string,
): string {
  const percent = Math.round(pool.share * 100);
  return t(`portal_desk.resets.${key}${percent >= 100 ? "_all" : ""}`, {
    time: formatClock(pool.startedMs, language),
    percent,
  });
}

function useHeadline(headline: ResetHeadline): string {
  const { t, i18n } = useTranslation();
  if (headline.kind !== "done") return t(`portal_desk.resets.headline.${headline.kind}`);
  const { days, clockMs } = headline;
  if (days > 1) return t("portal_desk.resets.headline.days", { count: days });
  const when = days === 0 ? "today" : "yesterday";
  return clockMs === undefined
    ? t(`portal_desk.resets.headline.${when}`)
    : t(`portal_desk.resets.headline.${when}_at`, {
        time: formatClock(clockMs, i18n.resolvedLanguage),
      });
}

/** 近三周一天一格：有重置的那天是一滴水，发重置卡的是一张券，其余是水面上的小点。 */
function ResetStrip({ days, onPick }: { days: readonly ResetDay[]; onPick: () => void }) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState<number | null>(null);
  const language = i18n.resolvedLanguage;
  const day = index === null ? null : days[index];
  const marks = days.flatMap((item) => item.marks);
  const direct = marks.filter((mark) => mark.kind === "direct").length;
  const cards = marks.length - direct;
  const summary = [
    t("portal_desk.resets.strip_total", { count: direct }),
    cards > 0 ? t("portal_desk.resets.strip_cards", { count: cards }) : null,
  ]
    .filter(Boolean)
    .join(t("portal_desk.name_joiner"));
  const read = (item: ResetDay) => {
    const mark = item.marks.find((one) => one.pool) ?? item.marks[0];
    if (!mark) return t("portal_desk.resets.day_none");
    if (mark.kind === "card") return t("portal_desk.resets.day_card");
    return mark.pool
      ? poolLine(t, "day_pool", mark.pool, language)
      : t("portal_desk.resets.day_direct");
  };
  return (
    <div className="dk-reset-strip">
      <div
        className="dk-reset-days"
        role="img"
        aria-label={summary}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const next = Math.floor(((event.clientX - box.left) / box.width) * days.length);
          setIndex(Math.max(0, Math.min(days.length - 1, next)));
        }}
        onPointerLeave={() => setIndex(null)}
        onClick={() => {
          if (day?.marks.length) onPick();
        }}
      >
        {days.map((item, at) => {
          const mark = item.marks.find((one) => one.kind === "direct") ?? item.marks[0];
          return (
            <span
              key={item.key}
              data-active={at === index ? "" : undefined}
              data-kind={mark?.kind}
              data-today={at === days.length - 1 ? "" : undefined}
              style={{ "--i": at } as CSSProperties}
            >
              {mark ? <Drop kind={mark.kind} /> : null}
            </span>
          );
        })}
      </div>
      <p className="dk-reset-read" aria-hidden="true">
        <span>{day ? formatDay(day.dayMs, language) : summary}</span>
        <span>{day ? read(day) : t("portal_desk.resets.today")}</span>
      </p>
    </div>
  );
}

function ResetRow({ mark }: { mark: ResetMark }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const { event, pool } = mark;
  const detail = event ? pickText(event.detail, language) : "";
  return (
    <li>
      <span className="dk-reset-icon" data-kind={mark.kind}>
        <Drop kind={mark.kind} />
      </span>
      <div>
        <p className="dk-reset-row">
          <strong>{formatDay(mark.dayMs, language)}</strong>
          <span>{t(`portal_desk.resets.kind.${mark.kind}`)}</span>
          <span className="dk-reset-proof">
            {pool
              ? poolLine(t, "row_pool", pool, language)
              : event
                ? t(`portal_desk.resets.confirmed.${event.confirmed}`)
                : null}
          </span>
        </p>
        {detail ? (
          <p className="dk-reset-detail" lang={textLang(language)} title={detail}>
            {detail}
          </p>
        ) : null}
      </div>
      {event?.url ? (
        <a
          className="dk-icon-btn"
          href={event.url}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={t("portal_desk.resets.original")}
          title={t("portal_desk.resets.original")}
        >
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      ) : null}
    </li>
  );
}

/**
 * 「Codex 官方有没有提前把额度回满」：先用我们自己的账号池回答（几点到的、到了多少），再说外面的预告和
 * 每一次的来历。上游的重置只回满账号，不动用户自己的限额，这点写在最下面。
 */
export function ResetPanel({ resets, now }: { resets: QuotaResets | undefined; now: number }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const language = i18n.resolvedLanguage;
  const marks = mergeResets(resets);
  const headline = resetHeadline(marks, now);
  const title = useHeadline(headline);
  if (!resets) return <Skeleton className="dk-resets-wait block" />;

  const gap = sentenceGap(language);
  const mark = headline.kind === "none" ? null : headline.mark;
  const echo = mark && headline.kind === "done" ? poolEcho(mark, Boolean(resets.pool), now) : null;
  const due = resets.pool?.next_due_at ? Date.parse(resets.pool.next_due_at) : Number.NaN;
  const news = resets.news;
  const upcoming = news?.upcoming;
  const deadline = upcoming?.deadline ? Date.parse(upcoming.deadline) : Number.NaN;
  const checked = news ? Date.parse(news.checked_at) : Number.NaN;
  const level =
    headline.kind === "rolling"
      ? headline.percent
      : headline.kind === "none"
        ? 18
        : (echo?.percent ?? 100);
  const recent = headline.kind === "rolling" || (headline.kind === "done" && headline.days <= 1);

  return (
    <section
      className="dk-resets"
      data-testid="portal-quota-resets"
      data-recent={recent ? "" : undefined}
      data-open={open ? "" : undefined}
      aria-labelledby={`${id}-title`}
    >
      <div className="dk-resets-main">
        <span
          className="dk-reset-well"
          aria-hidden="true"
          style={{ "--level": `${level}%` } as CSSProperties}
        >
          <Drop kind="direct" />
          <i />
        </span>
        <div className="dk-resets-say">
          <h3 id={`${id}-title`}>{title}</h3>
          <p>
            {headline.kind === "rolling"
              ? t("portal_desk.resets.echo.rolling", { percent: headline.percent })
              : null}
            {echo?.key ? t(`portal_desk.resets.echo.${echo.key}`, { percent: echo.percent }) : null}
            {mark && !mark.pool && mark.event && echo?.key !== "waiting"
              ? t(`portal_desk.resets.echo.${mark.event.confirmed}`)
              : null}
            {Number.isFinite(due) && due > now ? (
              <>
                {headline.kind === "none" ? null : gap}
                {t("portal_desk.resets.due", { time: formatMoment(due, now, language) })}
              </>
            ) : null}
          </p>
          {upcoming ? (
            <p className="dk-reset-next" title={pickText(upcoming.detail, language)}>
              <i aria-hidden="true" />
              <span>
                {!Number.isFinite(deadline)
                  ? t("portal_desk.resets.upcoming")
                  : t(
                      deadline > now
                        ? "portal_desk.resets.upcoming_by"
                        : "portal_desk.resets.upcoming_late",
                      { time: formatMoment(deadline, now, language) },
                    )}
              </span>
            </p>
          ) : null}
        </div>
        <ResetStrip days={resetDays(marks, now)} onPick={() => setOpen(true)} />
      </div>
      {marks.length > 0 ? (
        <div className="dk-reset-more" id={`${id}-list`} inert={!open}>
          <div>
            <ul className="dk-reset-list">
              {marks.slice(0, LISTED).map((item) => (
                <ResetRow key={item.id} mark={item} />
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      <footer className="dk-resets-foot">
        <p>
          {t("portal_desk.resets.not_yours")}
          {news ? (
            <>
              {gap}
              <a href={news.source_url} target="_blank" rel="noreferrer noopener">
                {t("portal_desk.resets.source")}
              </a>
              {gap}
              {Number.isFinite(checked)
                ? t(news.stale ? "portal_desk.resets.stale" : "portal_desk.resets.checked", {
                    time: formatMoment(checked, now, language),
                  })
                : null}
            </>
          ) : null}
        </p>
        {marks.length > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            onClick={() => setOpen((value) => !value)}
          >
            {t(open ? "portal_desk.resets.hide_list" : "portal_desk.resets.show_list")}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        ) : null}
      </footer>
    </section>
  );
}
