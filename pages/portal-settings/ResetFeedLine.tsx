import { useTranslation } from "react-i18next";
import type { QuotaResetsOverview } from "@code-proxy/api-client";
import { PortalFeatureNote } from "@features/portal-access";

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
      ? t("portal_settings.feed.no_accounts")
      : wave
        ? t("portal_settings.feed.wave", {
            time: at(wave.started_at),
            count: wave.accounts,
            total: wave.total,
          })
        : t("portal_settings.feed.no_wave", { count: feed.accounts });
  const checked = feed.news?.checked_at;
  const failed = Boolean(
    feed.failed_at && (!checked || Date.parse(feed.failed_at) > Date.parse(checked)),
  );
  // 读得好好的就不用说；没读到、还没开始读，才补一句。
  const news = !feed.reading
    ? t("portal_settings.feed.idle")
    : failed
      ? t("portal_settings.feed.failed", { time: at(feed.failed_at ?? "") })
      : checked
        ? null
        : t("portal_settings.feed.pending");
  return (
    <>
      <PortalFeatureNote>{pool}</PortalFeatureNote>
      {news ? (
        <div title={failed ? feed.error : undefined}>
          <PortalFeatureNote tone={failed && feed.reading ? "warn" : "muted"}>
            {news}
          </PortalFeatureNote>
        </div>
      ) : null}
    </>
  );
}
