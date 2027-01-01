import { apiClient } from "../client/client";
import { portalClient } from "../client/portal-client";

/**
 * 邀请规则：谁、什么时候、得到什么。
 *
 * 时机和奖励各有哪几种由后端说了算（CliRelay internal/signup 的 Catalog），表单照清单画：后端多登记一种，
 * 这里不用改，只补三种语言的说法（features/invite-rules）。
 */

/** 谁得到奖励：邀请人，还是刚注册的人。 */
export type InviteParty = "inviter" | "invitee";

/** 一条规则。when、give 是清单里的标识，旁边是它们各自要填的数。 */
export interface InviteRule {
  to: InviteParty;
  when: string;
  when_params: Record<string, number>;
  give: string;
  give_params: Record<string, number>;
}

/** 一整份规则。两个上限都是对每个邀请人说的，0 是不限。 */
export interface InviteTerms {
  rules: InviteRule[];
  max_people: number;
  max_usd: number;
}

/** 某种时机或奖励要填的一个数。 */
export interface InviteRuleField {
  name: string;
  kind: "usd" | "count";
  min: number;
  max: number;
  default: number;
}

export interface InviteRuleKind {
  id: string;
  fields: InviteRuleField[];
  /** 现在能不能用；不能用时 needs 说明缺什么。 */
  ready: boolean;
  /** 依赖的功能，目前只有 payments（收款）；空着是不依赖。 */
  needs: string;
}

export interface InviteTemplate {
  id: string;
  /** 内置的不能删，能改、能恢复成原样。 */
  builtin: boolean;
  /** 内置的被改过。 */
  modified: boolean;
  /** 内置且没改过名时是空的，名字由页面按 id 翻译。 */
  name: string;
  terms: InviteTerms;
}

export interface InviteRulebook {
  /** 时机的清单。 */
  triggers: InviteRuleKind[];
  /** 奖励的清单。 */
  rewards: InviteRuleKind[];
  templates: InviteTemplate[];
  /** 用户的邀请码现在用哪一套。 */
  selected: string;
}

const path = (id: string) => `/registration/invite-rules/${encodeURIComponent(id)}`;

/** 每个接口都回整份，页面直接换上。换用哪一套走 registrationApi.updateSettings({ invite_template })。 */
export const inviteRulesApi = {
  get: () => apiClient.get<InviteRulebook>("/registration/invite-rules"),
  create: (name: string, terms: InviteTerms) =>
    apiClient.post<InviteRulebook>("/registration/invite-rules", { name, terms }),
  update: (id: string, name: string, terms: InviteTerms) =>
    apiClient.put<InviteRulebook>(path(id), { name, terms }),
  /** 自己建的删掉；内置的恢复成原样。正在用的自建模板删不掉（409 invite_rules_in_use）。 */
  remove: (id: string) => apiClient.delete<InviteRulebook>(path(id)),
};

// ── 奖励 ──

/** pending 是还没到时机；skipped 是到了但没发；cancelled 是永远等不到了（账号删了）。 */
export type InviteRewardStatus = "pending" | "granted" | "skipped" | "cancelled";

/**
 * 没发的原因。pending 时也可能有：recipient_disabled、invitee_disabled 是账号停用期间先不发，恢复后接着算。
 * 不认识的原因按「没发」说就行。
 */
export type InviteRewardReason =
  | ""
  | "unlimited"
  | "cap_people"
  | "cap_usd"
  | "recipient_disabled"
  | "recipient_deleted"
  | "invitee_disabled"
  | "invitee_deleted";

export interface InviteReward {
  id: string;
  rule: InviteRule;
  status: InviteRewardStatus;
  reason: InviteRewardReason;
  /** 这份奖励折合多少美元；不是美元额度的奖励是 0。 */
  amount_usd: number;
  created_at: string;
  settled_at?: string;
  /** 还没到时机的走到哪了，例如已经用了 0.6、要用满 1。 */
  progress?: { have: number; need: number };
}

// ── 门户里自己的邀请页 ──

export interface InvitedPerson {
  id: string;
  /** 打过码的邮箱。 */
  email: string;
  joined_at: string;
  /** 因为邀请了这个人，自己得到的；规则里没有给邀请人的就是空的。 */
  rewards: InviteReward[];
}

export interface PortalInvites {
  code: string;
  /** 邀请链接要带上的租户标识。 */
  tenant_slug: string;
  /** 管理员单独停用了这个码时是 false。 */
  enabled: boolean;
  /** 现在的规则；只影响以后注册的人。 */
  terms: InviteTerms;
  /** 自己的账号有总额度上限，奖励才有地方加。没有上限的本来就不限额。 */
  reward_applies: boolean;
  summary: { people: number; earned_usd: number; pending_usd: number };
  people: InvitedPerson[];
  total: number;
}

export const portalInvitesApi = {
  /** 第一次打开时后端顺手补一个码。没开放时回 403 invites_closed。 */
  get: (page = 1, size = 20) =>
    portalClient.get<PortalInvites>(`/v0/portal/invites?page=${page}&size=${size}`),
};
