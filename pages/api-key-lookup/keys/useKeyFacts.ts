import { useTranslation } from "react-i18next";
import {
  hasPeriodSpendingLimits,
  isPricingEmpty,
  isQuotaMatrixEmpty,
  normalizePeriodSpendingLimits,
  type EndUserAPIKey,
} from "@code-proxy/api-client";
import { resettableWindows } from "@features/access-policy";
import { formatQuotaUsdAmount } from "@features/period-spending";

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
  // 单独定了倍率的 Key，花费和账号实际扣的对不上：一样的不用再写一遍。
  const charged = (shown: number | undefined, real: number | undefined) => {
    if (real === undefined) return null;
    const amount = formatQuotaUsdAmount(real);
    return amount === formatQuotaUsdAmount(shown) ? null : t("key_rate.account_charged", { amount });
  };
  const spending = row["account-spending"];
  return {
    /** 用户自己给它定的倍率；跟账号一样的没有。 */
    ownRate: isPricingEmpty(row.pricing) ? null : row.pricing,
    /** 今天和一共实际从账号额度里扣了多少，和 Key 上写的一样时没有。 */
    chargedToday: charged(row["daily-spending-used"], spending?.day),
    chargedTotal: charged(row["lifetime-spending-used"], spending?.lifetime),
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
