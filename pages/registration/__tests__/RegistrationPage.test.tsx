import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiClientError, type InviteCode, type RegistrationOverview, type RegistrationSettings } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { RegistrationPage } from "../RegistrationPage";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  api: {
    get: vi.fn(),
    updateSettings: vi.fn(),
    setHome: vi.fn(),
    updateMail: vi.fn(),
    testMail: vi.fn(),
    invites: vi.fn(),
    createInvites: vi.fn(),
    updateInvite: vi.fn(),
    deleteInvite: vi.fn(),
    batchInvites: vi.fn(),
    records: vi.fn(),
  },
  profiles: vi.fn(),
  plans: vi.fn(),
  copy: vi.fn(),
  can: { current: (_permission: string): boolean => true },
}));

vi.mock("@app/providers/AuthProvider", () => ({
  useOptionalAuth: () => ({ can: (permission: string) => mocks.can.current(permission) }),
}));
vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    configApi: { getConfig: mocks.getConfig },
    registrationApi: mocks.api,
    apiKeyPermissionProfilesApi: { list: mocks.profiles },
    billingAdminApi: { listPlans: mocks.plans },
  };
});
vi.mock("@code-proxy/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/ui")>()),
  copyTextToClipboard: mocks.copy,
}));

const SETTINGS: RegistrationSettings = {
  enabled: false,
  email_verification: true,
  invite_codes: false,
  invite_required: false,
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
let current: RegistrationOverview;
const overview = (change: Partial<RegistrationOverview> = {}): RegistrationOverview => ({
  settings: SETTINGS,
  open: false,
  missing: [],
  reward_applies: true,
  mail: MAIL,
  stats: { today: 1, total: 3, with_invite: 2, reward_usd: 20, credit_usd: 15, active_invites: 0 },
  tenant_slug: "",
  home: true,
  home_tenant: "",
  ...change,
});
const invite = (code: string, change: Partial<InviteCode> = {}): InviteCode => ({
  id: `id-${code}`,
  code,
  note: "",
  reward_usd: 10,
  max_uses: 0,
  used_count: 0,
  enabled: true,
  status: "active",
  created_by: "admin",
  created_at: "2027-01-01T08:00:00Z",
  updated_at: "2027-01-01T08:00:00Z",
  ...change,
});
const refused = (status: number, code: string, details: Record<string, unknown> = {}) =>
  new ApiClientError({ message: code, status, payload: { error: { code, message: code, details } } });

const renderPage = (query = "") =>
  render(
    <MemoryRouter initialEntries={[`/access/registration${query}`]}>
      <ThemeProvider>
        <ToastProvider>
          <RegistrationPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
const WAIT = { timeout: 5000 };
const toggle = (name: string) => screen.findByRole("switch", { name }, WAIT);

beforeEach(async () => {
  await i18n.changeLanguage("zh-CN");
  vi.clearAllMocks();
  mocks.can.current = () => true;
  mocks.copy.mockResolvedValue(true);
  mocks.getConfig.mockResolvedValue({ capabilities: { registration: true } });
  mocks.profiles.mockResolvedValue([]);
  mocks.plans.mockResolvedValue([]);
  current = overview();
  mocks.api.get.mockImplementation(async () => current);
  mocks.api.updateSettings.mockImplementation(async (change: Partial<RegistrationSettings>) => {
    current = { ...current, settings: { ...current.settings, ...change } };
    return current;
  });
  mocks.api.invites.mockResolvedValue({ items: [], total: 0 });
  mocks.api.records.mockResolvedValue({ items: [], total: 0 });
});

describe("注册设置", () => {
  test("旧后端没声明就说清楚，一个请求都不发", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: {} });
    renderPage();
    expect(await screen.findByText("当前后端还不支持自助注册", {}, WAIT)).toBeInTheDocument();
    expect(mocks.api.get).not.toHaveBeenCalled();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  test("拨一下就存；没开邀请码时看不到「必须填」", async () => {
    const user = userEvent.setup();
    renderPage();
    const invites = await toggle("邀请码");
    expect(screen.queryByRole("switch", { name: "必须填邀请码" })).toBeNull();
    await user.click(invites);
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_codes: true });
    expect(await toggle("必须填邀请码")).not.toBeChecked();
    expect(await screen.findByText("已保存，立即生效")).toBeInTheDocument();
    expect(screen.getByText(/还没有能用的邀请码。/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去新建" })).toHaveAttribute("href", expect.stringContaining("tab=invites"));
  });

  test("没存上就拨回来，并说明原因", async () => {
    const user = userEvent.setup();
    mocks.api.updateSettings.mockRejectedValue(new Error("断网了"));
    renderPage();
    const verify = await toggle("验证邮箱");
    await user.click(verify);
    expect(await screen.findByText("没保存成功：断网了")).toBeInTheDocument();
    expect(verify).toBeChecked();
  });

  test("开了但条件不全：列出差什么，带着去补的入口，不给注册地址", async () => {
    current = overview({ settings: { ...SETTINGS, enabled: true }, missing: ["mail", "limits"] });
    renderPage();
    expect(await screen.findByText("还没真正开放，差下面这些：", {}, WAIT)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去配发信" })).toHaveAttribute("href", expect.stringContaining("tab=mail"));
    expect(screen.getByText(/新账号没有任何限额/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "复制注册地址" })).toBeNull();
  });

  test("真的开放了才给注册地址，业务租户的带着租户标识", async () => {
    const user = userEvent.setup();
    current = overview({ settings: { ...SETTINGS, enabled: true }, open: true, tenant_slug: "acme" });
    renderPage();
    await user.click(await screen.findByRole("button", { name: "复制注册地址" }, WAIT));
    expect(mocks.copy).toHaveBeenCalledWith(`${window.location.origin}/manage/portal?signup=1&tenant=acme`);
  });

  test("业务租户：只有地址能注册，平台管理员能让门户登录页也注册到这里", async () => {
    const user = userEvent.setup();
    const acme = { settings: { ...SETTINGS, enabled: true }, open: true, tenant_slug: "acme" };
    current = overview({ ...acme, home: false, home_tenant: "Globex" });
    mocks.api.setHome.mockImplementation(async (on: boolean) => (current = overview({ ...acme, home: on })));
    renderPage();
    const home = await toggle("门户登录页直接能注册");
    expect(home).not.toBeChecked();
    expect(screen.getByText(/别人用注册地址就能自己开账号/)).toBeInTheDocument();
    expect(screen.getByText("现在归「Globex」，打开后换到这里。")).toBeInTheDocument();
    await user.click(home);
    expect(mocks.api.setHome).toHaveBeenCalledWith(true);
    await waitFor(() => expect(home).toBeChecked());
    expect(screen.getByText("现在归「Globex」，打开后换到这里。").closest("[inert]")).not.toBeNull();
    expect(mocks.api.updateSettings).not.toHaveBeenCalled();
  });

  test("登录页的归属：租户自己的管理员看不到，系统租户本来就在也不问", async () => {
    current = overview({ settings: { ...SETTINGS, enabled: true }, open: true });
    const { unmount } = renderPage();
    await screen.findByRole("button", { name: "复制注册地址" }, WAIT);
    expect(screen.queryByRole("switch", { name: "门户登录页直接能注册" })).toBeNull();
    unmount();
    mocks.can.current = (permission) => permission !== "platform.tenants.update";
    current = overview({ settings: { ...SETTINGS, enabled: true }, open: true, tenant_slug: "acme", home: false });
    renderPage();
    await screen.findByRole("button", { name: "复制注册地址" }, WAIT);
    expect(screen.queryByRole("switch", { name: "门户登录页直接能注册" })).toBeNull();
  });

  test("「只收这些」要先填域名，和域名一起存", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("radio", { name: "只收这些" }, WAIT));
    expect(mocks.api.updateSettings).not.toHaveBeenCalled();
    expect(screen.getByText("填上至少一个域名才会生效。")).toBeInTheDocument();
    await user.type(screen.getByLabelText("邮箱域名"), "@QQ.com，gmail.com qq.com{Enter}");
    await waitFor(() =>
      expect(mocks.api.updateSettings).toHaveBeenCalledWith({
        email_domain_mode: "allow",
        email_domains: ["qq.com", "gmail.com"],
      }),
    );
    expect(await screen.findByDisplayValue("qq.com, gmail.com")).toBeInTheDocument();
  });

  test("金额和人数：离开输入框才存，填错留着原样并说明", async () => {
    const user = userEvent.setup();
    renderPage();
    const credit = await screen.findByLabelText("自带额度", {}, WAIT);
    await user.clear(credit);
    await user.type(credit, "2.5");
    expect(mocks.api.updateSettings).not.toHaveBeenCalled();
    await user.tab();
    await waitFor(() => expect(mocks.api.updateSettings).toHaveBeenCalledWith({ initial_credit_usd: 2.5 }));
    const daily = screen.getByLabelText("每天最多注册多少个");
    await user.clear(daily);
    await user.type(daily, "abc{Enter}");
    expect(await screen.findByText("填 0 到 100000 的整数")).toBeInTheDocument();
    expect(daily).toHaveValue("abc");
    expect(mocks.api.updateSettings).toHaveBeenCalledTimes(1);
  });

  test("只能看的人：开关拨不动，没有新建和保存", async () => {
    mocks.can.current = (permission) => permission !== "end_users.write";
    const user = userEvent.setup();
    renderPage();
    expect(await toggle("开放注册")).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: "邀请码" }));
    await screen.findByText("还没有邀请码", {}, WAIT);
    expect(screen.queryByRole("button", { name: "新建邀请码" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "发信" }));
    await screen.findByText("发信邮箱", {}, WAIT);
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    expect(screen.queryByRole("button", { name: "发测试邮件" })).toBeNull();
  });
});

describe("邀请码", () => {
  const openModal = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click((await screen.findAllByRole("button", { name: "新建邀请码" }, WAIT))[0]);
    return screen.findByRole("dialog");
  };

  test("功能没开时提醒，点一下就打开", async () => {
    const user = userEvent.setup();
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("button", { name: "打开" }, WAIT));
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_codes: true });
    await waitFor(() => expect(screen.queryByText(/邀请码还没打开/)).toBeNull());
  });

  test("随机生成默认一码一次；建完直接给码和链接", async () => {
    const user = userEvent.setup();
    mocks.api.createInvites.mockResolvedValue([invite("AAAA-1111"), invite("BBBB-2222")]);
    renderPage("?tab=invites");
    const dialog = await openModal(user);
    await user.clear(within(dialog).getByLabelText("生成几个"));
    await user.type(within(dialog).getByLabelText("生成几个"), "2");
    await user.type(within(dialog).getByLabelText("奖励额度"), "10");
    await user.click(within(dialog).getByRole("button", { name: "新建" }));
    expect(mocks.api.createInvites).toHaveBeenCalledWith({
      code: "",
      count: 2,
      note: "",
      reward_usd: 10,
      max_uses: 1,
      expires_at: null,
    });
    expect(await within(dialog).findByText("建好了 2 个邀请码")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "复制邀请链接" }));
    const base = `${window.location.origin}/manage/portal?invite=`;
    expect(mocks.copy).toHaveBeenCalledWith(`${base}AAAA-1111\n${base}BBBB-2222`);
  });

  test("自己起的码默认不限次；重名写在那一格下面，窗口不关", async () => {
    const user = userEvent.setup();
    mocks.api.createInvites.mockRejectedValue(refused(409, "invite_taken"));
    renderPage("?tab=invites");
    const dialog = await openModal(user);
    await user.click(within(dialog).getByRole("radio", { name: "自己起一个" }));
    await user.click(within(dialog).getByRole("button", { name: "新建" }));
    expect(mocks.api.createInvites).not.toHaveBeenCalled();
    expect(within(dialog).getByText("4 到 32 个字母或数字，可以加连字符")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("邀请码"), "friends");
    await user.click(within(dialog).getByRole("button", { name: "新建" }));
    expect(mocks.api.createInvites).toHaveBeenCalledWith(expect.objectContaining({ code: "friends", count: 1, max_uses: 0 }));
    expect(await within(dialog).findByText("已经有这个邀请码了，换一个")).toBeInTheDocument();
  });

  test("新账号没有总额度时，奖励填不了", async () => {
    const user = userEvent.setup();
    current = overview({ reward_applies: false });
    renderPage("?tab=invites");
    const dialog = await openModal(user);
    expect(within(dialog).getByLabelText("奖励额度")).toBeDisabled();
    expect(within(dialog).getByText(/奖励没处加/)).toBeInTheDocument();
  });

  test("改过期的码：没动到期时间就不带上，不会被拦", async () => {
    const user = userEvent.setup();
    const old = invite("OLDCODE", { status: "expired", expires_at: "2026-12-01T00:00:00Z", used_count: 2, max_uses: 5 });
    mocks.api.invites.mockResolvedValue({ items: [old], total: 1 });
    mocks.api.updateInvite.mockResolvedValue(old);
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("button", { name: "编辑" }, WAIT));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/备注/), "给老张");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.api.updateInvite).toHaveBeenCalledWith("id-OLDCODE", { note: "给老张", reward_usd: 10, max_uses: 5 }),
    );
  });

  test("用过的次数点过去，只看这个码的注册记录", async () => {
    const user = userEvent.setup();
    mocks.api.invites.mockResolvedValue({ items: [invite("FRIEND88", { used_count: 3 })], total: 1 });
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("link", { name: "FRIEND88 用了 3 次，看是谁用的" }, WAIT));
    await waitFor(() =>
      expect(mocks.api.records).toHaveBeenLastCalledWith(expect.objectContaining({ inviteCodeId: "id-FRIEND88" })),
    );
    await user.click(await screen.findByRole("button", { name: /只看一个邀请码/ }));
    await waitFor(() => expect(mocks.api.records).toHaveBeenLastCalledWith(expect.objectContaining({ inviteCodeId: "" })));
  });

  test("删除要确认，说清楚什么会失效", async () => {
    const user = userEvent.setup();
    mocks.api.invites.mockResolvedValue({ items: [invite("FRIEND88")], total: 1 });
    mocks.api.deleteInvite.mockResolvedValue(undefined);
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("button", { name: "删除" }, WAIT));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/马上失效/)).toBeInTheDocument();
    expect(mocks.api.deleteInvite).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "删除" }));
    await waitFor(() => expect(mocks.api.deleteInvite).toHaveBeenCalledWith("id-FRIEND88"));
  });
});

describe("发信", () => {
  const field = (name: string) => screen.findByLabelText(name, {}, WAIT);

  test("选常用服务填好服务器，原来的密码不带过去", async () => {
    const user = userEvent.setup();
    mocks.api.updateMail.mockImplementation(async () => current);
    renderPage("?tab=mail");
    await user.click(await screen.findByRole("combobox", { name: "邮件服务" }, WAIT));
    await user.click(await screen.findByRole("option", { name: "Resend" }));
    expect(await field("服务器地址")).toHaveValue("smtp.resend.com");
    expect(screen.getByLabelText("用户名")).toHaveValue("resend");
    expect(screen.getByLabelText("密码")).toHaveValue("");
    await user.type(screen.getByLabelText("密码"), "re_test_value");
    await user.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.api.updateMail).toHaveBeenCalledWith(
        expect.objectContaining({ smtp_host: "smtp.resend.com", smtp_port: 465, smtp_username: "resend", smtp_password: "re_test_value" }),
      ),
    );
  });

  test("换加密方式时，默认端口跟着换，自己填的不动", async () => {
    const user = userEvent.setup();
    renderPage("?tab=mail");
    const port = await field("端口");
    await user.click(screen.getByRole("radio", { name: "STARTTLS" }));
    expect(port).toHaveValue("587");
    await user.clear(port);
    await user.type(port, "2525");
    await user.click(screen.getByRole("radio", { name: "TLS" }));
    expect(port).toHaveValue("2525");
  });

  test("改了没保存就测：先存再发；发不出去写明原因和对方的原话", async () => {
    const user = userEvent.setup();
    mocks.api.updateMail.mockImplementation(async (mail) => {
      current = { ...current, mail: { ...current.mail, ...mail, ready: false } };
      return current;
    });
    mocks.api.testMail.mockImplementation(async () => {
      current = { ...current, mail: { ...current.mail, last_error: "auth_failed: 535 bad credentials" } };
      throw refused(424, "mail_send_failed", { reason: "auth_failed", detail: "535 bad credentials" });
    });
    renderPage("?tab=mail");
    const name = await field("发件人名称");
    await user.clear(name);
    await user.type(name, "新名字");
    await user.type(screen.getByLabelText("发一封测试邮件"), "me@example.com");
    await user.click(screen.getByRole("button", { name: "保存并发测试邮件" }));
    expect(await screen.findByText(/用户名或密码不对/)).toBeInTheDocument();
    expect(screen.getByText("535 bad credentials")).toBeInTheDocument();
    expect(screen.getByText("发不出去")).toBeInTheDocument();
    expect(mocks.api.updateMail.mock.invocationCallOrder[0]).toBeLessThan(mocks.api.testMail.mock.invocationCallOrder[0]);
    expect(mocks.api.testMail).toHaveBeenCalledWith("me@example.com", "zh-CN");
  });

  test("后端说哪一格不对，就写在哪一格下面，不发测试邮件", async () => {
    const user = userEvent.setup();
    mocks.api.updateMail.mockRejectedValue(refused(400, "invalid_field", { field: "smtp_host", reason: "invalid" }));
    renderPage("?tab=mail");
    const host = await field("服务器地址");
    await user.type(host, "/x");
    await user.type(screen.getByLabelText("发一封测试邮件"), "me@example.com");
    await user.click(screen.getByRole("button", { name: "保存并发测试邮件" }));
    expect(await screen.findByText("只填服务器地址，不带 http 和端口")).toBeInTheDocument();
    expect(host).toHaveAttribute("aria-invalid", "true");
    expect(host).toHaveValue("smtp.example.com/x");
    expect(mocks.api.testMail).not.toHaveBeenCalled();
  });
});
