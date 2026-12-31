import { useTranslation } from "react-i18next";
import {
  isPricingEmpty,
  pricingOver,
  type EndUserAPIKey,
  type Pricing,
} from "@code-proxy/api-client";
import { RateDetails, RateTag, rateText } from "@features/access-policy";
import { buttonClassName, HoverTooltip } from "@code-proxy/ui";

/**
 * Key 列表里的「计费倍率」：每把 Key 都写出现在按几倍扣，点一下就去改。自己单独设过的是带底色的
 * 标签；没设过的写跟随用户（或模板）的那个数，只是淡色的字。
 *
 * 用户也能在门户里给自己的 Key 定倍率（owner-pricing）。那是他和拿 Key 的人之间的事，不影响从账号
 * 扣多少，所以另起一行小字写明，悬停说清楚，不和管理员设的混成一个数。
 */
export function KeyRateCell({
  apiKey,
  account,
  onEdit,
}: {
  apiKey: EndUserAPIKey;
  /** 账号的倍率（已经并上模板的）。 */
  account: Pricing | undefined;
  /** 不给就只显示，不能改。 */
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const own = !isPricingEmpty(apiKey.pricing);
  const effective = pricingOver(apiKey.pricing, account);
  const content = own ? (
    <RateTag pricing={apiKey.pricing} explicit />
  ) : (
    <span className="font-normal text-sn-label3">
      {effective.rate === undefined && effective["model-rates"]?.length
        ? t("billing_rate.tag_by_model")
        : t("billing_rate.value", { rate: effective.rate ?? 1 })}
    </span>
  );
  const charged = onEdit ? (
    <HoverTooltip content={own ? t("billing_rate.own_hint") : t("billing_rate.follow_hint")}>
      {/* 不用 Button：里面只有一个元素时它按图标按钮排成 24px 见方，「0.5 倍」会被裁成「5 倍」。 */}
      <button
        type="button"
        className={buttonClassName({ size: "xs", variant: "ghost", className: "-ml-1.5" })}
        aria-label={t("billing_rate.edit_for", { name: apiKey.name || t("api_keys_page.unnamed") })}
        onClick={onEdit}
      >
        {content}
      </button>
    </HoverTooltip>
  ) : (
    <span className="text-xs">{content}</span>
  );
  const byOwner = apiKey["owner-pricing"];
  if (isPricingEmpty(byOwner)) return charged;
  return (
    <div className="flex min-w-0 flex-col items-start gap-0.5">
      {charged}
      <HoverTooltip
        content={
          <div className="max-w-64 space-y-1.5 text-xs">
            <p>{t("billing_rate.owner_hint")}</p>
            <RateDetails pricing={byOwner} />
          </div>
        }
      >
        <span className="block max-w-full truncate text-2xs text-sn-label3">
          {t("billing_rate.owner_rate", { rate: rateText(t, byOwner) })}
        </span>
      </HoverTooltip>
    </div>
  );
}
