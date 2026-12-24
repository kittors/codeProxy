import { useTranslation } from "react-i18next";
import { PageHeader } from "@code-proxy/ui";

type ProvidersPageHeaderProps = {
  totalProviders: number;
  enabledProviders: number;
  disabledProviders: number;
  loading?: boolean;
};

export function ProvidersPageHeader({
  totalProviders,
  enabledProviders,
  disabledProviders,
  loading,
}: ProvidersPageHeaderProps) {
  const { t } = useTranslation();

  return (
    <PageHeader
      title={t("providers.page_title")}
      description={t("providers.page_desc")}
      meta={
        !loading && totalProviders > 0 ? (
          // 简约风格：启用是常态用中性字，停用才用琥珀提醒；多彩风格：启用绿、停用红。
          <div className="flex flex-wrap items-center gap-3 text-xs text-sn-label3">
            <span>{t("providers.total_configs", { count: totalProviders })}</span>
            <span className="text-sn-label2 colorful:text-emerald-600 colorful:dark:text-emerald-400">
              {t("providers.enabled_count", { count: enabledProviders })}
            </span>
            {disabledProviders > 0 ? (
              <span className="text-amber-700 dark:text-amber-300 colorful:text-rose-600 colorful:dark:text-rose-400">
                {t("providers.disabled_count", { count: disabledProviders })}
              </span>
            ) : null}
          </div>
        ) : undefined
      }
    />
  );
}
