import {
  QUOTA_METRICS,
  QUOTA_WINDOWS,
  quotaMatrixChanges,
  quotaMatrixToPatch,
  type AccessPolicyCapabilities,
  type ApiKeyPermissionProfile,
  type EndUser,
  type EndUserUpdateBody,
  type ModelRoute,
  type ModelRule,
  type QuotaCellKey,
  type QuotaMatrix,
  type QuotaMetric,
} from "@code-proxy/api-client";
import {
  draftToPricing,
  draftToRoutes,
  draftToRules,
  foldPricing,
  formatDraftValue,
  parseMatrixDraft,
  parseQuotaInput,
  policyToDraft,
  pricingToDraft,
  samePricing,
  type AccessPolicyDraft,
  type PricingDraft,
} from "@features/access-policy";
import type { AccessScopeValue } from "@features/api-key-restrictions";

export type PolicySource = "template" | "custom";

/** 编辑账号的完整表单。数字字段保留输入框里的原文，保存时再解析。 */
export interface AccountEditForm {
  username: string;
  displayName: string;
  password: string;
  source: PolicySource;
  /** source 为 template 时选中的模板。 */
  permissionProfileId: string;
  policy: AccessPolicyDraft;
  /** 账号自己的倍率：绑定模板时也能改，没设到的模型看模板的。 */
  pricing: PricingDraft;
  access: AccessScopeValue;
  concurrencyLimit: string;
  rpmLimit: string;
  tpmLimit: string;
  systemPrompt: string;
}

/** 模板管理的那部分（除资料、累计消费与倍率以外的全部）。 */
export type ManagedPolicy = Pick<
  AccountEditForm,
  "policy" | "access" | "concurrencyLimit" | "rpmLimit" | "tpmLimit" | "systemPrompt"
>;

type Capabilities = Pick<AccessPolicyCapabilities, "quotaGrants">;

/** 绑定模板后，总额度里还能单独多给的那几种：旧后端只有花费。 */
const ownMetrics = ({ quotaGrants }: Capabilities): readonly QuotaMetric[] => (quotaGrants ? QUOTA_METRICS : ["cost"]);

/** 绑定模板后账号上还能单独改的格子：总额度是发给账号的，不是模板属性。填的是模板之外另给多少。 */
export const accountOwnedCells = (capabilities: Capabilities): ReadonlySet<QuotaCellKey> =>
  new Set(ownMetrics(capabilities).map((metric) => `${metric}.lifetime` as const));

/** 模板给每个用户的总额度，和账号自己填的那份相加才是能用的。 */
export const grantedByProfile = (
  profile: ApiKeyPermissionProfile | null,
  capabilities: Pick<AccessPolicyCapabilities, "quotaGrants" | "billingRates">,
): ReadonlyMap<QuotaCellKey, number> =>
  new Map(
    ownMetrics(capabilities).flatMap((metric): [QuotaCellKey, number][] => {
      const granted = profile?.["quota-limits"][metric].lifetime ?? 0;
      return granted > 0 && (metric !== "cost" || capabilities.billingRates) ? [[`${metric}.lifetime`, granted]] : [];
    }),
  );

/** 账号自己拥有、和模板给的那份合起来用的几样。 */
export interface OwnAllowance {
  lifetime: Record<QuotaMetric, string>;
  pricing: PricingDraft;
}

export const pickOwnAllowance = ({ policy: { limits }, pricing }: AccountEditForm): OwnAllowance => ({
  lifetime: { cost: limits.cost.lifetime, requests: limits.requests.lifetime, tokens: limits.tokens.lifetime },
  pricing,
});

const withLifetime = (
  limits: AccessPolicyDraft["limits"],
  lifetime: Partial<Record<QuotaMetric, string>>,
): AccessPolicyDraft["limits"] => ({
  cost: { ...limits.cost, lifetime: lifetime.cost ?? limits.cost.lifetime },
  requests: { ...limits.requests, lifetime: lifetime.requests ?? limits.requests.lifetime },
  tokens: { ...limits.tokens, lifetime: lifetime.tokens ?? limits.tokens.lifetime },
});

export const withOwnAllowance = (form: AccountEditForm, own: OwnAllowance): AccountEditForm => ({
  ...form,
  policy: { ...form.policy, limits: withLifetime(form.policy.limits, own.lifetime) },
  pricing: own.pricing,
});

/** 单独多给过的次数与 Token。 */
const bonusLifetime = (user: EndUser, capabilities: Capabilities): Partial<Record<QuotaMetric, string>> =>
  capabilities.quotaGrants
    ? {
        requests: formatDraftValue("requests", user["bonus-quota"]?.requests ?? 0),
        tokens: formatDraftValue("tokens", user["bonus-quota"]?.tokens ?? 0),
      }
    : {};

/**
 * 绑定着模板的账号改成单独设置：模板另给的总额度与倍率并进账号自己的，和后端解绑时的做法一致——
 * 不会一解绑就少了额度、或悄悄变回原价。
 */
export const foldProfileAllowance = (
  own: OwnAllowance,
  user: EndUser,
  capabilities: Capabilities,
): OwnAllowance => {
  const limits = user["quota-limits"];
  const bonus = user["bonus-quota"];
  const granted: Record<QuotaMetric, number> = {
    cost: user["profile-spending-limit"] ?? 0,
    requests: capabilities.quotaGrants ? limits.requests.lifetime - (bonus?.requests ?? 0) : 0,
    tokens: capabilities.quotaGrants ? limits.tokens.lifetime - (bonus?.tokens ?? 0) : 0,
  };
  const folded = (metric: QuotaMetric) =>
    granted[metric] > 0
      ? formatDraftValue(metric, (parseQuotaInput(metric, own.lifetime[metric]).value ?? 0) + granted[metric])
      : own.lifetime[metric];
  return {
    lifetime: { cost: folded("cost"), requests: folded("requests"), tokens: folded("tokens") },
    pricing: foldPricing(own.pricing, user["profile-pricing"]),
  };
};

const countText = (value: number | undefined) => (value && value > 0 ? String(value) : "");

export const countFromText = (value: string): number => {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const accessOf = (source: {
  "allowed-models"?: string[];
  "allowed-channels"?: string[];
  "allowed-channel-groups"?: string[];
}): AccessScopeValue => ({
  allowedModels: [...(source["allowed-models"] ?? [])],
  allowedChannels: [...(source["allowed-channels"] ?? [])],
  allowedChannelGroups: [...(source["allowed-channel-groups"] ?? [])],
  useExactChannels: (source["allowed-channels"] ?? []).length > 0,
});

/**
 * 账号列表返回的是模板覆盖后的生效值，所以绑定模板的账号打开时看到的就是模板的值；总额度那一列例外，
 * 填的是模板之外另给这个账号的（见 accountOwnedCells）。
 */
export const accountToForm = (user: EndUser, capabilities: Capabilities): AccountEditForm => {
  const profileId = (user["permission-profile-id"] ?? "").trim();
  const policy = policyToDraft({
    limits: user["quota-limits"],
    rules: user["model-rules"],
    routes: user["model-routes"],
  });
  return {
    username: user.username,
    displayName: user.display_name,
    password: "",
    source: profileId ? "template" : "custom",
    permissionProfileId: profileId,
    policy: profileId
      ? { ...policy, limits: withLifetime(policy.limits, bonusLifetime(user, capabilities)) }
      : policy,
    pricing: pricingToDraft(user.pricing),
    access: accessOf(user),
    concurrencyLimit: countText(user["concurrency-limit"]),
    rpmLimit: countText(user["rpm-limit"]),
    tpmLimit: countText(user["tpm-limit"]),
    systemPrompt: user["system-prompt"] ?? "",
  };
};

export const pickManagedPolicy = (form: AccountEditForm): ManagedPolicy => ({
  policy: form.policy,
  access: form.access,
  concurrencyLimit: form.concurrencyLimit,
  rpmLimit: form.rpmLimit,
  tpmLimit: form.tpmLimit,
  systemPrompt: form.systemPrompt,
});

/** 单独设置的账号改用模板时，总额度里留给它自己的那份：花费不变，次数与 Token 只剩单独多给过的。 */
export const ownBesideProfile = (
  form: AccountEditForm,
  user: EndUser,
  capabilities: Capabilities,
): Partial<Record<QuotaMetric, string>> => ({
  cost: form.policy.limits.cost.lifetime,
  ...bonusLifetime(user, capabilities),
});

/** 模板的值铺进表单；总额度那几格是账号自己的（own），没有给的就照模板。 */
export const profileToManagedPolicy = (
  profile: ApiKeyPermissionProfile,
  own: Partial<Record<QuotaMetric, string>>,
): ManagedPolicy => {
  const policy = policyToDraft({
    limits: profile["quota-limits"],
    rules: profile["model-rules"],
    routes: profile["model-routes"],
  });
  policy.limits = withLifetime(policy.limits, own);
  return {
    policy,
    access: accessOf(profile),
    concurrencyLimit: countText(profile["concurrency-limit"]),
    rpmLimit: countText(profile["rpm-limit"]),
    tpmLimit: countText(profile["tpm-limit"]),
    systemPrompt: profile["system-prompt"],
  };
};

const canonicalRules = (rules: readonly ModelRule[]) =>
  JSON.stringify(
    rules.map((rule) => [
      rule.id,
      rule.name ?? "",
      rule.models,
      QUOTA_METRICS.map((metric) => QUOTA_WINDOWS.map((window) => rule.limits[metric][window])),
      rule["fallback-model"] ?? "",
    ]),
  );

const canonicalRoutes = (routes: readonly ModelRoute[]) =>
  JSON.stringify(routes.map((route) => [route.id, route.from, route.to]));

const sameList = (a: readonly string[] | undefined, b: readonly string[]) =>
  JSON.stringify(a ?? []) === JSON.stringify(b);

/** 旧后端绑定模板时不会自己复制模板快照，沿用旧面板的做法把模板的值一并提交。 */
const legacyProfileFields = (profile: ApiKeyPermissionProfile): EndUserUpdateBody => ({
  "daily-limit": profile["daily-limit"],
  "total-quota": profile["total-quota"],
  "concurrency-limit": profile["concurrency-limit"],
  "rpm-limit": profile["rpm-limit"],
  "tpm-limit": profile["tpm-limit"],
  "allowed-models": [...profile["allowed-models"]],
  "allowed-channels": [...profile["allowed-channels"]],
  "allowed-channel-groups": [...profile["allowed-channel-groups"]],
  "system-prompt": profile["system-prompt"],
});

/** 旧后端只认识扁平字段：把矩阵里它能保存的格子按原字段名写出（只写有变化的）。 */
const legacyMatrixPatch = (next: QuotaMatrix, prev: QuotaMatrix): EndUserUpdateBody => {
  const body: EndUserUpdateBody = {};
  if (next.requests.day !== prev.requests.day) body["daily-limit"] = next.requests.day;
  if (next.requests.lifetime !== prev.requests.lifetime) body["total-quota"] = next.requests.lifetime;
  if (next.cost.lifetime !== prev.cost.lifetime) body["spending-limit"] = next.cost.lifetime;
  const periods = ["5h", "day", "week", "month"] as const;
  if (periods.some((period) => next.cost[period] !== prev.cost[period])) {
    body["daily-spending-limit"] = next.cost.day;
    body["period-spending-limits"] = {
      "5h": next.cost["5h"],
      day: next.cost.day,
      week: next.cost.week,
      month: next.cost.month,
    };
  }
  return body;
};

/**
 * 把表单翻译成 PATCH 请求体，只带有变化的字段。
 *
 * - 绑定模板：模板是权威，只提交模板 id 与账号自己另有的总额度、倍率；
 * - 单独设置：提交改动过的额度、倍率、规则、路由、访问范围与速率。从模板解绑时后端会清掉模板
 *   带来的规则、路由与访问范围（旧面板看不到它们），所以解绑这一次把要保留的值全部显式带上。
 */
export const buildAccountUpdate = (
  user: EndUser,
  form: AccountEditForm,
  profiles: readonly ApiKeyPermissionProfile[],
  capabilities: AccessPolicyCapabilities,
): EndUserUpdateBody => {
  const body: EndUserUpdateBody = {};
  const username = form.username.trim();
  const displayName = form.displayName.trim();
  if (username && username !== user.username) body.username = username;
  if (displayName && displayName !== user.display_name) body.display_name = displayName;
  if (form.password.trim()) body.password = form.password;

  const prevProfile = (user["permission-profile-id"] ?? "").trim();
  const nextProfile = form.source === "template" ? form.permissionProfileId.trim() : "";
  if (nextProfile !== prevProfile) body["permission-profile-id"] = nextProfile;
  const next = parseMatrixDraft(form.policy.limits).matrix;
  const prev = user["quota-limits"];
  if (capabilities.billingRates) {
    const pricing = draftToPricing(form.pricing);
    if ((prevProfile && !nextProfile) || !samePricing(pricing, user.pricing)) body.pricing = pricing;
  }

  if (nextProfile) {
    if (quotaMatrixChanges(next, prev).cost?.lifetime !== undefined) {
      if (capabilities.accessPolicy) body["quota-limits"] = { cost: { lifetime: next.cost.lifetime } };
      else body["spending-limit"] = next.cost.lifetime;
    }
    if (capabilities.quotaGrants) {
      const bonus: NonNullable<EndUserUpdateBody["bonus-quota"]> = {};
      for (const metric of ["requests", "tokens"] as const) {
        if (next[metric].lifetime !== (user["bonus-quota"]?.[metric] ?? 0)) bonus[metric] = next[metric].lifetime;
      }
      if (Object.keys(bonus).length > 0) body["bonus-quota"] = bonus;
    }
    const profile = profiles.find((item) => item.id === nextProfile);
    if (!capabilities.accessPolicy && profile && nextProfile !== prevProfile) {
      Object.assign(body, legacyProfileFields(profile));
    }
    return body;
  }

  const unbinding = prevProfile !== "";
  if (capabilities.accessPolicy) {
    const limits = unbinding ? quotaMatrixToPatch(next) : quotaMatrixChanges(next, prev);
    if (Object.keys(limits).length > 0) body["quota-limits"] = limits;
    const rules = draftToRules(form.policy.rules);
    if (unbinding || canonicalRules(rules) !== canonicalRules(user["model-rules"])) body["model-rules"] = rules;
    const routes = draftToRoutes(form.policy.routes);
    if (unbinding || canonicalRoutes(routes) !== canonicalRoutes(user["model-routes"])) {
      body["model-routes"] = routes;
    }
    const channels = form.access.useExactChannels ? form.access.allowedChannels : [];
    if (unbinding || !sameList(user["allowed-models"], form.access.allowedModels)) {
      body["allowed-models"] = [...form.access.allowedModels];
    }
    if (unbinding || !sameList(user["allowed-channel-groups"], form.access.allowedChannelGroups)) {
      body["allowed-channel-groups"] = [...form.access.allowedChannelGroups];
    }
    if (unbinding || !sameList(user["allowed-channels"], channels)) body["allowed-channels"] = [...channels];
    const prompt = form.systemPrompt.trim();
    if (unbinding || prompt !== (user["system-prompt"] ?? "")) body["system-prompt"] = prompt;
  } else {
    Object.assign(body, legacyMatrixPatch(next, prev));
  }

  const rate = {
    "concurrency-limit": countFromText(form.concurrencyLimit),
    "rpm-limit": countFromText(form.rpmLimit),
    "tpm-limit": countFromText(form.tpmLimit),
  } as const;
  for (const field of Object.keys(rate) as Array<keyof typeof rate>) {
    if (unbinding || rate[field] !== (user[field] ?? 0)) body[field] = rate[field];
  }
  return body;
};
