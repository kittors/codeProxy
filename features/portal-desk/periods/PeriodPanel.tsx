import {
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { formatInteger, formatUsd } from "@code-proxy/domain";
import { Skeleton } from "@code-proxy/ui";
import type { ResetPeriods, VendorPeriods } from "../data/resetPeriodsApi";
import { poolWindow, vendorName } from "../service/serviceView";
import { vendorTint } from "../shell/brand";
import {
  formatClock,
  formatDay,
  formatDayHeading,
  formatMoment,
  sentenceGap,
} from "../shell/deskTime";
import { SegSwitch } from "../shell/SegSwitch";
import { useIsPhone } from "../shell/useDeskSkin";
import { VendorMark } from "../shell/VendorMark";
import {
  barHeights,
  dropOf,
  formatShare,
  periodDays,
  periodSummary,
  startingVendor,
  startsRound,
  type DropKind,
  type PeriodDay,
} from "./periodsView";
import "../styles/periods.css";

/** 桌面画一个月，手机画两周：再多一格就窄得点不准。 */
const SHOWN = { desk: 30, phone: 14 };

function Drop({ kind, size }: { kind: DropKind; size: number }) {
  return (
    <svg
      viewBox="0 0 20 24"
      data-kind={kind}
      style={{ "--size": size.toFixed(2) } as CSSProperties}
      aria-hidden="true"
    >
      <path d="M10 1.5c.9 2.9 7.5 7.6 7.5 13.3a7.5 7.5 0 0 1-15 0C2.5 9.1 9.1 4.4 10 1.5Z" />
    </svg>
  );
}

/** 选中那天的一项：上面是说的什么，下面是多少。没有的写得浅。 */
function Reading({
  swatch,
  label,
  children,
  none,
}: {
  swatch: string;
  label: string;
  children: ReactNode;
  none?: boolean;
}) {
  return (
    <div data-none={none ? "" : undefined}>
      <dt>
        <i data-swatch={swatch} aria-hidden="true" />
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

/** own：自己那份按什么说，费用没给看时只说次数；null 是没有自己那份。 */
function DayReading({ day, own }: { day: PeriodDay; own: "cost" | "requests" | null }) {
  const { t, i18n } = useTranslation();
  const sent = (count: number) => t("portal_desk.periods.requests", { count, value: formatInteger(count) });
  const language = i18n.resolvedLanguage;
  const drop = dropOf(day);
  const { due, mine } = day;
  const ahead = day.when === "ahead";
  const reset =
    day.reset > 0
      ? day.early > 0
        ? t("portal_desk.periods.reset_early", {
            percent: formatShare(day.reset * 100, language),
            early: formatShare(day.early * 100, language),
          })
        : t("portal_desk.periods.reset_some", { percent: formatShare(day.reset * 100, language) })
      : due
        ? t("portal_desk.periods.due", {
            time: formatClock(due.atMs, language),
            percent: formatShare(due.returns, language),
          })
        : t(ahead ? "portal_desk.periods.due_none" : "portal_desk.periods.reset_none");
  return (
    <div className="dk-per-read" aria-live="polite">
      <p>{formatDayHeading(day.dayMs, Date.now(), language)}</p>
      <dl>
        <Reading swatch="pool" label={t("portal_desk.periods.pool")} none={!day.taken}>
          {ahead
            ? t("portal_desk.periods.not_yet")
            : day.taken === null
              ? t("portal_desk.periods.untracked")
              : formatShare(day.taken, language)}
        </Reading>
        {own ? (
          <Reading
            swatch="mine"
            label={t(own === "cost" ? "portal_desk.periods.mine" : "portal_desk.periods.mine_used")}
            none={!mine?.requests}
          >
            {ahead || !mine ? (
              t("portal_desk.periods.not_yet")
            ) : own === "cost" ? (
              <>
                {formatUsd(mine.cost ?? 0)}
                <small>{sent(mine.requests)}</small>
              </>
            ) : (
              sent(mine.requests)
            )}
          </Reading>
        ) : null}
        <Reading
          swatch={drop?.kind ?? (ahead ? "due" : "reset")}
          label={t("portal_desk.periods.reset")}
          none={!day.reset && !due}
        >
          {reset}
        </Reading>
      </dl>
    </div>
  );
}

/**
 * 一天一列：朝上是账号池那天用掉的，朝下是自己那天花的，顶上的水滴是重置。今天右边是接下来 7 天，
 * 空心的水滴是到期会回来的。指着、点着或用方向键走到哪天，上面就写哪天。
 */
function PeriodChart({
  days,
  picked,
  onPick,
  label,
}: {
  days: readonly PeriodDay[];
  picked: number;
  /** null：回到今天。 */
  onPick: (index: number | null) => void;
  label: string;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const pool = barHeights(days.map((day) => day.taken));
  const mine = barHeights(days.map((day) => day.mine?.cost ?? day.mine?.requests));
  const today = days.findIndex((day) => day.when === "today");
  const hasMine = days.some((day) => day.mine);
  const at = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const next = Math.floor(((event.clientX - box.left) / Math.max(1, box.width)) * days.length);
    return Math.max(0, Math.min(days.length - 1, next));
  };
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (by !== undefined) onPick(Math.max(0, Math.min(days.length - 1, picked + by)));
    else if (event.key === "Home") onPick(0);
    else if (event.key === "End") onPick(days.length - 1);
    else return;
    event.preventDefault();
  };
  return (
    <div
      className="dk-per-chart"
      style={{ "--count": days.length, "--today": today } as CSSProperties}
    >
      <div
        className="dk-per-days"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={picked + 1}
        aria-valuetext={formatDay(days[picked].dayMs, language)}
        data-mine={hasMine ? "" : undefined}
        onKeyDown={onKey}
        onPointerDown={(event) => onPick(at(event))}
        onPointerMove={(event) => onPick(at(event))}
        onPointerLeave={(event) => {
          // 手指抬起来也算离开，点过的那天要留着。
          if (event.pointerType === "mouse") onPick(null);
        }}
      >
        {days.map((day, index) => {
          const drop = dropOf(day);
          return (
            <span
              key={index}
              data-when={day.when}
              data-active={index === picked ? "" : undefined}
              data-round={startsRound(day) ? "" : undefined}
              data-blank={day.when !== "ahead" && day.taken === null ? "" : undefined}
              style={
                {
                  "--i": index,
                  "--pool": pool[index].toFixed(3),
                  "--mine": mine[index].toFixed(3),
                } as CSSProperties
              }
            >
              <b>
                {drop ? <Drop kind={drop.kind} size={0.5 + 0.5 * Math.sqrt(drop.share)} /> : null}
              </b>
              <i data-lane="pool" />
              <i data-lane="mine" />
            </span>
          );
        })}
      </div>
      <p className="dk-per-axis" aria-hidden="true">
        <span>{formatDay(days[0].dayMs, language)}</span>
        {today >= 0 ? <span data-today="">{t("portal_desk.periods.today")}</span> : null}
        <span>{formatDay(days[days.length - 1].dayMs, language)}</span>
      </p>
    </div>
  );
}

function VendorSwitch({
  vendors,
  value,
  onChange,
}: {
  vendors: readonly VendorPeriods[];
  value: string;
  onChange: (vendor: string) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <SegSwitch
      label={t("portal_desk.periods.vendors")}
      value={value}
      onChange={onChange}
      options={vendors.map((item) => {
        const name = vendorName(item.vendor) ?? t("portal_desk.vendor_other");
        const used =
          item.used_percent === undefined
            ? ""
            : formatShare(item.used_percent, i18n.resolvedLanguage);
        return {
          value: item.vendor,
          label: used ? `${name} ${used}` : name,
          icon: (
            <span className="dk-per-vendor" title={name}>
              <VendorMark id={item.vendor} size={16} />
              {used}
            </span>
          ),
        };
      })}
    />
  );
}

/**
 * 「大家共用的账号池，额度走到这一轮的哪了」：用掉多少、什么时候回来多少，以及自己在同一段时间里用了
 * 多少。只有占比，不写账号数和总金额；没有权限时整块都不出现。
 */
export function PeriodPanel({ periods, now }: { periods: ResetPeriods | undefined; now: number }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const phone = useIsPhone();
  const language = i18n.resolvedLanguage;
  const [chosen, setChosen] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const vendors = periods?.vendors;
  const vendor = useMemo(() => {
    if (!vendors?.length) return null;
    const wanted = chosen ?? startingVendor(vendors);
    return vendors.find((item) => item.vendor === wanted) ?? vendors[0];
  }, [chosen, vendors]);
  const days = useMemo(
    () => (periods && vendor ? periodDays(periods, vendor, phone ? SHOWN.phone : SHOWN.desk) : []),
    [periods, phone, vendor],
  );
  if (!periods) return <Skeleton className="dk-per-wait block" />;
  if (!vendor || days.length === 0) return null;

  const summary = periodSummary(vendor, days, now);
  const name = vendorName(vendor.vendor) ?? t("portal_desk.vendor_other");
  const span = poolWindow({ window_key: "", window_seconds: vendor.window_seconds });
  const today = days.findIndex((day) => day.when === "today");
  const index = picked !== null && picked < days.length ? picked : Math.max(0, today);
  const gap = sentenceGap(language);
  const title =
    summary.used === undefined
      ? t("portal_desk.periods.title_plain", { name })
      : t(`portal_desk.periods.title_${span === "month" ? "month" : "week"}`, {
          name,
          percent: formatShare(summary.used, language),
        });
  const { mine, next } = summary;
  const since = periods.tracked_since
    ? new Date(`${periods.tracked_since}T00:00`).getTime()
    : Number.NaN;
  return (
    <section
      className="dk-per dk-branded"
      style={vendorTint(vendor.vendor)}
      data-testid="portal-reset-periods"
      aria-labelledby={`${id}-title`}
    >
      <header>
        <span className="dk-per-icon dk-tile" aria-hidden="true">
          {vendorName(vendor.vendor) ? <VendorMark id={vendor.vendor} size={20} /> : null}
        </span>
        <div className="dk-per-say">
          <h3 id={`${id}-title`}>{title}</h3>
          <p>
            {next
              ? t(
                  summary.total - next.returns >= 1
                    ? "portal_desk.periods.next_more"
                    : "portal_desk.periods.next",
                  {
                    time: formatMoment(next.atMs, now, language),
                    percent: formatShare(next.returns, language),
                    total: formatShare(summary.total, language),
                  },
                )
              : t("portal_desk.periods.next_none")}
            {mine ? (
              <>
                {gap}
                {t(
                  `portal_desk.periods.${mine.round ? "mine_round" : "mine_week"}${mine.cost === undefined ? "_plain" : ""}`,
                  {
                    cost: formatUsd(mine.cost ?? 0),
                    requests: t("portal_desk.periods.requests", {
                      count: mine.requests,
                      value: formatInteger(mine.requests),
                    }),
                  },
                )}
              </>
            ) : null}
          </p>
        </div>
        {vendors && vendors.length > 1 ? (
          <VendorSwitch vendors={vendors} value={vendor.vendor} onChange={setChosen} />
        ) : null}
      </header>
      <DayReading
        day={days[index]}
        own={vendor.mine ? (vendor.mine.cost.length > 0 ? "cost" : "requests") : null}
      />
      <PeriodChart
        days={days}
        picked={index}
        onPick={setPicked}
        label={t("portal_desk.periods.chart", { name })}
      />
      <p className="dk-per-foot">
        {t("portal_desk.periods.foot")}
        {Number.isFinite(since) && since > days[0].dayMs ? (
          <>
            {gap}
            {t("portal_desk.periods.since", { date: formatDay(since, language) })}
          </>
        ) : null}
      </p>
    </section>
  );
}
