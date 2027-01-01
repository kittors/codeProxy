import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { MailSettings } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { mocks, overview, resetBackend, SETTINGS, stored, withSettings } from "./backend";
import { refused, renderPage, toggle, WAIT } from "./page";

vi.mock("@app/providers/AuthProvider", async () => (await import("./backend")).authModule);
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  ...(await import("./backend")).apiModule,
}));
vi.mock("@code-proxy/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/ui")>()),
  ...(await import("./backend")).uiModule,
}));

beforeEach(async () => {
  await i18n.changeLanguage("zh-CN");
  resetBackend();
});

const PORTAL = `${window.location.origin}/manage/portal`;

describe("页头：管的是哪一家", () => {
  test("写着租户名、注册链接，开放了就说正在开放", async () => {
    const user = userEvent.setup();
    withSettings({ enabled: true }, { open: true });
    renderPage();
    expect((await screen.findAllByText("Acme Labs", {}, WAIT))[0]).toBeInTheDocument();
    // 旁边「访客看到的样子」里也写着；水箱上的字画两层，所以不止一份。
    expect(within(screen.getByTestId("signup-preview")).getAllByText("Acme Labs")[0]).toBeInTheDocument();
    expect(screen.getByText("正在开放注册")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /tenant=acme-labs$/ })).toHaveAttribute("href", `${PORTAL}?tenant=acme-labs`);
    await user.click(screen.getByRole("button", { name: "复制注册链接" }));
    expect(mocks.copy).toHaveBeenCalledWith(`${PORTAL}?tenant=acme-labs`);
  });

  test("打开了但条件不全：页头说差几项，设置里逐条列出，带着去补的入口", async () => {
    withSettings({ enabled: true }, { missing: ["mail", "limits"] });
    renderPage();
    expect(await screen.findByText("还不能注册，差 2 项", {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText("还没真正开放，差下面这些：")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去配发信" })).toHaveAttribute("href", expect.stringContaining("tab=mail"));
    expect(screen.getByText(/新账号没有任何限额/)).toBeInTheDocument();
  });

  test("没打开时不催着补条件，只说没开放", async () => {
    withSettings({}, { missing: ["limits"] });
    renderPage();
    expect(await screen.findByText("没开放注册", {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText("还没真正开放，差下面这些：")).toBeNull();
  });

  test("系统租户按界面语言叫，访客那边不报名字", async () => {
    stored.overview = overview({ tenant_slug: "system", tenant_name: "System Administration" });
    renderPage();
    expect(await screen.findByText("系统管理", {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/就能在「系统管理」开账号/)).toBeInTheDocument();
    expect(screen.queryByText("System Administration")).toBeNull();
    expect(within(screen.getByTestId("signup-preview")).queryByText("系统管理")).toBeNull();
  });

  test("换一家租户，名字和链接跟着变；每个页签上都在", async () => {
    stored.overview = overview({ tenant_slug: "globex", tenant_name: "Globex" });
    renderPage("?tab=records");
    expect(await screen.findByText("Globex", {}, WAIT)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /tenant=globex$/ })).toBeInTheDocument();
  });
});

describe("注册设置", () => {
  test("旧后端没声明就说清楚，一个请求都不发", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: {} });
    renderPage();
    expect(await screen.findByText("当前后端还不支持自助注册", {}, WAIT)).toBeInTheDocument();
    expect(mocks.api.get).not.toHaveBeenCalled();
    expect(mocks.rules.get).not.toHaveBeenCalled();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  test("拨一下就存，写明在哪一家开账号、普通门户地址不能注册", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await toggle("开放注册"));
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ enabled: true });
    expect(await screen.findByText("已保存，立即生效")).toBeInTheDocument();
    expect(screen.getByText(/就能在「Acme Labs」开账号。普通门户地址只能登录，不能注册。/)).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "门户登录页直接能注册" })).toBeNull();
  });

  test.each([
    [{ invite_codes: false }, /不用填，注册页上没有这一格/],
    [{ invite_codes: true }, /选填，没有也能注册/],
    [{ invite_codes: true, invite_required: true }, /必填，没有就注册不了/],
  ])("邀请码在这里只说明现在怎样，去「邀请规则」改：%o", async (change, text) => {
    const user = userEvent.setup();
    withSettings(change);
    renderPage();
    expect(await screen.findByText(text, {}, WAIT)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "去改" }));
    expect(await toggle("邀请码")).toBeInTheDocument();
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

  test("开着邀请码、新账号又没有总额度上限：说清楚额度没处加", async () => {
    withSettings({ invite_codes: true }, { reward_applies: false });
    renderPage();
    expect(await screen.findByText(/邀请送给新用户的额度没处加/, {}, WAIT)).toBeInTheDocument();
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
    // 改回原来的数不用再存，报错也跟着收起来。
    await user.clear(daily);
    await user.type(daily, `${SETTINGS.daily_limit}{Enter}`);
    expect(screen.queryByText("填 0 到 100000 的整数")).toBeNull();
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

describe("发信", () => {
  const field = (name: string) => screen.findByLabelText(name, {}, WAIT);

  test("选常用服务填好服务器，原来的密码不带过去", async () => {
    const user = userEvent.setup();
    mocks.api.updateMail.mockImplementation(async () => stored.overview);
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
    mocks.api.updateMail.mockImplementation(async (mail: Partial<MailSettings>) => {
      stored.overview = { ...stored.overview, mail: { ...stored.overview.mail, ...mail, ready: false } };
      return stored.overview;
    });
    mocks.api.testMail.mockImplementation(async () => {
      stored.overview = { ...stored.overview, mail: { ...stored.overview.mail, last_error: "auth_failed: 535 bad credentials" } };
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
