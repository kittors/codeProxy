import { useTranslation } from "react-i18next";
import { isPricingAtCost, type Pricing } from "@code-proxy/api-client";
import { HUE_SOFT, HoverTooltip, Tag, cn } from "@code-proxy/ui";

/**
 * 不按原价计费时的一枚小标记「0.6 倍」；按原价就什么都不显示。有按模型的倍率时悬停列出来。
 * explicit：写的是对象自己单独设的倍率，设成 1（在打折的账号里按原价）也要显示。
 */
export function RateTag({
  pricing,
  explicit = false,
  className,
}: {
  pricing: Pricing | undefined;
  explicit?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!explicit && isPricingAtCost(pricing)) return null;
  const rates = pricing?.["model-rates"] ?? [];
  const main = pricing?.rate ?? 1;
  const tag = (
    <Tag size="compact" className={cn("shrink-0 tabular-nums", HUE_SOFT.teal, className)}>
      {rates.length > 0 && pricing?.rate === undefined ? t("billing_rate.tag_by_model") : t("billing_rate.value", { rate: main })}
    </Tag>
  );
  if (rates.length === 0) return tag;
  return (
    <HoverTooltip
      content={
        <ul className="space-y-0.5 text-xs">
          <li>{t("billing_rate.tooltip_row", { models: t("billing_rate.all_models"), rate: main })}</li>
          {rates.map((item) => (
            <li key={item.id || item.models.join()}>
              {t("billing_rate.tooltip_row", { models: item.models.join(t("access_policy.list_separator")), rate: item.rate })}
            </li>
          ))}
        </ul>
      }
    >
      {tag}
    </HoverTooltip>
  );
}
