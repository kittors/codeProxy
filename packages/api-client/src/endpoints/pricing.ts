import { isRecord } from "../client/response";

/**
 * 计费倍率：一次请求按模型价格算出真实花费后，乘上倍率才是从额度里扣掉的金额。
 *
 * 倍率设在三处，越具体的越优先：Key，其次账号，最后权限模板；都没有就是 1（按原价）。只有 Key
 * 用户和门户用户看到的金额、以及他们的额度按倍率算；后台的统计、请求日志和 AI 账号花费始终是真实
 * 金额。改倍率只影响之后的请求。
 *
 * 后端用 `capabilities["billing-rates"]` 声明支持，旧后端会静默丢弃这个字段。
 */
export interface ModelRate {
  id: string;
  models: string[];
  rate: number;
}

export interface Pricing {
  /** 所有模型的倍率；缺省表示这一层没有设。0 是合法取值：不扣额度。 */
  rate?: number;
  /** 按顺序匹配，取第一条命中的，没命中的用 rate。 */
  "model-rates"?: ModelRate[];
}

/** 倍率之前的真实花费；全部按原价计费时后端不下发。 */
export interface RealSpending {
  day: number;
  lifetime: number;
}

const finiteRate = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => String(item ?? "").trim()).filter(Boolean) : [];

export const normalizePricing = (value: unknown): Pricing => {
  if (!isRecord(value)) return {};
  const out: Pricing = {};
  const rate = finiteRate(value.rate);
  if (rate !== undefined) out.rate = rate;
  const rates = (Array.isArray(value["model-rates"]) ? value["model-rates"] : []).flatMap((item): ModelRate[] => {
    if (!isRecord(item)) return [];
    const models = stringList(item.models);
    const own = finiteRate(item.rate);
    return models.length > 0 && own !== undefined ? [{ id: String(item.id ?? ""), models, rate: own }] : [];
  });
  if (rates.length > 0) out["model-rates"] = rates;
  return out;
};

export const isPricingEmpty = (pricing: Pricing | undefined): boolean =>
  !pricing || (pricing.rate === undefined && (pricing["model-rates"] ?? []).length === 0);

/** 把 own 叠在 base 之上：own 设了的优先，没设到的模型看 base。与后端 Pricing.Over 一致。 */
export const pricingOver = (own: Pricing | undefined, base: Pricing | undefined): Pricing => {
  const top = normalizePricing(own);
  if (top.rate !== undefined) return top;
  const below = normalizePricing(base);
  const taken = new Set((top["model-rates"] ?? []).flatMap((item) => item.models.map((model) => model.toLowerCase())));
  const inherited = (below["model-rates"] ?? []).flatMap((item): ModelRate[] => {
    const models = item.models.filter((model) => !taken.has(model.toLowerCase()));
    return models.length > 0 ? [{ ...item, models }] : [];
  });
  const rates = [...(top["model-rates"] ?? []), ...inherited];
  return {
    ...(below.rate !== undefined ? { rate: below.rate } : {}),
    ...(rates.length > 0 ? { "model-rates": rates } : {}),
  };
};

/** 是否所有模型都按原价计费。 */
export const isPricingAtCost = (pricing: Pricing | undefined): boolean =>
  (pricing?.rate ?? 1) === 1 && (pricing?.["model-rates"] ?? []).every((item) => item.rate === 1);

export const normalizeRealSpending = (value: unknown): RealSpending | undefined => {
  if (!isRecord(value)) return undefined;
  return { day: finiteRate(value.day) ?? 0, lifetime: finiteRate(value.lifetime) ?? 0 };
};
