import { pricingOver, type ModelRate, type Pricing, type RateWindow } from "@code-proxy/api-client";
import { isStarOnlyPattern, normalizeModelPattern } from "./modelMatch";
import { isModelGroup, modelGroupOf } from "./modelGroups";
import { newDraftKey } from "./policyDraft";
import { MAX_PATTERNS_PER_ENTRY, type PolicyIssue, type PolicyIssues } from "./policyValidation";
import { clockMinutes, overlappingWindow } from "./rateSchedule";

/** 与后端 internal/quota/pricing.go 的上限一致。 */
export const MAX_BILLING_RATE = 1000;
export const MAX_MODEL_RATES = 50;
export const MAX_RATE_WINDOWS = 12;

/** 一段特别时间；days 空是每天。 */
export interface RateWindowDraft {
  key: string;
  days: number[];
  /** 正在逐天挑：选中的刚好是工作日时，也别把按天的按钮收走。 */
  picking?: boolean;
  from: string;
  to: string;
  rate: string;
}

export interface ModelRateDraft {
  key: string;
  id: string;
  models: string[];
  rate: string;
  windows: RateWindowDraft[];
}

/** 输入框里的原文；默认倍率留空表示这一层没有设，跟随上一层。 */
export interface PricingDraft {
  rate: string;
  windows: RateWindowDraft[];
  rates: ModelRateDraft[];
}

export const emptyPricingDraft = (): PricingDraft => ({ rate: "", windows: [], rates: [] });

export const emptyModelRateDraft = (): ModelRateDraft => ({
  key: newDraftKey(),
  id: "",
  models: [],
  rate: "",
  windows: [],
});

/** 接着上一段往下排：上一段到 18:00，这一段就从 18:00 开始。 */
export const emptyRateWindowDraft = (previous?: RateWindowDraft): RateWindowDraft => {
  const start = previous ? clockMinutes(previous.to) : null;
  const text = (minutes: number) =>
    `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return {
    key: newDraftKey(),
    days: previous?.days ?? [],
    picking: previous?.picking,
    from: start === null ? "09:00" : text(start),
    to: start === null ? "18:00" : text(start + 4 * 60),
    rate: "",
  };
};

const scheduleToDraft = (schedule: readonly RateWindow[] | undefined): RateWindowDraft[] =>
  (schedule ?? []).map((item) => ({
    key: newDraftKey(),
    days: [...(item.days ?? [])],
    from: item.from,
    // 选时间的控件到 23:59 为止，零点写成 00:00。
    to: item.to === "24:00" ? "00:00" : item.to,
    rate: String(item.rate),
  }));

/** 整天写成 00:00 到 24:00；其余的零点按到第二天算，意思一样。 */
const endOf = ({ from, to }: Pick<RateWindowDraft, "from" | "to">) => (from === "00:00" && to === "00:00" ? "24:00" : to);

/** 读不出来的一段先不算，图上就不画它。 */
export const draftToSchedule = (windows: readonly RateWindowDraft[]): RateWindow[] =>
  windows.flatMap((item): RateWindow[] => {
    const rate = parseRate(item.rate);
    if (rate === null || clockMinutes(item.from) === null || clockMinutes(item.to) === null) return [];
    return [{ ...(item.days.length > 0 && item.days.length < 7 ? { days: item.days } : {}), from: item.from, to: endOf(item), rate }];
  });

export const pricingToDraft = (pricing: Pricing | undefined): PricingDraft => ({
  rate: pricing?.rate === undefined ? "" : String(pricing.rate),
  windows: scheduleToDraft(pricing?.schedule),
  rates: (pricing?.["model-rates"] ?? []).map((item) => ({
    key: newDraftKey(),
    id: item.id,
    models: [...item.models],
    rate: String(item.rate),
    windows: scheduleToDraft(item.schedule),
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

const scheduleOf = (windows: readonly RateWindowDraft[]): { schedule?: RateWindow[] } => {
  const schedule = draftToSchedule(windows);
  return schedule.length > 0 ? { schedule } : {};
};

/** 草稿转回倍率。只在校验通过后调用：读不出来的按没有设处理。 */
export const draftToPricing = (draft: PricingDraft): Pricing => {
  const rate = draft.rate.trim() ? parseRate(draft.rate) : null;
  const rates = draft.rates.flatMap((item): ModelRate[] => {
    const own = parseRate(item.rate);
    const models = item.models.map((model) => model.trim()).filter(Boolean);
    return own === null || models.length === 0 ? [] : [{ id: item.id, models, rate: own, ...scheduleOf(item.windows) }];
  });
  return {
    ...(rate === null ? {} : { rate, ...scheduleOf(draft.windows) }),
    ...(rates.length > 0 ? { "model-rates": rates } : {}),
  };
};

/** 不看 id：新加的一条由后端给 id，值一样就是没改。 */
export const samePricing = (a: Pricing | undefined, b: Pricing | undefined): boolean => {
  const windows = (schedule: RateWindow[] | undefined) =>
    (schedule ?? []).map((item) => [item.days ?? [], item.from, item.to, item.rate]);
  const canonical = (pricing: Pricing | undefined) =>
    JSON.stringify([
      pricing?.rate ?? null,
      windows(pricing?.schedule),
      (pricing?.["model-rates"] ?? []).map((item) => [item.models, item.rate, windows(item.schedule)]),
    ]);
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

const windowIssues = (windows: readonly RateWindowDraft[], prefix: string): PolicyIssues => {
  const issues: PolicyIssues = {};
  windows.forEach((item, index) => {
    const path = `${prefix}.windows.${item.key}`;
    const overlaps = overlappingWindow(windows.map((other) => ({ ...other, to: endOf(other) })), index);
    if (clockMinutes(item.from) === null || clockMinutes(item.to) === null) issues[path] = { key: "billing_rate.issue_time" };
    else if (item.from === endOf(item)) issues[path] = { key: "billing_rate.issue_no_length" };
    else if (overlaps >= 0) issues[path] = { key: "billing_rate.issue_overlap", params: { index: overlaps + 1 } };
    else if (parseRate(item.rate) === null) issues[path] = RATE_ISSUE;
  });
  return issues;
};

/** rateRequired：所有模型的倍率一定要填，没有上一层可以跟随（OwnRateEditor）。 */
export const validatePricingDraft = (draft: PricingDraft, { rateRequired = false } = {}): PolicyIssues => {
  const issues: PolicyIssues = windowIssues(draft.windows, "pricing");
  if (draft.rate.trim() ? parseRate(draft.rate) === null : rateRequired || draft.windows.length > 0) {
    issues["pricing.rate"] = RATE_ISSUE;
  }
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
    else if (models.some((model) => isModelGroup(model) && !modelGroupOf(model))) {
      issues[`${prefix}.models`] = { key: "billing_rate.issue_unknown_group" };
    }
    for (const model of models) seen.add(normalizeModelPattern(model));
    Object.assign(issues, windowIssues(item.windows, prefix));
    if (parseRate(item.rate) === null) issues[`${prefix}.rate`] = RATE_ISSUE;
  }
  return issues;
};
