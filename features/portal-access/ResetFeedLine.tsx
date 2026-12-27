import { useTranslation } from "react-i18next";
import type { QuotaResetsOverview } from "@code-proxy/api-client";

/** 「额度重置」那行的现状：账号池最近一次提前回满，和公开页面读得怎么样。 */
export function ResetFeedLine({ feed }: { feed: QuotaResetsOverview }) {
  const { t, i18n } = useTranslation();
  const at = (value: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(Date.parse(value));
  const wave = feed.waves[0];
  const pool =
    feed.accounts === 0
      ? t("portal_desk.access.feed.no_accounts")
      : wave
        ? t("portal_desk.access.feed.wave", {
            time: at(wave.started_at),
            count: wave.accounts,
            total: wave.total,
          })
        : t("portal_desk.access.feed.no_wave", { count: feed.accounts });
  const checked = feed.news?.checked_at;
  const failed = Boolean(
    feed.failed_at && (!checked || Date.parse(feed.failed_at) > Date.parse(checked)),
  );
  const news = !feed.reading
    ? t("portal_desk.access.feed.idle")
    : failed
      ? t("portal_desk.access.feed.failed", { time: at(feed.failed_at ?? "") })
      : checked
        ? t("portal_desk.access.feed.checked", { time: at(checked) })
        : t("portal_desk.access.feed.pending");
  return (
    <ul className="mt-2 space-y-1 rounded-lg bg-sn-subtle px-3 py-2 text-xs leading-5 text-sn-label2">
      <li>{pool}</li>
      <li
        className={failed && feed.reading ? "text-amber-700 dark:text-amber-300" : undefined}
        title={failed ? feed.error : undefined}
      >
        {news}
      </li>
    </ul>
  );
}
