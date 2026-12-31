import { useTranslation } from "react-i18next";
import { ChoiceCards } from "@code-proxy/ui";
import { KeyRound, UserRound } from "@code-proxy/ui/icons";
import type { PricingDraft } from "../model/pricingDraft";
import type { PolicyIssues } from "../model/policyValidation";
import type { ModelOption } from "./ModelPatternInput";
import { PricingEditor } from "./PricingEditor";

/**
 * 门户用户给自己的 Key（或 Key 模板）定倍率：先选跟账号一样还是单独定，单独定的从原价算起。
 *
 * 和管理端的「留空跟随上一层」不同：用户看不到账号自己是几倍，留空的框说不清会按几倍算，所以两种
 * 做法摆出来选，选了单独定就一定有一个数。
 */
export function OwnRateEditor({
  own,
  onOwnChange,
  value,
  onChange,
  forTemplate,
  catalog,
  issues,
  idPrefix,
}: {
  /** 单独定（而不是跟账号一样）。 */
  own: boolean;
  onOwnChange: (own: boolean) => void;
  value: PricingDraft;
  onChange: (next: PricingDraft) => void;
  /** 在编辑 Key 模板：说的是跟随它的每一把 Key。 */
  forTemplate: boolean;
  catalog: readonly ModelOption[];
  issues?: PolicyIssues;
  idPrefix: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <ChoiceCards
        ariaLabel={t("key_rate.choose")}
        value={own ? "own" : "account"}
        onChange={(choice) => onOwnChange(choice === "own")}
        options={[
          {
            value: "account",
            label: t("key_rate.same"),
            description: t("key_rate.same_hint"),
            icon: <UserRound />,
          },
          { value: "own", label: t("key_rate.own"), description: t("key_rate.own_hint"), icon: <KeyRound /> },
        ]}
      />
      {own ? (
        <PricingEditor
          value={value}
          onChange={onChange}
          catalog={catalog}
          issues={issues}
          idPrefix={idPrefix}
          wording={{
            price: t("key_rate.example_price"),
            charged: t(forTemplate ? "key_rate.example_each_key" : "key_rate.example_this_key"),
            hint: t("key_rate.rate_hint"),
            note: t("key_rate.note"),
          }}
        />
      ) : null}
    </div>
  );
}
