import { useTranslation } from "react-i18next";
import { billingClockNow, isPricingAtCost, type Pricing, type RateWindow } from "@code-proxy/api-client";
import { HUE_SOFT, HoverTooltip, Tag, cn } from "@code-proxy/ui";
import { Clock } from "@code-proxy/ui/icons";
import { modelGroupOf } from "../model/modelGroups";
import { dayPresetOf, rateAt } from "../model/rateSchedule";

/**
 * 不按原价计费时的一枚小标记「0.6 倍」；按原价就什么都不显示。有按模型、分时段的倍率时悬停列出来，
 * 分时段的写此刻是几倍，前面带个小钟。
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
  const windows = pricing?.schedule ?? [];
  const days = (window: RateWindow) => {
    const preset = dayPresetOf(window.days ?? []);
    return preset === "some"
      ? (window.days ?? []).map((day) => t(`billing_rate.day_short.${day}`)).join(t("access_policy.list_separator"))
      : t(`billing_rate.days.${preset}`);
  };
  const byTime = (schedule: readonly RateWindow[] | undefined) =>
    (schedule ?? []).map((window) => (
      <li key={`${window.days?.join()}-${window.from}`} className="pl-3 opacity-80">
        {t("billing_rate.window_row", { days: days(window), from: window.from, to: window.to, rate: window.rate })}
      </li>
    ));
  const nameOf = (model: string) => {
    const group = modelGroupOf(model);
    if (!group) return model;
    return group.kind === "series" ? t("billing_rate.series", { name: group.name }) : t(`billing_rate.tag.${group.key}`);
  };
  const tag = (
    <Tag size="compact" className={cn("shrink-0 tabular-nums", HUE_SOFT.teal, className)}>
      {windows.length > 0 ? <Clock size={12} aria-hidden="true" /> : null}
      {rates.length > 0 && pricing?.rate === undefined
        ? t("billing_rate.tag_by_model")
        : t("billing_rate.value", { rate: rateAt(main, windows, billingClockNow()) })}
    </Tag>
  );
  if (rates.length === 0 && windows.length === 0) return tag;
  return (
    <HoverTooltip
      content={
        <ul className="space-y-0.5 text-xs">
          <li>{t("billing_rate.tooltip_row", { models: t("billing_rate.all_models"), rate: main })}</li>
          {byTime(windows)}
          {rates.map((item) => (
            <li key={item.id || item.models.join()}>
              {t("billing_rate.tooltip_row", {
                models: item.models.map(nameOf).join(t("access_policy.list_separator")),
                rate: item.rate,
              })}
              {item.schedule ? <ul>{byTime(item.schedule)}</ul> : null}
            </li>
          ))}
        </ul>
      }
    >
      {tag}
    </HoverTooltip>
  );
}
