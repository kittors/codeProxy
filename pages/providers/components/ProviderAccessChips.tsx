import { useTranslation } from "react-i18next";
import { StatusTag } from "@code-proxy/ui";
import type { ProviderAccessSummary } from "../provider-access";

interface ProviderAccessChipsProps {
  accessSummary: ProviderAccessSummary | null;
}

export function ProviderAccessChips({ accessSummary }: ProviderAccessChipsProps) {
  const { t } = useTranslation();

  if (accessSummary === null) return null;

  const tone =
    accessSummary.totalKeys === 0
      ? "neutral"
      : accessSummary.reachableKeys >= accessSummary.totalKeys
        ? "ok"
        : accessSummary.reachableKeys === 0
          ? "bad"
          : "warn";

  const label =
    accessSummary.totalKeys === 0
      ? t("providers.access_no_keys")
      : accessSummary.reachableKeys === 0
        ? t("providers.access_none")
        : accessSummary.reachableKeys < accessSummary.totalKeys
          ? t("providers.access_limited", {
              reachable: accessSummary.reachableKeys,
              total: accessSummary.totalKeys,
            })
          : t("providers.access_all", { total: accessSummary.totalKeys });

  return (
    <div className="flex flex-wrap gap-1 text-xs">
      <StatusTag tone={tone}>{label}</StatusTag>
      {accessSummary.exactOverrideKeys > 0 ? (
        <StatusTag tone="warn" dot={false}>
          {t("providers.access_exact_overrides", {
            count: accessSummary.exactOverrideKeys,
          })}
        </StatusTag>
      ) : null}
    </div>
  );
}
