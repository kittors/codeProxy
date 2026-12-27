import { useId, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { formatDurationMs } from "@code-proxy/domain";
import { ChevronDown } from "@code-proxy/ui/icons";
import { VendorMark } from "../shell/VendorMark";
import type {
  ServiceHour,
  ServicePool,
  ServiceState,
  ServiceStatus,
  ServiceVendor,
} from "../data/serviceStatusApi";
import { vendorTint } from "../shell/brand";
import { formatClock, formatMoment, sentenceGap } from "../shell/deskTime";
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
}: {
  vendor: ServiceVendor;
  open: boolean;
  onToggle: () => void;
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
      <div className="dk-vendor-more" id={id} inert={!open}>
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

/**
 * 「现在能不能用」：一句结论、每家上游一行，点开看成功率、首字、近 24 小时和账号池剩余。
 * 有问题的那家默认展开——用户多半就是因为请求失败才来看的，不该让他自己找。
 */
export function ServicePanel({ status }: { status: ServiceStatus }) {
  const { t, i18n } = useTranslation();
  const vendors = sortVendors(status.vendors ?? []);
  const headline = serviceHeadline(status);
  const troubled =
    vendors.find((vendor) => vendor.state === "down" || vendor.state === "degraded")?.id ?? null;
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const open = picked === undefined ? troubled : picked;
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
        <ul className="dk-vendors">
          {vendors.map((vendor) => (
            <VendorRow
              key={vendor.id}
              vendor={vendor}
              open={open === vendor.id}
              onToggle={() => setPicked(open === vendor.id ? null : vendor.id)}
            />
          ))}
        </ul>
      ) : (
        <p className="dk-service-quiet">{t("portal_desk.no_vendors")}</p>
      )}
    </section>
  );
}

/** 管理员写给大家的话：一封信，和加载画面里小路由器送的是同一种。 */
export function ServiceNotice({ status }: { status: ServiceStatus | null }) {
  const { t, i18n } = useTranslation();
  const text = status?.notice?.trim();
  if (!text) return null;
  const at = status?.notice_at ? Date.parse(status.notice_at) : Number.NaN;
  return (
    <aside
      className="dk-letter"
      data-testid="portal-service-notice"
      aria-label={t("portal_desk.notice_label")}
    >
      <svg viewBox="0 0 34 24" aria-hidden="true">
        <path d="M2.5 2.5c9.6-.8 19.3-.8 29 0 .7 6.3.7 12.7 0 19-9.7.8-19.4.8-29 0-.7-6.3-.7-12.7 0-19Z" />
        <path d="M3.5 3.5c4 4 8.5 7.5 13.5 10.2 5-2.7 9.5-6.2 13.5-10.2" />
      </svg>
      <p>{text}</p>
      {Number.isFinite(at) ? (
        <time dateTime={status?.notice_at}>
          {formatMoment(at, Date.now(), i18n.resolvedLanguage)}
        </time>
      ) : null}
    </aside>
  );
}
