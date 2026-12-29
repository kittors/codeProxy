import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatCompactNumber, formatInteger, formatUsd } from "@code-proxy/domain";
import { VendorMark } from "../shell/VendorMark";
import { NumberFlow, Skeleton } from "@code-proxy/ui";
import { showsCosts, type ChartDataResponse } from "../data/types";
import { vendorTint, paletteTint } from "../shell/brand";
import { formatDayHeading } from "../shell/deskTime";
import { SpendTiles, formatMetric } from "./SpendTiles";
import {
  buildSpendDays,
  rankShares,
  type RankedShare,
  type SpendDay,
  type SpendMetric,
} from "./spendSeries";
import { YearCalendar } from "./YearCalendar";
import "../styles/spend.css";

const TOP = 6;

/**
 * 每天一根柱。指着、点着或用键盘走到哪天，那根就亮起来、上面写那天的数；默认停在今天。
 * 每根都是按钮：手机上点一下就行，不需要悬停。
 */
function DayBars({
  days,
  metric,
  costs,
  now,
}: {
  days: readonly SpendDay[];
  metric: SpendMetric;
  costs: boolean;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  // 柱子从 0 长上来：先画一帧空的，再给真实高度。
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setGrown(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const language = i18n.resolvedLanguage;
  const active = days.find((day) => day.date === picked) ?? days[days.length - 1];
  const top = Math.max(...days.map((day) => day[metric]), 0);
  // 日期只写首尾和中间几处，30 天时一根柱一个日期会挤成一片。
  const every = Math.max(1, Math.ceil(days.length / (days.length > 14 ? 5 : 7)));
  const shortDay = new Intl.DateTimeFormat(language, { month: "numeric", day: "numeric" });
  return (
    <div className="dk-days" data-metric={metric}>
      <p className="dk-days-read">
        <strong>
          <NumberFlow
            key={metric}
            value={active[metric]}
            format={(value) => formatMetric(metric, value)}
          />
        </strong>
        <span>{formatDayHeading(active.atMs, now, language)}</span>
        <span className="dk-dim">
          {metric === "cost" || (!costs && metric === "tokens")
            ? t("portal_desk.day_requests", { requests: formatInteger(active.requests) })
            : costs
              ? t("portal_desk.day_cost", { cost: formatUsd(active.cost) })
              : t("portal_desk.day_tokens", { tokens: formatCompactNumber(active.tokens) })}
        </span>
      </p>
      <div
        className="dk-bars"
        data-dense={days.length > 14 ? "" : undefined}
        style={{ "--days": days.length } as CSSProperties}
        onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
      >
        {days.map((day, index) => (
          <button
            key={day.date}
            type="button"
            data-active={day.date === active.date ? "" : undefined}
            style={{ "--i": index } as CSSProperties}
            aria-label={`${formatDayHeading(day.atMs, now, language)} ${formatMetric(metric, day[metric])}`}
            onPointerEnter={() => setPicked(day.date)}
            onFocus={() => setPicked(day.date)}
            onClick={() => setPicked(day.date)}
          >
            <span className="dk-bar">
              <i
                style={{
                  height:
                    grown && top > 0
                      ? `${Math.max(day[metric] > 0 ? 3 : 0, (day[metric] / top) * 100)}%`
                      : 0,
                }}
              />
            </span>
            <span className="dk-bar-date" aria-hidden="true">
              {(days.length - 1 - index) % every === 0 ? shortDay.format(day.atMs) : ""}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 排行：整行就是一根条，长度是它占的份额，颜色是厂商自己的颜色。 */
function RankList({
  title,
  items,
  metric,
  icon,
  wide = false,
}: {
  title: string;
  items: readonly RankedShare[];
  metric: SpendMetric;
  icon?: (id: string) => ReactNode;
  /** 占整行时排成几列。 */
  wide?: boolean;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, TOP);
  return (
    <div className="dk-rank" data-wide={wide ? "" : undefined}>
      <h4>{title}</h4>
      {items.length === 0 ? (
        <p className="dk-dim">{t("portal_desk.nothing_used")}</p>
      ) : (
        <ol>
          {shown.map((item, index) => (
            <li
              key={item.id}
              className="dk-branded"
              data-icon={icon ? "" : undefined}
              style={
                {
                  ...(icon ? vendorTint(item.id) : paletteTint(item.id)),
                  "--i": index,
                  "--len": item.length,
                } as CSSProperties
              }
            >
              <span className="dk-rank-bar" aria-hidden="true" />
              <span className="dk-rank-name">
                {icon?.(item.id)}
                <span title={item.name}>{item.name}</span>
              </span>
              <span className="dk-rank-value">
                <NumberFlow
                  key={metric}
                  value={item.value}
                  format={(value) => formatMetric(metric, value)}
                />
                <small>{item.share < 0.01 ? "<1%" : `${Math.round(item.share * 100)}%`}</small>
              </span>
            </li>
          ))}
        </ol>
      )}
      {items.length > TOP ? (
        <button type="button" className="dk-more" onClick={() => setAll((value) => !value)}>
          {all
            ? t("portal_desk.show_less")
            : t("portal_desk.show_more", { total: items.length - TOP })}
        </button>
      ) : null}
    </div>
  );
}

function SpendSkeleton() {
  return (
    <div className="grid gap-6" aria-hidden="true">
      <Skeleton className="block h-28 w-full rounded-3xl" />
      <div className="dk-spend-grid">
        <Skeleton className="block h-64 w-full rounded-3xl" />
        <Skeleton className="block h-64 w-full rounded-3xl" />
      </div>
    </div>
  );
}

/** 「花在哪了」：上面几个总数兼切换口径，左边是每天，右边是哪个模型，再下一行是哪把 Key。 */
export function SpendSection({
  data,
  loading,
  days,
  rangeControl,
  showKeys,
  showYear,
  now,
}: {
  data: ChartDataResponse | null;
  loading: boolean;
  days: number;
  rangeControl: ReactNode;
  showKeys: boolean;
  showYear: boolean;
  now: number;
}) {
  const { t } = useTranslation();
  const [picked, setMetric] = useState<SpendMetric>("cost");
  const costs = showsCosts(data);
  // 费用没给看时后端发的都是 0：这个口径不出现，默认按请求算。
  const metric: SpendMetric = costs || picked !== "cost" ? picked : "requests";
  const series = useMemo(
    () => buildSpendDays(data?.heatmap_series, Math.max(7, days), now),
    [data, days, now],
  );
  // 旧后端的分布里没有费用：按费用排会全是 0，这时按 Token 排，标题也照实写。
  const modelsHaveCost = (data?.model_distribution ?? []).some(
    (item) => typeof item.cost === "number",
  );
  const rankMetric: SpendMetric = metric === "cost" && !modelsHaveCost ? "tokens" : metric;
  const models = useMemo(
    () =>
      rankShares(
        (data?.model_distribution ?? []).map((item) => ({
          ...item,
          id: item.model,
          name: item.model,
        })),
        rankMetric,
      ),
    [data, rankMetric],
  );
  const keys = useMemo(
    () =>
      rankShares(
        (data?.api_key_distribution ?? []).map((item) => ({
          ...item,
          id: item.api_key_id,
          name: item.name || t("apikey_lookup.unnamed_key"),
        })),
        rankMetric,
      ),
    [data, rankMetric, t],
  );

  return (
    <section className="dk-spend" data-metric={metric} data-testid="portal-spend">
      <header className="dk-head">
        <h3 className="dk-title">{t(costs ? "portal_desk.spend_title" : "portal_desk.usage_title")}</h3>
        <div className="dk-head-end">{rangeControl}</div>
      </header>
      {loading && !data ? (
        <SpendSkeleton />
      ) : (
        <>
          <SpendTiles data={data} days={series} metric={metric} costs={costs} onMetric={setMetric} />
          <div className="dk-spend-grid">
            <DayBars days={series} metric={metric} costs={costs} now={now} />
            <RankList
              title={t(`portal_desk.models_by.${rankMetric}`)}
              items={models}
              metric={rankMetric}
              icon={(id) => <VendorMark id={id} size={16} />}
            />
            {showKeys && keys.length > 1 ? (
              <RankList title={t(`portal_desk.keys_by.${rankMetric}`)} items={keys} metric={rankMetric} wide />
            ) : null}
          </div>
          {showYear && data?.heatmap_series?.length ? (
            <YearCalendar series={data.heatmap_series} metric={metric} costs={costs} now={now} />
          ) : null}
        </>
      )}
    </section>
  );
}
