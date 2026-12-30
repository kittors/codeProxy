import { useTranslation } from "react-i18next";
import {
  hasPeriodSpendingLimits,
  isQuotaMatrixEmpty,
  normalizePeriodSpendingLimits,
  type EndUserAPIKey,
} from "@code-proxy/api-client";
import { resettableWindows } from "@features/access-policy";

const DAY_MS = 24 * 60 * 60_000;

/** 一把 Key 的几样说明，钥匙牌和表格写的是同样的话。 */
export function useKeyFacts(row: EndUserAPIKey, accessPolicy: boolean) {
  const { t, i18n } = useTranslation();
  const at = row.expires_at ? Date.parse(row.expires_at) : Number.NaN;
  const left = at - Date.now();
  const created = row.created_at ? new Date(row.created_at) : null;
  const legacyLimits = hasPeriodSpendingLimits(
    normalizePeriodSpendingLimits(row["period-spending-limits"], row["daily-spending-limit"]),
  );
  return {
    /** 到期说明：没设有效期的不写。 */
    expiry: Number.isNaN(at)
      ? null
      : {
          tone: left <= 0 ? "bad" : left <= 3 * DAY_MS ? "warn" : undefined,
          title: new Date(at).toLocaleString(),
          text:
            left <= 0
              ? t("billing.expiry_expired")
              : t("billing.expiry_remaining_days", { days: Math.max(1, Math.ceil(left / DAY_MS)) }),
        },
    created:
      created && !Number.isNaN(created.getTime())
        ? {
            title: created.toLocaleString(),
            date: new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "medium" }).format(
              created,
            ),
          }
        : null,
    resettable: accessPolicy
      ? resettableWindows(row["quota-limits"], row["model-rules"]).length > 0
      : legacyLimits,
    noLimit: accessPolicy ? isQuotaMatrixEmpty(row["quota-limits"]) : !legacyLimits,
  };
}
