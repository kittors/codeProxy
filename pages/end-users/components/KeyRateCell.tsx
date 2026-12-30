import { useTranslation } from "react-i18next";
import {
  isPricingEmpty,
  pricingOver,
  type EndUserAPIKey,
  type Pricing,
} from "@code-proxy/api-client";
import { RateTag } from "@features/access-policy";
import { buttonClassName, HoverTooltip } from "@code-proxy/ui";

/**
 * Key 列表里的「计费倍率」：每把 Key 都写出现在按几倍扣，点一下就去改。自己单独设过的是带底色的
 * 标签；没设过的写跟随用户（或模板）的那个数，只是淡色的字。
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
  if (!onEdit) return <span className="text-xs">{content}</span>;
  const name = apiKey.name || t("api_keys_page.unnamed");
  return (
    <HoverTooltip content={own ? t("billing_rate.own_hint") : t("billing_rate.follow_hint")}>
      {/* 不用 Button：里面只有一个元素时它按图标按钮排成 24px 见方，「0.5 倍」会被裁成「5 倍」。 */}
      <button
        type="button"
        className={buttonClassName({ size: "xs", variant: "ghost", className: "-ml-1.5" })}
        aria-label={t("billing_rate.edit_for", { name })}
        onClick={onEdit}
      >
        {content}
      </button>
    </HoverTooltip>
  );
}
