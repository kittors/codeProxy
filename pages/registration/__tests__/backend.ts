import { vi } from "vitest";
import type {
  InviteCode,
  InviteReward,
  InviteRule,
  InviteRulebook,
  InviteTerms,
  RegistrationOverview,
  RegistrationRecord,
  RegistrationSettings,
} from "@code-proxy/api-client";

/**
 * 注册页几份测试共用的假后端：设置和规则在内存里存一份，改了就真的变。
 * 各测试文件用 vi.mock 把真接口换成这里的；这个文件不能引用被换掉的模块，否则会互相等着对方加载。
 */

const api = {
  get: vi.fn(),
  updateSettings: vi.fn(),
  updateMail: vi.fn(),
  testMail: vi.fn(),
  invites: vi.fn(),
  createInvites: vi.fn(),
  updateInvite: vi.fn(),
  deleteInvite: vi.fn(),
  batchInvites: vi.fn(),
  records: vi.fn(),
};
const rules = { get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() };
export const mocks = {
  api,
  rules,
  getConfig: vi.fn(),
  profiles: vi.fn(),
  plans: vi.fn(),
  copy: vi.fn(),
  can: { current: (_permission: string): boolean => true },
};

export const authModule = {
  useOptionalAuth: () => ({ can: (permission: string) => mocks.can.current(permission) }),
};
export const apiModule = {
  configApi: { getConfig: mocks.getConfig },
  registrationApi: api,
  inviteRulesApi: rules,
  apiKeyPermissionProfilesApi: { list: mocks.profiles },
  billingAdminApi: { listPlans: mocks.plans },
};
export const uiModule = { copyTextToClipboard: mocks.copy };

// ── 规则 ──

export const credit = (
  to: InviteRule["to"],
  when: string,
  usd: number,
  params: Record<string, number> = {},
): InviteRule => ({
  to,
  when,
  when_params: params,
  give: "credit",
  give_params: { usd },
});
export const termsOf = (...list: InviteRule[]): InviteTerms => ({
  rules: list,
  max_people: 0,
  max_usd: 0,
});

const usdField = (value: number) => [
  { name: "usd", kind: "usd" as const, min: 0.01, max: 100_000, default: value },
];
const BUILTIN: Record<string, InviteTerms> = {
  spend_first: termsOf(credit("invitee", "signup", 5), credit("inviter", "spend", 5, { usd: 1 })),
  both: termsOf(credit("invitee", "signup", 5), credit("inviter", "signup", 5)),
  newcomer: termsOf(credit("invitee", "signup", 5)),
  paid: termsOf(credit("invitee", "signup", 5), credit("inviter", "paid", 5)),
  record: termsOf(),
};
export const rulebook = (change: Partial<InviteRulebook> = {}): InviteRulebook => ({
  triggers: [
    { id: "signup", fields: [], ready: true, needs: "" },
    { id: "spend", fields: usdField(1), ready: true, needs: "" },
    { id: "paid", fields: [], ready: false, needs: "payments" },
  ],
  rewards: [{ id: "credit", fields: usdField(5), ready: true, needs: "" }],
  templates: Object.entries(BUILTIN).map(([id, terms]) => ({
    id,
    builtin: true,
    modified: false,
    name: "",
    terms,
  })),
  selected: "spend_first",
  ...change,
});

// ── 设置 ──

export const SETTINGS: RegistrationSettings = {
  enabled: false,
  email_verification: true,
  invite_codes: false,
  invite_required: false,
  user_invites: true,
  invite_template: "spend_first",
  email_domain_mode: "any",
  email_domains: [],
  permission_profile_id: "",
  initial_credit_usd: 0,
  plan_ids: [],
  daily_limit: 100,
};
const MAIL: RegistrationOverview["mail"] = {
  provider: "smtp",
  from_address: "noreply@example.com",
  from_name: "Relay",
  smtp_host: "smtp.example.com",
  smtp_port: 465,
  smtp_security: "tls",
  smtp_username: "relay",
  smtp_password: "********",
  cloudflare_account_id: "",
  cloudflare_api_token: "",
  configured: true,
  ready: true,
  tested_at: "2027-01-01T08:00:00Z",
  last_error: "",
};
export const overview = (change: Partial<RegistrationOverview> = {}): RegistrationOverview => ({
  settings: SETTINGS,
  open: false,
  missing: [],
  reward_applies: true,
  mail: MAIL,
  stats: { today: 1, total: 3, with_invite: 2, reward_usd: 20, credit_usd: 15, active_invites: 0 },
  tenant_slug: "acme-labs",
  tenant_name: "Acme Labs",
  ...change,
});

/** 现在存着的样子；测试开头可以直接换掉。 */
export const stored = { overview: overview(), book: rulebook() };
export const withSettings = (
  change: Partial<RegistrationSettings>,
  rest: Partial<RegistrationOverview> = {},
) => {
  stored.overview = overview({ ...rest, settings: { ...SETTINGS, ...change } });
};

// ── 码和记录 ──

const AT = "2027-01-01T08:00:00Z";
export const invite = (code: string, change: Partial<InviteCode> = {}): InviteCode => ({
  id: `id-${code}`,
  code,
  note: "",
  terms: termsOf(credit("invitee", "signup", 10)),
  owner: null,
  max_uses: 0,
  used_count: 0,
  enabled: true,
  status: "active",
  created_by: "admin",
  created_at: AT,
  updated_at: AT,
  ...change,
});
export const reward = (
  id: string,
  rule: InviteRule,
  change: Partial<InviteReward> = {},
): InviteReward => ({
  id,
  rule,
  status: "granted",
  reason: "",
  amount_usd: rule.give_params.usd ?? 0,
  created_at: AT,
  ...change,
});
export const record = (
  email: string,
  change: Partial<RegistrationRecord> = {},
): RegistrationRecord => ({
  id: `id-${email}`,
  end_user_id: `user-${email}`,
  email,
  email_verified: true,
  invite_code_id: "",
  invite_code: "",
  initial_credit_usd: 5,
  inviter: null,
  rewards: [],
  created_at: AT,
  account_status: "active",
  ...change,
});

/** 每个测试开头叫一次：恢复成一家什么都没开的租户。 */
export function resetBackend() {
  vi.clearAllMocks();
  mocks.can.current = () => true;
  mocks.copy.mockResolvedValue(true);
  mocks.getConfig.mockResolvedValue({ capabilities: { registration: true } });
  mocks.profiles.mockResolvedValue([]);
  mocks.plans.mockResolvedValue([]);
  stored.overview = overview();
  stored.book = rulebook();
  api.get.mockImplementation(async () => stored.overview);
  api.updateSettings.mockImplementation(async (change: Partial<RegistrationSettings>) => {
    stored.overview = { ...stored.overview, settings: { ...stored.overview.settings, ...change } };
    return stored.overview;
  });
  api.invites.mockResolvedValue({ items: [], total: 0 });
  api.records.mockResolvedValue({ items: [], total: 0 });
  rules.get.mockImplementation(async () => stored.book);
  rules.create.mockImplementation(async (name: string, terms: InviteTerms) => {
    const made = {
      id: `own-${stored.book.templates.length}`,
      builtin: false,
      modified: false,
      name,
      terms,
    };
    return (stored.book = { ...stored.book, templates: [...stored.book.templates, made] });
  });
  rules.update.mockImplementation(async (id: string, name: string, terms: InviteTerms) => {
    const templates = stored.book.templates.map((item) =>
      item.id === id ? { ...item, name, terms, modified: item.builtin } : item,
    );
    return (stored.book = { ...stored.book, templates });
  });
  rules.remove.mockImplementation(async (id: string) => {
    const templates = stored.book.templates.flatMap((item) => {
      if (item.id !== id) return [item];
      return item.builtin ? [{ ...item, modified: false, terms: BUILTIN[id] }] : [];
    });
    return (stored.book = { ...stored.book, templates });
  });
}
