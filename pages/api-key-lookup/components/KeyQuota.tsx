import { useTranslation } from "react-i18next";
import { isQuotaMatrixEmpty, type EndUserAPIKey } from "@code-proxy/api-client";
import { Layers } from "@code-proxy/ui/icons";
import { PolicyBadges, QuotaUsageCell } from "@features/access-policy";
import { PeriodSpendingCell } from "@features/period-spending";
import { figuredLimits, type PortalFigures } from "../portalGrants";

/** 一把 Key 的额度：跟随哪个模板、每一格用了多少、按模型的规则。钥匙牌和表格共用。 */
export function KeyQuota({
  row,
  accessPolicy,
  figures,
  noLimit,
  className,
}: {
  row: EndUserAPIKey;
  accessPolicy: boolean;
  figures: PortalFigures;
  noLimit: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  // 旧后端不给整张额度表，走下面按周期的那份。
  const limits = accessPolicy ? figuredLimits(row["quota-limits"], figures) : null;
  return (
    <>
      {row.template_name ? (
        <p className="dk-tag-tpl">
          <Layers size={14} aria-hidden="true" />
          {t("key_templates.follows", { name: row.template_name })}
        </p>
      ) : null}
      {noLimit ? (
        <p>{t("portal_desk.keys.no_limit")}</p>
      ) : limits && isQuotaMatrixEmpty(limits) ? (
        <p>{t("portal_desk.keys.limit_private")}</p>
      ) : limits ? (
        <QuotaUsageCell
          limits={limits}
          usage={row["quota-usage"]?.total}
          inFlight={row["quota-usage"]?.["in-flight"]}
          max={4}
          order="period"
          className={className}
        />
      ) : (
        <PeriodSpendingCell t={t} items={row["period-spending"]} />
      )}
      {accessPolicy && row["model-rules"].length > 0 ? (
        <PolicyBadges rules={row["model-rules"]} usage={row["quota-usage"]} />
      ) : null}
    </>
  );
}
