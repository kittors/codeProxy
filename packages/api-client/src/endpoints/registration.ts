import { apiClient } from "../client/client";
import { portalClient } from "../client/portal-client";
import { isRecord } from "./helpers";
import { adoptPortalLogin, type PortalLoginResult } from "./end-users";
import type { InviteReward, InviteRule, InviteTerms } from "./invite-rules";

/**
 * 用户自己注册门户账号。
 *
 * 后端（CliRelay internal/signup）两组接口：/v0/portal/registration 给没登录的人用，
 * /v0/management/registration 给管理员用。关着的时候前者只回 {open:false}，更旧的后端回 404，
 * 两种都当没开放。
 */

// ── 门户 ──

/** 注册页要问什么。 */
export interface RegistrationOffer {
  open: boolean;
  /** 在谁家注册。没开放时不说，也就看不出这个租户在不在。 */
  tenantName: string;
  emailVerification: boolean;
  inviteCodes: boolean;
  inviteRequired: boolean;
  /** 只收这些域名的邮箱；空着是都收。 */
  emailDomains: string[];
  initialCreditUsd: number;
}

export const REGISTRATION_CLOSED: RegistrationOffer = {
  open: false,
  tenantName: "",
  emailVerification: true,
  inviteCodes: false,
  inviteRequired: false,
  emailDomains: [],
  initialCreditUsd: 0,
};

const readNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const readStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export function readRegistrationOffer(payload: unknown): RegistrationOffer {
  if (!isRecord(payload) || payload.open !== true) return REGISTRATION_CLOSED;
  return {
    open: true,
    tenantName: typeof payload.tenant_name === "string" ? payload.tenant_name : "",
    emailVerification: payload.email_verification !== false,
    inviteCodes: payload.invite_codes === true,
    inviteRequired: payload.invite_required === true,
    emailDomains: readStrings(payload.email_domains),
    initialCreditUsd: readNumber(payload.initial_credit_usd),
  };
}

export interface RegistrationRequest {
  /** 在哪个租户注册，用注册地址里带的标识（slug）。没有标识就注册不了，系统租户也一样。 */
  tenant: string;
  email: string;
  /** 验证码换来的凭据；没开邮箱验证时空着。 */
  ticket: string;
  password: string;
  inviteCode: string;
}

/** 开好的账号，已经登录；两个数是它到账的额度。 */
export interface RegistrationResult {
  session: PortalLoginResult;
  initialCreditUsd: number;
  rewardUsd: number;
}

/** 一个邀请码给新用户什么。 */
export interface InvitePreview {
  /** 注册成功当场到账的额度。 */
  rewardUsd: number;
  /** 给新用户的全部规则，含以后才到账的。 */
  rules: InviteRule[];
}

export const portalRegistrationApi = {
  offer: async (tenant: string): Promise<RegistrationOffer> => {
    portalClient.loadFromStorage();
    return readRegistrationOffer(
      await portalClient.get<unknown>(`/v0/portal/registration?tenant=${encodeURIComponent(tenant)}`),
    );
  },
  /** 发验证码。返回隔多久能再发、这个码多久有效，都是秒。 */
  sendCode: async (
    tenant: string,
    email: string,
    locale: string,
  ): Promise<{ resendAfter: number; expiresIn: number }> => {
    const raw = await portalClient.post<unknown>("/v0/portal/registration/code", { tenant, email, locale });
    const body = isRecord(raw) ? raw : {};
    return {
      resendAfter: readNumber(body.resend_after_seconds) || 60,
      expiresIn: readNumber(body.expires_in_seconds) || 600,
    };
  },
  verifyCode: async (
    tenant: string,
    email: string,
    code: string,
  ): Promise<{ ticket: string; expiresIn: number }> => {
    const raw = await portalClient.post<unknown>("/v0/portal/registration/code/verify", { tenant, email, code });
    const body = isRecord(raw) ? raw : {};
    return {
      ticket: typeof body.ticket === "string" ? body.ticket : "",
      expiresIn: readNumber(body.expires_in_seconds) || 1800,
    };
  },
  /** 邀请码值多少；用不了时抛错，错误码说明原因。 */
  previewInvite: async (tenant: string, inviteCode: string, signal?: AbortSignal): Promise<InvitePreview> => {
    const raw = await portalClient.request<unknown>(
      "POST",
      "/v0/portal/registration/invite",
      { tenant, invite_code: inviteCode },
      false,
      { signal },
    );
    const body = isRecord(raw) ? raw : {};
    return {
      rewardUsd: readNumber(body.reward_usd),
      rules: Array.isArray(body.rules) ? (body.rules as InviteRule[]) : [],
    };
  },
  /** 开户并登录：成功后这台浏览器里就是新账号。 */
  register: async (request: RegistrationRequest): Promise<RegistrationResult> => {
    const raw = await portalClient.post<
      PortalLoginResult & { initial_credit_usd?: number; reward_usd?: number }
    >("/v0/portal/registration", {
      tenant: request.tenant,
      email: request.email,
      ticket: request.ticket,
      password: request.password,
      invite_code: request.inviteCode,
    });
    return {
      session: adoptPortalLogin(raw, true),
      initialCreditUsd: readNumber(raw.initial_credit_usd),
      rewardUsd: readNumber(raw.reward_usd),
    };
  },
};

// ── 后台 ──

export type RegistrationDomainMode = "any" | "allow" | "deny";

export interface RegistrationSettings {
  enabled: boolean;
  email_verification: boolean;
  invite_codes: boolean;
  invite_required: boolean;
  /** 用户能拿自己的邀请码邀请别人；关着就只剩后台发的码。 */
  user_invites: boolean;
  /** 用户的邀请码用哪一套规则，见 inviteRulesApi。 */
  invite_template: string;
  email_domain_mode: RegistrationDomainMode;
  email_domains: string[];
  /** 新账号绑定的额度模板，空着是不绑定。 */
  permission_profile_id: string;
  /** 新账号自带的总额度，加在模板给的上面。 */
  initial_credit_usd: number;
  /** 新账号能买的套餐。 */
  plan_ids: string[];
  /** 每天最多开多少个账号，0 是不限。 */
  daily_limit: number;
}

export type MailProvider = "" | "smtp" | "cloudflare";
export type MailSecurity = "tls" | "starttls" | "none";

/** 存着的密码和 Token 读出来是掩码；原样传回去表示不改。 */
export interface MailSettings {
  provider: MailProvider;
  from_address: string;
  from_name: string;
  smtp_host: string;
  smtp_port: number;
  smtp_security: MailSecurity;
  smtp_username: string;
  smtp_password: string;
  cloudflare_account_id: string;
  cloudflare_api_token: string;
  /** 填全了。 */
  configured: boolean;
  /** 填全了，而且用这份设置成功发出过测试邮件。 */
  ready: boolean;
  tested_at?: string;
  last_error: string;
  last_error_at?: string;
}

export type MailInput = Omit<
  MailSettings,
  "configured" | "ready" | "tested_at" | "last_error" | "last_error_at"
>;

/** 开关开着却还不能注册的原因：没配好发信、模板没了、新账号会没有任何限额。 */
export type RegistrationMissing = "mail" | "profile" | "limits";

export interface RegistrationStats {
  today: number;
  total: number;
  with_invite: number;
  reward_usd: number;
  credit_usd: number;
  active_invites: number;
}

export interface RegistrationOverview {
  settings: RegistrationSettings;
  open: boolean;
  missing: RegistrationMissing[];
  /** 新账号有总额度上限，奖励才有地方加。 */
  reward_applies: boolean;
  mail: MailSettings;
  stats: RegistrationStats;
  /** 注册地址一定要带上它，系统租户也一样。 */
  tenant_slug: string;
  /** 现在看的是哪个租户；访客在注册页上看到的也是这个名字。 */
  tenant_name: string;
}

/** 后台发的，还是用户自己的。 */
export type InviteKind = "issued" | "personal";
export type InviteStatus = "active" | "disabled" | "expired" | "used_up";

export interface InviteUser {
  id: string;
  username: string;
  /** active、disabled；删掉了是 deleted。 */
  status: string;
}

export interface InviteCode {
  id: string;
  code: string;
  note: string;
  /** 给新用户什么。用户自己的码没有单独的规则，这里是现在选中的那一套。 */
  terms: InviteTerms;
  /** 用户自己的码才有；后台发的是 null。 */
  owner: InviteUser | null;
  /** 0 是不限次数。 */
  max_uses: number;
  used_count: number;
  expires_at?: string;
  enabled: boolean;
  status: InviteStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface InviteCodeDraft {
  /** 自己起的码；空着就随机生成 count 个。 */
  code: string;
  count: number;
  note: string;
  /** 只留给新用户的那几条：后台发的码没有邀请人。 */
  terms: InviteTerms;
  max_uses: number;
  expires_at: string | null;
}

/** 用户自己的码只能改备注、停用和启用。 */
export interface InviteCodePatch {
  note?: string;
  terms?: InviteTerms;
  max_uses?: number;
  expires_at?: string;
  no_expiry?: boolean;
  enabled?: boolean;
}

export interface RegistrationRecord {
  id: string;
  end_user_id: string;
  email: string;
  email_verified: boolean;
  invite_code_id: string;
  invite_code: string;
  initial_credit_usd: number;
  /** 用了别人的邀请码时是那个人；用后台发的码，或没用码，是 null。 */
  inviter: InviteUser | null;
  /** 这次注册带来的每一份奖励，给谁看 rule.to。 */
  rewards: InviteReward[];
  created_at: string;
  /** 账号现在的状态；删掉了是 deleted。 */
  account_status: string;
}

export interface RegistrationPage<T> {
  items: T[];
  total: number;
}

const page = <T>(raw: RegistrationPage<T> | undefined): RegistrationPage<T> => ({
  items: raw?.items ?? [],
  total: raw?.total ?? 0,
});

/** 发信可能要等对方服务器，比普通请求久；和后端的 20 秒上限对齐再留点余量。 */
const MAIL_TEST_TIMEOUT_MS = 30_000;

export const registrationApi = {
  get: () => apiClient.get<RegistrationOverview>("/registration"),
  updateSettings: (change: Partial<RegistrationSettings>) =>
    apiClient.put<RegistrationOverview>("/registration/settings", change),
  updateMail: (mail: MailInput) => apiClient.put<RegistrationOverview>("/registration/mail", mail),
  testMail: (to: string, locale: string) =>
    apiClient.post<RegistrationOverview>("/registration/mail/test", { to, locale }, { timeoutMs: MAIL_TEST_TIMEOUT_MS }),
  invites: async (query: { kind?: InviteKind | ""; status?: InviteStatus | ""; search?: string; page?: number; size?: number }) =>
    page(
      await apiClient.get<RegistrationPage<InviteCode>>("/registration/invite-codes", {
        params: { kind: query.kind || undefined, status: query.status || undefined, search: query.search || undefined, page: query.page ?? 1, size: query.size ?? 20 },
      }),
    ),
  createInvites: async (draft: InviteCodeDraft): Promise<InviteCode[]> =>
    (await apiClient.post<{ items: InviteCode[] }>("/registration/invite-codes", draft)).items,
  updateInvite: (id: string, patch: InviteCodePatch) =>
    apiClient.patch<InviteCode>(`/registration/invite-codes/${encodeURIComponent(id)}`, patch),
  deleteInvite: (id: string) => apiClient.delete(`/registration/invite-codes/${encodeURIComponent(id)}`),
  batchInvites: (action: "enable" | "disable" | "delete", ids: string[]) =>
    apiClient.post<{ changed: number }>("/registration/invite-codes/batch", { action, ids }),
  records: async (query: { inviteCodeId?: string; search?: string; page?: number; size?: number }) =>
    page(
      await apiClient.get<RegistrationPage<RegistrationRecord>>("/registration/records", {
        params: {
          invite_code_id: query.inviteCodeId || undefined,
          search: query.search || undefined,
          page: query.page ?? 1,
          size: query.size ?? 20,
        },
      }),
    ),
};
