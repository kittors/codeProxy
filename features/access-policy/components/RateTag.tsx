import { useTranslation } from "react-i18next";
import { isPricingAtCost, type Pricing, type RateWindow } from "@code-proxy/api-client";
import { HUE_SOFT, HoverTooltip, Tag, cn } from "@code-proxy/ui";
import { Clock } from "@code-proxy/ui/icons";
import { modelGroupOf } from "../model/modelGroups";
import { dayPresetOf, rateText } from "../model/rateSchedule";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** 按模型、分时段的倍率逐条列出来，给悬停提示用。 */
export function RateDetails({ pricing }: { pricing: Pricing | undefined }) {
  const { t } = useTranslation();
  return (
    <ul className="space-y-0.5 text-xs">
      <li>{t("billing_rate.tooltip_row", { models: t("billing_rate.all_models"), rate: pricing?.rate ?? 1 })}</li>
      {byTime(t, pricing?.schedule)}
      {(pricing?.["model-rates"] ?? []).map((item) => (
        <li key={item.id || item.models.join()}>
          {t("billing_rate.tooltip_row", {
            models: item.models.map((model) => nameOf(t, model)).join(t("access_policy.list_separator")),
            rate: item.rate,
          })}
          {item.schedule ? <ul>{byTime(t, item.schedule)}</ul> : null}
        </li>
      ))}
    </ul>
  );
}

const daysText = (t: Translate, window: RateWindow) => {
  const preset = dayPresetOf(window.days ?? []);
  return preset === "some"
    ? (window.days ?? []).map((day) => t(`billing_rate.day_short.${day}`)).join(t("access_policy.list_separator"))
    : t(`billing_rate.days.${preset}`);
};

const byTime = (t: Translate, schedule: readonly RateWindow[] | undefined) =>
  (schedule ?? []).map((window) => (
    <li key={`${window.days?.join()}-${window.from}`} className="pl-3 opacity-80">
      {t("billing_rate.window_row", { days: daysText(t, window), from: window.from, to: window.to, rate: window.rate })}
    </li>
  ));

const nameOf = (t: Translate, model: string) => {
  const group = modelGroupOf(model);
  if (!group) return model;
  return group.kind === "series" ? t("billing_rate.series", { name: group.name }) : t(`billing_rate.tag.${group.key}`);
};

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
  const windows = pricing?.schedule ?? [];
  const tag = (
    <Tag size="compact" className={cn("shrink-0 tabular-nums", HUE_SOFT.teal, className)}>
      {windows.length > 0 ? <Clock size={12} aria-hidden="true" /> : null}
      {rateText(t, pricing)}
    </Tag>
  );
  if (rates.length === 0 && windows.length === 0) return tag;
  return (
    <HoverTooltip content={<RateDetails pricing={pricing} />}>
      {tag}
    </HoverTooltip>
  );
}
