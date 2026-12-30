import {
  SENSITIVE_WORDS_FEATURE,
  type BillingMissingStep,
  type PortalFeature,
  type PortalFeatureSwitch,
} from "@code-proxy/api-client";

/** 面板认识的功能：后端那几项，加上另有总开关的敏感词。 */
export type KnownPortalFeature = PortalFeature | typeof SENSITIVE_WORDS_FEATURE;

/** 按用户在门户里看到它们的地方分组，组内也是看到的顺序。 */
export const PORTAL_FEATURE_GROUPS = [
  { id: "figures", features: ["today-usage", "requests-left", "balance", "request-costs"] },
  { id: "usage", features: ["service-status", "account-pools", "reset-periods", "quota-resets"] },
  { id: "keys", features: ["manage-keys", "key-limits", "key-templates"] },
  { id: "pages", features: ["models", "setup-guide", SENSITIVE_WORDS_FEATURE, "privacy-masking", "billing"] },
] as const satisfies readonly { id: string; features: readonly KnownPortalFeature[] }[];

const KNOWN: ReadonlySet<string> = new Set(
  PORTAL_FEATURE_GROUPS.flatMap((group) => group.features as readonly string[]),
);

/** 后端比面板新时会多出功能；没有文案的不列，免得只有一个看不懂的编号。 */
export const isKnownPortalFeature = (id: string): id is KnownPortalFeature => KNOWN.has(id);

/** 每组里后端有的那几项；一项都没有的组不出现。 */
export function groupPortalFeatures<T extends { id: string }>(items: readonly T[]) {
  return PORTAL_FEATURE_GROUPS.flatMap((group) => {
    const features = group.features.flatMap((id: KnownPortalFeature) => {
      const item = items.find((candidate) => candidate.id === id);
      return item ? [{ id, item }] : [];
    });
    return features.length > 0 ? [{ id: group.id, features }] : [];
  });
}

/**
 * 它所属的那一项关着时，返回那一项（和后端 portalaccess.BlockedBy 同一套规则）。没有就是 null。
 *
 * 账号池剩余是服务状态的一部分；每天的用量和恢复时间能推算出剩余，所以又归在账号池剩余下面。
 */
export function blockedBy(
  switches: readonly Pick<PortalFeatureSwitch, "id" | "requires">[],
  id: string,
  isOn: (id: string) => boolean,
): KnownPortalFeature | null {
  const seen = new Set<string>([id]);
  let required = switches.find((item) => item.id === id)?.requires;
  while (required && !seen.has(required)) {
    if (!isOn(required)) return isKnownPortalFeature(required) ? required : null;
    seen.add(required);
    const next: string = required;
    required = switches.find((item) => item.id === next)?.requires;
  }
  return null;
}

/** 充值差的那一步在「支付与收款」的哪一页补。 */
export const BILLING_STEP_PATH: Record<BillingMissingStep, string> = {
  switch: "/access/billing",
  channel: "/access/billing",
  plan: "/access/billing?tab=plans",
  binding: "/access/billing?tab=bindings",
};
