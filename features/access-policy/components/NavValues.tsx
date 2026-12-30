import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  QUOTA_METRICS,
  QUOTA_WINDOWS,
  isPricingAtCost,
  pricingOver,
  quotaCellKey,
  type Pricing,
  type QuotaCellKey,
} from "@code-proxy/api-client";
import { parseMatrixDraft, type QuotaMatrixDraft } from "../model/policyDraft";
import { describeCell } from "../model/policySummary";
import { draftToPricing, type PricingDraft } from "../model/pricingDraft";

/** 导航右侧写这一段现在的值，不用逐段点进去看。没有设的不写，写了的就是有限制、有例外。 */
function NavValue({ children }: { children: ReactNode }) {
  return <span className="max-w-28 truncate text-2xs tabular-nums text-sn-label3">{children}</span>;
}

/** 「累计 $13 +2」：第一格限额，后面跟着还有几格。granted 是模板另给的，和自己填的相加。 */
export function NavLimitsValue({
  limits,
  granted,
}: {
  limits: QuotaMatrixDraft;
  granted?: ReadonlyMap<QuotaCellKey, number>;
}) {
  const { t } = useTranslation();
  const { matrix } = parseMatrixDraft(limits);
  const cells = QUOTA_METRICS.flatMap((metric) =>
    QUOTA_WINDOWS.flatMap((window) => {
      const value = matrix[metric][window] + (granted?.get(quotaCellKey(metric, window)) ?? 0);
      return value > 0 ? [describeCell(t, metric, window, value)] : [];
    }),
  );
  if (cells.length === 0) return null;
  return <NavValue>{cells.length > 1 ? `${cells[0]} +${cells.length - 1}` : cells[0]}</NavValue>;
}

/** 「0.5 倍」：实际按几倍算，自己没设就是上一层的；按原价就不写。 */
export function NavRateValue({ pricing, base }: { pricing: PricingDraft; base?: Pricing }) {
  const { t } = useTranslation();
  const own = draftToPricing(pricing);
  const effective = pricingOver(own, base);
  if (own.rate === undefined && isPricingAtCost(effective)) return null;
  return (
    <NavValue>
      {effective.rate === undefined
        ? t("billing_rate.tag_by_model")
        : t("billing_rate.value", { rate: effective.rate })}
    </NavValue>
  );
}
