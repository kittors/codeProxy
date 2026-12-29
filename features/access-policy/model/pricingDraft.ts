import { pricingOver, type ModelRate, type Pricing } from "@code-proxy/api-client";
import { isStarOnlyPattern, normalizeModelPattern } from "./modelMatch";
import { newDraftKey } from "./policyDraft";
import { MAX_PATTERNS_PER_ENTRY, type PolicyIssue, type PolicyIssues } from "./policyValidation";

/** 与后端 internal/quota/pricing.go 的上限一致。 */
export const MAX_BILLING_RATE = 1000;
export const MAX_MODEL_RATES = 50;

export interface ModelRateDraft {
  key: string;
  id: string;
  models: string[];
  rate: string;
}

/** 输入框里的原文；默认倍率留空表示这一层没有设，跟随上一层。 */
export interface PricingDraft {
  rate: string;
  rates: ModelRateDraft[];
}

export const emptyPricingDraft = (): PricingDraft => ({ rate: "", rates: [] });

export const emptyModelRateDraft = (): ModelRateDraft => ({ key: newDraftKey(), id: "", models: [], rate: "" });

export const pricingToDraft = (pricing: Pricing | undefined): PricingDraft => ({
  rate: pricing?.rate === undefined ? "" : String(pricing.rate),
  rates: (pricing?.["model-rates"] ?? []).map((item) => ({
    key: newDraftKey(),
    id: item.id,
    models: [...item.models],
    rate: String(item.rate),
  })),
});

/** 解析一个倍率；写成 60% 也认。返回 null 表示不是数字、超出范围或小数超过四位。 */
export const parseRate = (raw: string): number | null => {
  const match = /^(\d+(?:\.\d+)?|\.\d+)(%?)$/.exec(raw.trim().replace(",", "."));
  if (!match) return null;
  const value = Number.parseFloat(match[1]) / (match[2] ? 100 : 1);
  const rounded = Math.round(value * 1e4) / 1e4;
  return value <= MAX_BILLING_RATE && Math.abs(value - rounded) < 1e-9 ? rounded : null;
};

/** 草稿转回倍率。只在校验通过后调用：读不出来的按没有设处理。 */
export const draftToPricing = (draft: PricingDraft): Pricing => {
  const rate = draft.rate.trim() ? parseRate(draft.rate) : null;
  const rates = draft.rates.flatMap((item): ModelRate[] => {
    const own = parseRate(item.rate);
    const models = item.models.map((model) => model.trim()).filter(Boolean);
    return own === null || models.length === 0 ? [] : [{ id: item.id, models, rate: own }];
  });
  return { ...(rate === null ? {} : { rate }), ...(rates.length > 0 ? { "model-rates": rates } : {}) };
};

/** 不看 id：新加的一条由后端给 id，值一样就是没改。 */
export const samePricing = (a: Pricing | undefined, b: Pricing | undefined): boolean => {
  const canonical = (pricing: Pricing | undefined) =>
    JSON.stringify([pricing?.rate ?? null, (pricing?.["model-rates"] ?? []).map((item) => [item.models, item.rate])]);
  return canonical(a) === canonical(b);
};

/** 解绑模板时模板的倍率并进自己的，和后端的做法一致：不会一解绑就悄悄变回原价。 */
export const foldPricing = (own: PricingDraft, profile: Pricing | undefined): PricingDraft => {
  const merged = pricingToDraft(pricingOver(draftToPricing(own), profile));
  // 后端要求 id 不重复，模板来的几条由它重新起。
  const mine = new Set(own.rates.map((item) => item.id));
  return { ...merged, rates: merged.rates.map((item) => (mine.has(item.id) ? item : { ...item, id: "" })) };
};

const RATE_ISSUE: PolicyIssue = { key: "billing_rate.issue_rate", params: { max: MAX_BILLING_RATE } };

export const validatePricingDraft = (draft: PricingDraft): PolicyIssues => {
  const issues: PolicyIssues = {};
  if (draft.rate.trim() && parseRate(draft.rate) === null) issues["pricing.rate"] = RATE_ISSUE;
  if (draft.rates.length > MAX_MODEL_RATES) {
    issues.pricing = { key: "billing_rate.issue_too_many", params: { max: MAX_MODEL_RATES } };
  }
  const seen = new Set<string>();
  for (const item of draft.rates) {
    const prefix = `pricing.${item.key}`;
    const models = item.models.map((model) => model.trim()).filter(Boolean);
    const repeated = models.find((model) => seen.has(normalizeModelPattern(model)));
    if (models.length === 0) issues[`${prefix}.models`] = { key: "billing_rate.issue_models_required" };
    else if (models.length > MAX_PATTERNS_PER_ENTRY) {
      issues[`${prefix}.models`] = { key: "access_policy.issue.too_many_models", params: { max: MAX_PATTERNS_PER_ENTRY } };
    } else if (models.some(isStarOnlyPattern)) issues[`${prefix}.models`] = { key: "billing_rate.issue_star_only" };
    else if (repeated) issues[`${prefix}.models`] = { key: "billing_rate.issue_repeated", params: { model: repeated } };
    for (const model of models) seen.add(normalizeModelPattern(model));
    if (parseRate(item.rate) === null) issues[`${prefix}.rate`] = RATE_ISSUE;
  }
  return issues;
};
