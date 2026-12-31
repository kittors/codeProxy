import { portalClient } from "../client/portal-client";
import {
  normalizeModelRules,
  normalizeQuotaMatrix,
  quotaMatrixToPatch,
  type ModelRule,
  type QuotaMatrix,
} from "./access-policy";
import { normalizePricing, type Pricing } from "./pricing";

/**
 * 门户用户给自己的 Key 建的权限模板：几把 Key 共用一套子额度与按模型规则，改模板它们一起变。
 * 管理员开了「Key 权限模板」（key-templates）的账号才有这组接口。
 */
export interface KeyTemplate {
  id: string;
  name: string;
  "quota-limits": QuotaMatrix;
  "model-rules": ModelRule[];
  /** 跟着它的 Key 按几倍记花费，从原价算起；没定就是跟账号一样。 */
  pricing?: Pricing;
  /** 跟着它的 Key。 */
  key_ids: string[];
  version: number;
}

export interface KeyTemplateInput {
  name: string;
  limits: QuotaMatrix;
  rules: ModelRule[];
  /** 后端声明 owned-key-rates 才带；不带就保持原样，`{}` 是跟账号一样。 */
  pricing?: Pricing;
}

const PATH = "/v0/portal/key-templates";

const normalize = (raw: unknown): KeyTemplate => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    id: String(record.id ?? ""),
    name: String(record.name ?? ""),
    "quota-limits": normalizeQuotaMatrix(record["quota-limits"]),
    "model-rules": normalizeModelRules(record["model-rules"]),
    pricing: normalizePricing(record.pricing),
    key_ids: Array.isArray(record.key_ids) ? record.key_ids.map(String) : [],
    version: Number(record.version) || 0,
  };
};

const bodyOf = (input: KeyTemplateInput) => ({
  name: input.name,
  "quota-limits": quotaMatrixToPatch(input.limits),
  "model-rules": input.rules,
  ...(input.pricing ? { pricing: input.pricing } : {}),
});

export const keyTemplatesApi = {
  list: async (): Promise<{ items: KeyTemplate[]; limit: number }> => {
    const answer = await portalClient.get<{ items?: unknown[]; limit?: number }>(PATH);
    return { items: (answer.items ?? []).map(normalize), limit: answer.limit ?? 0 };
  },
  create: async (input: KeyTemplateInput) => normalize(await portalClient.post<unknown>(PATH, bodyOf(input))),
  /** 整体替换；`version` 是改之前看到的版本，被别处改过就 409。 */
  update: async (id: string, version: number, input: KeyTemplateInput) =>
    normalize(await portalClient.put<unknown>(`${PATH}/${id}`, { ...bodyOf(input), version })),
  /** 跟着它的 Key 保留现在的额度。 */
  remove: (id: string) => portalClient.delete<unknown>(`${PATH}/${id}`),
};
