import { useId, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { formatDurationMs } from "@code-proxy/domain";
import { ScrollFade } from "@code-proxy/ui";
import { ChevronDown } from "@code-proxy/ui/icons";
import { VendorMark } from "../shell/VendorMark";
import { useIsPhone } from "../shell/useDeskSkin";
import type {
  ServiceHour,
  ServicePool,
  ServiceState,
  ServiceStatus,
  ServiceVendor,
} from "../data/serviceStatusApi";
import { vendorTint } from "../shell/brand";
import { formatClock, formatMoment, sentenceGap } from "../shell/deskTime";
import { prefersReducedMotion } from "../shell/motion";
import { LoadMeter } from "./LoadMeter";
import {
  poolTone,
  poolWindow,
  serviceHeadline,
  sortVendors,
  tightestPool,
  vendorName,
} from "./serviceView";
import "../styles/service.css";

/** 成功率向下取一位小数：99.96% 写成 100% 就看不出有失败。 */
const formatRate = (value: number, language?: string) =>
  `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(Math.floor(value * 10) / 10)}%`;

/**
 * 近 24 小时：每根是一小时，高度是忙闲（相对这一家最忙的那小时），颜色是那小时好不好。
 * 指着哪根，下面那行就写哪一小时的情况，不另外弹气泡。
 */
function DayStrip({ hours, name }: { hours: readonly ServiceHour[]; name: string }) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState<number | null>(null);
  const language = i18n.resolvedLanguage;
  const hour = index === null ? null : hours[index];
  return (
    <div className="dk-strip">
      <div
        className="dk-strip-bars"
        role="img"
        aria-label={t("portal_desk.strip_label", { name })}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const next = Math.floor(((event.clientX - box.left) / box.width) * hours.length);
          setIndex(Math.max(0, Math.min(hours.length - 1, next)));
        }}
        onPointerLeave={() => setIndex(null)}
      >
        {hours.map((item, at) => (
          <i
            key={item.start}
            data-state={item.state}
            data-active={at === index ? "" : undefined}
            style={{
              height:
                item.state === "idle"
                  ? undefined
                  : `${Math.round(18 + Math.min(1, item.activity) * 82)}%`,
            }}
          />
        ))}
      </div>
      <p className="dk-strip-read">
        {hour ? (
          <>
            <span>{formatMoment(Date.parse(hour.start), Date.now(), language)}</span>
            <span>
              {hour.success_rate === undefined
                ? t("portal_desk.hour_idle")
                : t("portal_desk.hour_rate", { rate: formatRate(hour.success_rate, language) })}
            </span>
          </>
        ) : (
          <>
            <span>{t("portal_desk.strip_from")}</span>
            <span>{t("portal_desk.strip_to")}</span>
          </>
        )}
      </p>
    </div>
  );
}

function PoolLine({ pool }: { pool: ServicePool }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const now = Date.now();
  const percent = Math.max(0, Math.min(100, pool.remaining_percent));
  const reset = pool.earliest_reset_at ? Date.parse(pool.earliest_reset_at) : Number.NaN;
  const runsOut = pool.projected_exhaustion_at
    ? Date.parse(pool.projected_exhaustion_at)
    : Number.NaN;
  return (
    <li className="dk-pool" data-tone={poolTone(percent)}>
      <span className="dk-pool-name">{t(`portal_desk.pool_window.${poolWindow(pool)}`)}</span>
      <span className="dk-pool-bar" aria-hidden="true">
        <i style={{ scale: `${percent / 100} 1` }} />
      </span>
      <span className="dk-pool-left">
        {t("portal_desk.pool_left", { percent: Math.floor(percent) })}
      </span>
      {Number.isFinite(runsOut) && runsOut > now ? (
        <small data-warn="">
          {t("portal_desk.pool_runs_out", { time: formatMoment(runsOut, now, language) })}
        </small>
      ) : Number.isFinite(reset) && reset > now ? (
        <small>{t("portal_desk.pool_refills", { time: formatMoment(reset, now, language) })}</small>
      ) : null}
    </li>
  );
}

function VendorRow({
  vendor,
  open,
  onToggle,
  onUnfolded,
}: {
  vendor: ServiceVendor;
  open: boolean;
  onToggle: () => void;
  onUnfolded: (row: HTMLElement) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const id = useId();
  const name = vendorName(vendor.id) ?? t("portal_desk.vendor_other");
  const pool = tightestPool(vendor);
  const gap = sentenceGap(language);
  const since = vendor.since ? Date.parse(vendor.since) : Number.NaN;
  return (
    <li
      className="dk-vendor dk-branded"
      data-state={vendor.state}
      data-open={open ? "" : undefined}
      style={vendorTint(vendor.id)}
    >
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="dk-vendor-icon dk-tile">
          {vendorName(vendor.id) ? <VendorMark id={vendor.id} size={20} /> : null}
          <i className="dk-lamp" data-state={vendor.state} aria-hidden="true" />
        </span>
        <span className="dk-vendor-name">
          {name}
          <small>
            {vendor.state === "operational" && pool
              ? t("portal_desk.pool_short", { percent: Math.floor(pool.remaining_percent) })
              : t(`portal_desk.state.${vendor.state}`)}
          </small>
        </span>
        <span className="dk-vendor-spark" aria-hidden="true">
          {vendor.hours.map((hour, index) => (
            <i
              key={hour.start}
              data-state={hour.state}
              style={
                {
                  "--i": index,
                  height:
                    hour.state === "idle"
                      ? undefined
                      : `${Math.round(24 + Math.min(1, hour.activity) * 76)}%`,
                } as CSSProperties
              }
            />
          ))}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div
        className="dk-vendor-more"
        id={id}
        inert={!open}
        onTransitionEnd={(event) => {
          const { currentTarget: more, target, propertyName } = event;
          if (open && target === more && propertyName === "grid-template-rows" && more.parentElement)
            onUnfolded(more.parentElement);
        }}
      >
        <div>
          <p className="dk-vendor-facts">
            {vendor.success_rate === undefined
              ? t("portal_desk.vendor_quiet")
              : t(
                  vendor.window_minutes <= 15
                    ? "portal_desk.vendor_rate_recent"
                    : "portal_desk.vendor_rate_hour",
                  {
                    rate: formatRate(vendor.success_rate, language),
                  },
                )}
            {vendor.first_token_ms ? (
              <>
                {gap}
                {t("portal_desk.vendor_first_token", {
                  time: formatDurationMs(vendor.first_token_ms, { fixedSecondsDigits: 1 }),
                })}
              </>
            ) : null}
            {(vendor.state === "degraded" || vendor.state === "down") && Number.isFinite(since) ? (
              <>
                {gap}
                {t("portal_desk.vendor_since", { time: formatMoment(since, Date.now(), language) })}
              </>
            ) : null}
          </p>
          <DayStrip hours={vendor.hours} name={name} />
          {vendor.pools?.length ? (
            <>
              <h4 className="dk-vendor-sub">{t("portal_desk.pool_title")}</h4>
              <ul className="dk-pools">
                {vendor.pools.map((item) => (
                  <PoolLine key={item.window_key} pool={item} />
                ))}
              </ul>
              {vendor.available_percent !== undefined && vendor.available_percent < 100 ? (
                <p className="dk-vendor-note">
                  {t("portal_desk.pool_available", {
                    percent: Math.round(vendor.available_percent),
                  })}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const LAMP: Record<ReturnType<typeof serviceHeadline>["kind"], ServiceState> = {
  ok: "operational",
  idle: "idle",
  "some-slow": "degraded",
  "some-down": "down",
  "all-down": "down",
};

/** 名单上下两端各虚化多长。 */
const FADE = 56;
/** 展开的那家离名单两端至少留这么远，头尾不落在虚化里。 */
const CLEAR = 40;

/** 名单滚得动时，把刚展开的那家带进视野；只动名单，不动整页。 */
function revealRow(list: HTMLElement | null, row: HTMLElement) {
  if (!list || list.scrollHeight <= list.clientHeight) return;
  const view = list.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  const above = box.top - view.top - CLEAR;
  const below = box.bottom - view.bottom + CLEAR;
  const top = above < 0 ? above : Math.max(0, Math.min(below, above));
  if (top) list.scrollBy({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

/**
 * 「现在能不能用」：一句结论、每家上游一行，点开看成功率、首字、近 24 小时和账号池剩余。
 * 有问题的那家默认展开——用户多半就是因为请求失败才来看的，不该让他自己找。
 * 只有一家时没有可挑的，电脑上也直接展开；手机上收着，不把下面的内容推远。
 */
export function ServicePanel({ status }: { status: ServiceStatus }) {
  const { t, i18n } = useTranslation();
  const list = useRef<HTMLDivElement | null>(null);
  const isPhone = useIsPhone();
  const vendors = sortVendors(status.vendors ?? []);
  const headline = serviceHeadline(status);
  const troubled =
    vendors.find((vendor) => vendor.state === "down" || vendor.state === "degraded")?.id ?? null;
  const only = vendors.length === 1 && !isPhone ? vendors[0].id : null;
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const open = picked === undefined ? (troubled ?? only) : picked;
  const names = headline.vendors
    .slice(0, 2)
    .map((id) => vendorName(id) ?? t("portal_desk.vendor_other"))
    .join(t("portal_desk.name_joiner"));
  const generated = status.generated_at ? Date.parse(status.generated_at) : Number.NaN;

  return (
    <section
      className="dk-service"
      data-testid="portal-service-status"
      data-state={LAMP[headline.kind]}
      aria-labelledby="dk-service-title"
    >
      <header className="dk-service-head">
        <div>
          <h3 id="dk-service-title" className="dk-service-title">
            <i className="dk-lamp" data-state={LAMP[headline.kind]} aria-hidden="true" />
            {t(`portal_desk.headline.${headline.kind}`, { names })}
          </h3>
          <p className="dk-dim">
            {Number.isFinite(generated)
              ? t("portal_desk.status_at", { time: formatClock(generated, i18n.resolvedLanguage) })
              : null}
          </p>
        </div>
      </header>
      {status.load_percent === undefined ? null : <LoadMeter percent={status.load_percent} />}
      {vendors.length > 0 ? (
        <div className="dk-vendor-list">
          <ScrollFade ref={list} overlayScrollbar fadeSize={FADE} overscroll="chain">
            <ul className="dk-vendors">
              {vendors.map((vendor) => (
                <VendorRow
                  key={vendor.id}
                  vendor={vendor}
                  open={open === vendor.id}
                  onToggle={() => setPicked(open === vendor.id ? null : vendor.id)}
                  onUnfolded={(row) => revealRow(list.current, row)}
                />
              ))}
            </ul>
          </ScrollFade>
        </div>
      ) : (
        <p className="dk-service-quiet">{t("portal_desk.no_vendors")}</p>
      )}
    </section>
  );
}
