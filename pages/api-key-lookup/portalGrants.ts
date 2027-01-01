import { emptyQuotaMatrix, type QuotaMatrix } from "@code-proxy/api-client";
import type { ApiKeyLookupTab } from "./tabs";

/** 自己的哪几样数字给看。不给看的后端发来是 0 或缺失，页面不能照着写成 0。 */
export interface PortalFigures {
  today: boolean;
  requests: boolean;
  balance: boolean;
}

/** 看得到用量的那些额度：限额本身一直给，用了多少没给看的不画进度。 */
export const figuredLimits = (limits: QuotaMatrix, figures: PortalFigures): QuotaMatrix => {
  const none = emptyQuotaMatrix();
  return {
    cost: figures.balance ? limits.cost : none.cost,
    requests: figures.requests ? limits.requests : none.requests,
    tokens: figures.requests ? limits.tokens : none.tokens,
  };
};

/**
 * 门户账号从 /v0/portal/auth/me 拿到的权限。
 *
 * - 敏感词：只给管理员允许的账号。
 * - 隐私脱敏：后端在 capabilities 里声明了 `privacy-masking` 就有这个标签，而且一律只读——要不要
 *   脱敏、遮什么由管理员决定，门户只让用户知道脱敏怎么做、自己的请求遮了什么。旧后端不声明，也没有
 *   门户脱敏接口，就既不给标签、也不发任何请求——面板会自动更新到仍是旧后端的部署上。
 * - 其余按管理员给权限模板设的开关（features）。旧后端没有这些开关，原有的功能一律可用。
 */
export interface PortalGrants {
  /** 看可用模型和价格的那一页。关了只是不给看。 */
  models: boolean;
  /** 看怎么在自己电脑上用起来的那一页。旧后端没有教程，不出现。 */
  guide: boolean;
  words: boolean;
  /** 后端有门户脱敏。 */
  privacyMasking: boolean;
  /** 租户让用户用自己的邀请码邀请别人。旧后端没有这回事，不出现。 */
  invites: boolean;
  /** 后端与当前租户开放了自助支付充值。 */
  billing: boolean;
  /** 新建、修改、更换、删除自己的 Key。没有时仍能看到和复制。 */
  manageKeys: boolean;
  /** 给自己的 Key 设额度和按模型规则。没有时由管理员定，自己只能新建、改名、更换、删除。 */
  keyLimits: boolean;
  /** 把 Key 的额度存成模板，几把 Key 共用。 */
  keyTemplates: boolean;
  /** 看 Codex 额度重置的消息。 */
  quotaResets: boolean;
  /** 看账号池每天用掉多少、什么时候重置。 */
  resetPeriods: boolean;
  figures: PortalFigures;
}

export const NO_PORTAL_GRANTS: PortalGrants = {
  models: true,
  guide: false,
  words: false,
  privacyMasking: false,
  invites: false,
  billing: false,
  manageKeys: true,
  keyLimits: true,
  keyTemplates: false,
  quotaResets: false,
  resetPeriods: false,
  figures: { today: true, requests: true, balance: true },
};

/** 字段缺省按旧后端处理（单测里 me() 的假数据也常常不带它们）。 */
export const portalGrantsOf = (me: {
  wordPolicyAllowed?: boolean;
  privacyMasking?: boolean;
  invitesEnabled?: boolean;
  billingEnabled?: boolean;
  features?: Record<string, boolean> | null;
}): PortalGrants => ({
  models: me.features?.models !== false,
  guide: me.features?.["setup-guide"] === true,
  words: me.wordPolicyAllowed === true,
  privacyMasking: me.privacyMasking === true && me.features?.["privacy-masking"] !== false,
  invites: me.invitesEnabled === true,
  billing: me.billingEnabled === true,
  manageKeys: me.features?.["manage-keys"] !== false,
  keyLimits: me.features?.["key-limits"] !== false,
  keyTemplates: me.features?.["key-templates"] === true,
  quotaResets: me.features?.["quota-resets"] === true,
  resetPeriods: me.features?.["reset-periods"] === true,
  figures: {
    today: me.features?.["today-usage"] !== false,
    requests: me.features?.["requests-left"] !== false,
    balance: me.features?.balance !== false,
  },
});

/** 只拿着一把 Key 的人：查询页有自己的一套开关，随用量概要一起来。旧后端没有，原有的页都在。 */
export const keyGrantsOf = (features: Record<string, boolean> | undefined): PortalGrants => ({
  ...NO_PORTAL_GRANTS,
  models: features?.models !== false,
  guide: features?.["setup-guide"] === true,
});

/**
 * 服务状态、额度重置这类公开数据按谁的身份去读：登录了就是账号，没登录就是查询的那把 Key。
 * 账号还没改初始密码时后端什么都不给，先不问。
 */
export function publicSubjectOf(
  user: { id: string; must_change_password?: boolean } | null,
  queriedKey: string,
): { apiKey: string; portal: boolean; accountId?: string } | null {
  if (user) return user.must_change_password ? null : { apiKey: "", portal: true, accountId: user.id };
  return queriedKey ? { apiKey: queriedKey, portal: false } : null;
}

/** 用量、请求记录按谁去查：登录了就是账号，没登录就是查询的那把 Key。cacheKey 也拿来分开各人的缓存。 */
export type UsageLookupSubject =
  | { mode: "portal"; apiKey: ""; cacheKey: string }
  | { mode: "legacy"; apiKey: string; cacheKey: string };

export function usageSubjectOf(user: { id: string } | null, queriedKey: string): UsageLookupSubject | null {
  if (user) return { mode: "portal", apiKey: "", cacheKey: `account:${user.id}` };
  const apiKey = queriedKey.trim();
  return apiKey ? { mode: "legacy", apiKey, cacheKey: apiKey } : null;
}

/** 当前账号还有没有这个标签：退出、切换账号、权限被收回后不再停在没有的标签上。 */
export function portalTabAvailable(
  tab: ApiKeyLookupTab,
  signedIn: boolean,
  grants: PortalGrants,
): boolean {
  if (tab === "models") return grants.models;
  if (tab === "guide") return grants.guide;
  if (tab === "words") return signedIn && grants.words;
  if (tab === "privacy") return signedIn && grants.privacyMasking;
  if (tab === "invites") return signedIn && grants.invites;
  if (tab === "billing") return signedIn && grants.billing;
  return true;
}
