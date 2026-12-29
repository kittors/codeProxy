import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { NumberFlow } from "@code-proxy/ui";
import { RefreshCw } from "@code-proxy/ui/icons";
import { formatInteger } from "@code-proxy/domain";
import type { ServiceState } from "../data/serviceStatusApi";
import type { PortalDisplay } from "../data/types";
import { describeReset, formatClock, formatMoment } from "../shell/deskTime";
import { useThumb } from "../shell/useThumb";
import type { RouterMood } from "./RouterFace";
import { WaterTank, type WaterTankHandle } from "./WaterTank";
import { placeWords, type WordPlacement } from "./placeWords";
import { formatLeft, formatSpent } from "./quotaFormat";
import { waterline } from "./waterSurface";
import {
  quotaPace,
  quotaTone,
  tightestReading,
  type QuotaPace,
  type QuotaReading,
} from "./quotaReadings";

export interface TankSpend {
  /** 今天花了多少；没有额度上限时水箱里显示它。 */
  today: number | null;
  recentDaily: number | null;
}

export interface TankExpiry {
  expired: boolean;
  soon: boolean;
  text: string;
}

const METRIC = { usd: "cost", requests: "requests", tokens: "tokens" } as const;
const USED_OF: Record<QuotaReading["unit"], string> = {
  usd: "portal_desk.used_of",
  requests: "portal_desk.used_of_count",
  tokens: "portal_desk.used_of_tokens",
};

/** 没有上限时水总是满的。 */
const UNLIMITED_LEVEL = 0.94;
/** 有额度没给看：水位说明不了什么，停在一半。 */
const PRIVATE_LEVEL = 0.5;
/** 还没读到额度时先停在低处，读到了再涨上去。 */
const WAITING_LEVEL = 0.16;

function moodOf(
  reading: QuotaReading | null,
  service: ServiceState | null,
  busy: boolean,
): RouterMood {
  if (busy) return "reading";
  if ((reading && quotaTone(reading) === "out") || service === "down") return "down";
  if ((reading && quotaTone(reading) === "low") || service === "degraded") return "worried";
  if (!reading || reading.left > 0.6) return "happy";
  return "calm";
}

/** 第一次出现时从 0 滚上来，之后跟着真实值滚。 */
function useCountUp(value: number, ready: boolean): number {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (ready) setShown(value);
  }, [ready, value]);
  return shown;
}

/** 量出箱子和两块字的高度，算水面该停在哪、字该让到哪。量不到（还没排版）时按比例放水。 */
function useWordPlacement(root: RefObject<HTMLElement | null>, level: number, key: string) {
  const [placed, setPlaced] = useState<WordPlacement | null>(null);
  useLayoutEffect(() => {
    const tank = root.current?.querySelector<HTMLElement>(".dk-tank");
    if (!tank || typeof ResizeObserver === "undefined") return;
    const main = tank.querySelector<HTMLElement>(".dk-tank-main");
    const foot = tank.querySelector<HTMLElement>(".dk-tank-foot");
    const box = (node: HTMLElement) => ({ top: node.offsetTop, height: node.offsetHeight });
    const measure = () => {
      const height = tank.clientHeight;
      if (!main || height <= 0) return;
      const next = placeWords(height * (1 - waterline(level)), box(main), foot ? box(foot) : null);
      setPlaced((last) =>
        last &&
        last.surface === next.surface &&
        last.mainShift === next.mainShift &&
        last.footShift === next.footShift
          ? last
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    for (const node of [tank, main, foot]) if (node) observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, [root, level, key]);
  return placed;
}

/**
 * 额度水箱：还剩多少额度，水就有多高。页面上唯一做成实物的大件。
 *
 * 默认停在最先卡住用户的那一格（tightestReading）：请求要同时过每一道额度，剩得最少的那道才是
 * 「还能用多少」。用户点了别的周期就一直停在那一格，刷新数据不会把它跳走。
 */
export function QuotaTank({
  readings,
  spend,
  display,
  shared,
  service,
  loading,
  refreshing,
  onRefresh,
  expiry,
  expiryAction,
  now,
}: {
  readings: readonly QuotaReading[];
  spend: TankSpend;
  /** 哪些数字给看；旧后端没有，都给看。 */
  display?: PortalDisplay;
  /** 查的 Key 自己没设上限，但和账号里的其他 Key 共用一份有上限的额度：不能说成「没有上限」。 */
  shared?: boolean;
  service: ServiceState | null;
  /** 第一次读额度，还没有可显示的数。 */
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  expiry?: TankExpiry | null;
  expiryAction?: ReactNode;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLElement | null>(null);
  const tank = useRef<WaterTankHandle | null>(null);
  const periods = useRef<HTMLDivElement | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const tightest = useMemo(() => tightestReading(readings), [readings]);
  const active = readings.find((item) => item.key === picked) ?? tightest ?? null;
  const bothScopes =
    readings.some((item) => item.scope === "account") &&
    readings.some((item) => item.scope === "key");
  // 一道额度都没读到，可能是真没设，也可能是没给看：后一种不能说成「没有上限」。
  const withheld = Boolean(display && !(display.balance && display["requests-left"]));
  const showsToday = display?.["today-usage"] !== false;
  const mixedUnits = readings.some((item) => item.unit !== readings[0].unit);
  const language = i18n.resolvedLanguage;
  const pace = active ? quotaPace(active, now, spend.recentDaily) : null;
  const tone = active && !loading ? quotaTone(active) : "ok";
  const amount = useCountUp(active ? active.remaining : (spend.today ?? 0), !loading);
  useThumb(periods, '[aria-pressed="true"]', [active?.key, ...readings.map((item) => item.key)].join());
  // 一排摆不下时，选中的那格要滑进视野；只动这一排，不动整页。
  useEffect(() => {
    const row = periods.current;
    const button = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !button || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo?.({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior: "smooth" });
  }, [active?.key]);

  // 换了查询对象，原来选中的那一格可能不存在了。
  useEffect(() => {
    if (picked && !readings.some((item) => item.key === picked)) setPicked(null);
  }, [picked, readings]);

  const paceText = (value: QuotaPace) => {
    if (value.kind === "runs-out")
      return t("portal_desk.pace_runs_out", { time: formatMoment(value.atMs, now, language) });
    if (value.kind === "days")
      return t("portal_desk.pace_days", { days: formatInteger(value.days) });
    return t("portal_desk.pace_lasts");
  };
  const resetText = active ? describeReset(active, now, language, t) : null;
  const unit = active?.unit ?? "usd";
  const format = active
    ? (value: number) => formatLeft(unit, value)
    : (value: number) => formatSpent("usd", value);
  // 每次读到新的（包括每分钟自己读的那次）都记下时间，写在刷新键旁边。
  const [readAt, setReadAt] = useState<number | null>(null);
  useEffect(() => {
    if (!loading && !refreshing) setReadAt(Date.now());
  }, [readings, spend, loading, refreshing]);
  const long = format(active ? active.remaining : (spend.today ?? 0)).length > 8;

  const level = loading ? WAITING_LEVEL : active ? active.left : withheld ? PRIVATE_LEVEL : UNLIMITED_LEVEL;
  const placed = useWordPlacement(root, level, loading ? "loading" : (active?.key ?? "unlimited"));

  // 只有一道额度时没有可切的，水箱下面就不摆东西：还剩多少，水位和箱里的字已经说清了。
  const hasBar = readings.length > 1 || Boolean(expiry) || Boolean(expiryAction);

  const noQuota = t(
    withheld ? "portal_desk.quota_private" : shared ? "portal_desk.limit_shared" : "portal_desk.no_limit",
  );
  /** 水上水下各画一遍，读屏只读水上那遍。 */
  const words = (submerged: boolean) =>
    loading ? (
      <div className="dk-tank-main" role={submerged ? undefined : "status"}>
        <p className="dk-tank-title">{t("portal_desk.reading_quota")}</p>
      </div>
    ) : (
      <>
        <div
          className="dk-tank-main"
          data-testid={
            submerged
              ? undefined
              : active
                ? `api-key-lookup-quota-${active.key}`
                : withheld
                  ? "portal-quota-private"
                  : "portal-quota-unlimited"
          }
        >
          <p className="dk-tank-title">
            {active
              ? t(`portal_desk.${tone === "out" ? "out_title" : "left_title"}.${active.period}`)
              : showsToday
                ? t("portal_desk.today_spent")
                : noQuota}
          </p>
          {active || showsToday ? (
            <p className="dk-tank-amount" data-long={long ? "" : undefined}>
              <NumberFlow value={amount} format={format} />
              {unit === "usd" ? null : <small>{t(`portal_desk.unit.${unit}`)}</small>}
            </p>
          ) : null}
        </div>
        <p className="dk-tank-foot">
          <span>
            {active
              ? t(USED_OF[active.unit], {
                  used: formatSpent(active.unit, active.used),
                  limit: formatSpent(active.unit, active.limit),
                })
              : showsToday
                ? noQuota
                : null}
          </span>
          {pace && tone !== "out" ? <span>{paceText(pace)}</span> : null}
          {resetText ? <span>{resetText}</span> : null}
        </p>
      </>
    );

  return (
    <section
      ref={root}
      className="dk-quota"
      style={
        placed
          ? ({ "--main-shift": `${placed.mainShift}px`, "--foot-shift": `${placed.footShift}px` } as CSSProperties)
          : undefined
      }
      data-tone={tone}
      data-busy={refreshing ? "" : undefined}
      data-testid="portal-quota"
      aria-label={t("portal_desk.deck_label")}
    >
      <WaterTank
        ref={tank}
        level={level}
        top={placed?.surface}
        tone={tone}
        mood={moodOf(active ?? null, service, loading)}
        busy={loading || refreshing}
      >
        {words}
      </WaterTank>
      <button
        type="button"
        className="dk-tank-refresh"
        data-refresh=""
        onClick={() => {
          tank.current?.splash(0.5, 4);
          onRefresh();
        }}
        disabled={refreshing}
        aria-label={t("common.refresh")}
      >
        <span aria-hidden="true">
          <span>
            {readAt === null
              ? t("common.refresh")
              : t("portal_desk.status_at", { time: formatClock(readAt, language) })}
          </span>
        </span>
        <RefreshCw size={16} className={refreshing ? "dk-spin" : undefined} aria-hidden="true" />
      </button>
      {active && !loading ? (
        <span
          className="sr-only"
          role="meter"
          aria-label={t(`portal_desk.left_title.${active.period}`)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(active.left * 100)}
        />
      ) : null}

      {hasBar ? (
        <div className="dk-quota-bar">
          {readings.length > 1 ? (
            <div
              ref={periods}
              className="dk-periods"
              data-many={readings.length > 4 ? "" : undefined}
              role="group"
              aria-label={t("portal_desk.keys_label")}
            >
              <span className="dk-thumb" aria-hidden="true" />
              {readings.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={item.key === active?.key}
                  data-tone={quotaTone(item)}
                  onClick={() => {
                    setPicked(item.key);
                    // 已经选中的再点一下，水也要有反应。
                    if (item.key === active?.key) tank.current?.splash(0.2, 4);
                  }}
                >
                  <i className="dk-vial" aria-hidden="true">
                    <b style={{ height: `${Math.max(item.remaining > 0 ? 12 : 0, item.left * 100)}%` }} />
                  </i>
                  <span className="dk-period-name">
                    {bothScopes || mixedUnits ? (
                      <small>
                        {bothScopes && item.scope ? t(`apikey_lookup.${item.scope}_scope`) : null}
                        {bothScopes && mixedUnits ? " " : null}
                        {mixedUnits ? t(`portal_desk.metric.${METRIC[item.unit]}`) : null}
                      </small>
                    ) : null}
                    {t(`portal_desk.period.${item.period}`)}
                  </span>
                  <span className="dk-period-left">
                    {t("portal_desk.key_left", { percent: Math.floor(item.left * 100) })}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {expiry || expiryAction ? (
            <div className="dk-plan">
              {expiry ? (
                <p
                  className="dk-expiry"
                  data-tone={expiry.expired ? "out" : expiry.soon ? "low" : "ok"}
                  data-testid="portal-expiry"
                >
                  {expiry.text}
                </p>
              ) : null}
              {expiryAction}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
