import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatUsd } from "@code-proxy/domain";
import { isPricingEmpty, type Pricing } from "@code-proxy/api-client";
import { ArrowRight, Plus, Trash2 } from "@code-proxy/ui/icons";
import { Button, HUE_GLYPH, TextInput, cn } from "@code-proxy/ui";
import {
  MAX_MODEL_RATES,
  emptyModelRateDraft,
  parseRate,
  type ModelRateDraft,
  type PricingDraft,
} from "../model/pricingDraft";
import type { PolicyIssues } from "../model/policyValidation";
import { ModelPatternChip, ModelPatternInput, type ModelOption } from "./ModelPatternInput";
import { useIssueText } from "./useIssueText";

/** 没设的模型用谁的倍率：账号看模板，Key 看账号。 */
export interface PricingBase {
  /** 写进句子里的来源，例如「模板「Pro」」「这个用户」。 */
  label: string;
  pricing: Pricing | undefined;
}

function RateInput({
  id,
  value,
  placeholder,
  label,
  invalid,
  describedBy,
  onChange,
}: {
  id: string;
  value: string;
  placeholder?: string;
  label: string;
  invalid: boolean;
  describedBy?: string;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <TextInput
        id={id}
        size="sm"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        className="!w-24 text-center tabular-nums"
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="shrink-0 text-xs text-sn-label3">{t("billing_rate.unit")}</span>
    </div>
  );
}

/** 「真实花费 $1 → 扣 $0.6」：倍率乘在哪、乘出来是什么，一眼看清。 */
function RateExample({ rate }: { rate: number }) {
  const { t } = useTranslation();
  const money = (value: number) => formatUsd(value, { minimumFractionDigits: 0, maximumFractionDigits: 4 });
  return (
    <div className="flex items-center gap-3 text-xs text-sn-label3">
      <span>
        {t("billing_rate.example_real")}
        <b className="ml-1.5 font-semibold tabular-nums text-sn-label2">{money(1)}</b>
      </span>
      <ArrowRight size={14} aria-hidden="true" className={cn("shrink-0 text-sn-label3", HUE_GLYPH.teal)} />
      <span>
        {t("billing_rate.example_charged")}
        <b className="ml-1.5 font-semibold tabular-nums text-sn-label">{money(rate)}</b>
      </span>
    </div>
  );
}

const CARD = "rounded-xl border border-sn-line bg-sn-raised p-4";

/**
 * 计费倍率：所有模型一个倍率，需要时再给个别模型单独设。模板、账号、Key 都用它。
 *
 * 留空就跟随上一层（Key 跟账号，账号跟模板），所以占位里写的是实际会用的那个数，继承来的按模型
 * 倍率也列在下面，不必去翻模板。
 */
export function PricingEditor({
  value,
  onChange,
  base,
  catalog,
  issues = {},
  idPrefix,
}: {
  value: PricingDraft;
  onChange: (next: PricingDraft) => void;
  base?: PricingBase;
  catalog: readonly ModelOption[];
  issues?: PolicyIssues;
  idPrefix: string;
}) {
  const { t } = useTranslation();
  const issueText = useIssueText();
  const ownRate = value.rate.trim() ? parseRate(value.rate) : null;
  const inherited = base?.pricing?.rate;
  const fallback = inherited ?? 1;
  const rateIssue = issues["pricing.rate"];
  const setRow = (key: string, patch: Partial<ModelRateDraft>) =>
    onChange({ ...value, rates: value.rates.map((item) => (item.key === key ? { ...item, ...patch } : item)) });
  const addRow = () => onChange({ ...value, rates: [...value.rates, emptyModelRateDraft()] });
  // 自己设了默认倍率，上一层的就都用不到了。
  const inheritedRates = value.rate.trim() ? [] : (base?.pricing?.["model-rates"] ?? []);
  const hint = (id: string, node: ReactNode, bad: boolean) => (
    <p id={id} className={cn("mt-2 text-2xs leading-5", bad ? "text-rose-600 dark:text-rose-400" : "text-sn-label3")}>
      {node}
    </p>
  );

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-4">
            <label htmlFor={`${idPrefix}-rate`} className="text-sm font-medium text-sn-label">
              {t("billing_rate.all_models")}
            </label>
            <RateInput
              id={`${idPrefix}-rate`}
              value={value.rate}
              placeholder={String(fallback)}
              label={t("billing_rate.all_models_label")}
              invalid={Boolean(rateIssue)}
              describedBy={`${idPrefix}-rate-hint`}
              onChange={(rate) => onChange({ ...value, rate })}
            />
          </div>
          <RateExample rate={ownRate ?? fallback} />
        </div>
        {hint(
          `${idPrefix}-rate-hint`,
          rateIssue
            ? issueText(rateIssue)
            : base && !isPricingEmpty(base.pricing)
              ? t("billing_rate.follow", { source: base.label, rate: fallback })
              : t("billing_rate.follow_cost"),
          Boolean(rateIssue),
        )}
      </section>

      <section className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-medium text-sn-label">{t("billing_rate.by_model")}</h4>
            <p className="mt-0.5 text-2xs leading-5 text-sn-label3">{t("billing_rate.by_model_desc")}</p>
          </div>
          <Button size="sm" variant="secondary" onClick={addRow} disabled={value.rates.length >= MAX_MODEL_RATES}>
            <Plus size={14} />
            {t("billing_rate.add")}
          </Button>
        </div>
        {issues.pricing ? hint(`${idPrefix}-issue`, issueText(issues.pricing), true) : null}
        {value.rates.length > 0 ? (
          <ol className="mt-3 space-y-3">
            {value.rates.map((item, index) => {
              const position = index + 1;
              const modelsIssue = issues[`pricing.${item.key}.models`];
              const itemIssue = issues[`pricing.${item.key}.rate`];
              const issueId = `${idPrefix}-rate-${index}-issue`;
              const issue = modelsIssue ?? itemIssue;
              return (
                <li key={item.key} aria-label={t("billing_rate.row", { index: position })}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <ModelPatternInput
                        id={`${idPrefix}-rate-${index}-models`}
                        value={item.models}
                        onChange={(models) => setRow(item.key, { models })}
                        catalog={catalog}
                        ariaLabel={t("billing_rate.row_models", { index: position })}
                        placeholder={t("access_policy.route_from_placeholder")}
                        invalid={Boolean(modelsIssue)}
                        describedBy={issue ? issueId : undefined}
                      />
                    </div>
                    <RateInput
                      id={`${idPrefix}-rate-${index}`}
                      value={item.rate}
                      label={t("billing_rate.row_rate", { index: position })}
                      invalid={Boolean(itemIssue)}
                      describedBy={issue ? issueId : undefined}
                      onChange={(rate) => setRow(item.key, { rate })}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t("billing_rate.remove", { index: position })}
                      onClick={() => onChange({ ...value, rates: value.rates.filter((other) => other.key !== item.key) })}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                  {issue ? hint(issueId, issueText(issue), true) : null}
                </li>
              );
            })}
          </ol>
        ) : null}
        {inheritedRates.length > 0 ? (
          <div className="mt-4 border-t border-sn-line pt-3">
            <p className="text-2xs text-sn-label3">{t("billing_rate.inherited", { source: base?.label ?? "" })}</p>
            <ul className="mt-2 space-y-1.5">
              {inheritedRates.map((item) => (
                <li key={item.id || item.models.join()} className="flex items-start justify-between gap-3 text-xs">
                  <span className="flex min-w-0 flex-wrap gap-1">
                    {item.models.map((model) => (
                      <ModelPatternChip key={model} pattern={model} />
                    ))}
                  </span>
                  <span className="shrink-0 pt-0.5 tabular-nums text-sn-label2">
                    {t("billing_rate.value", { rate: item.rate })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <p className="text-2xs leading-5 text-sn-label3">{t("billing_rate.note")}</p>
    </div>
  );
}
