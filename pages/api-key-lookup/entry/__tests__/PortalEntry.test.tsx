import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ApiClientError,
  REGISTRATION_CLOSED,
  portalRegistrationApi,
  type InviteRule,
  type RegistrationOffer,
} from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { PortalEntry } from "../PortalEntry";

const t = i18n.t.bind(i18n);
const OPEN: RegistrationOffer = {
  open: true,
  tenantName: "Acme Labs",
  emailVerification: true,
  inviteCodes: true,
  inviteRequired: false,
  emailDomains: [],
  initialCreditUsd: 5,
};
const session = { access_token: "cpt_x", user: { id: "u1", username: "ann@example.com" } } as never;
const STRONG = "Correct-Horse-9";

const refusal = (code: string, details: Record<string, unknown> = {}, status = 400) =>
  new ApiClientError({ status, message: code, payload: { error: { code, message: code, details } } } as never);

const reward = (when: string, usd: number, when_params: Record<string, number> = {}): InviteRule => ({
  to: "invitee",
  when,
  when_params,
  give: "credit",
  give_params: { usd },
});

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

/** 租户只由地址决定，所以不写地址就是某个租户的链接；普通门户要写明 /portal。 */
const LINK = "/portal?tenant=acme";
const INVITED = `${LINK}&invite=FRIEND88`;

function open(offer: RegistrationOffer | Error, address = LINK) {
  const api = {
    offer: vi.spyOn(portalRegistrationApi, "offer"),
    sendCode: vi.spyOn(portalRegistrationApi, "sendCode").mockResolvedValue({ resendAfter: 60, expiresIn: 600 }),
    verifyCode: vi.spyOn(portalRegistrationApi, "verifyCode").mockResolvedValue({ ticket: "tk", expiresIn: 1800 }),
    previewInvite: vi.spyOn(portalRegistrationApi, "previewInvite").mockResolvedValue({ rewardUsd: 10, rules: [reward("signup", 10)] }),
    register: vi
      .spyOn(portalRegistrationApi, "register")
      .mockResolvedValue({ session, initialCreditUsd: 5, rewardUsd: 10 }),
  };
  if (offer instanceof Error) api.offer.mockRejectedValue(offer);
  else api.offer.mockResolvedValue(offer);
  const onRegistered = vi.fn();
  const onSubmit = vi.fn();
  const view = render(
    <MemoryRouter initialEntries={[address]}>
      <Address />
      <PortalEntry
        t={t}
        username=""
        password=""
        showPassword={false}
        error={null}
        busy={false}
        onUsernameChange={() => {}}
        onPasswordChange={() => {}}
        onTogglePassword={() => {}}
        onSubmit={onSubmit}
        onRegistered={onRegistered}
      />
    </MemoryRouter>,
  );
  return { api, onRegistered, onSubmit, unmount: view.unmount, user: userEvent.setup() };
}

const action = (name: string | RegExp) => screen.findByRole("button", { name });
const email = () => screen.findByRole("textbox", { name: "Email" });
const code = () => screen.findByRole("textbox", { name: "6-digit email code" });
// 登录用的密码框收起要四百毫秒，这段时间两个都在，认准新密码那个。
const password = () => screen.findByLabelText("Password", { selector: "[autocomplete=new-password]" });
const invite = () => screen.findByRole("textbox", { name: "Invite code" });

/** 走到设密码这一步。 */
async function reachDetails(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await email(), "ann@example.com");
  await user.click(await action("Send code"));
  await user.type(await code(), "123456");
  return password();
}

describe("portal sign-up", () => {
  beforeEach(async () => {
    window.sessionStorage.clear();
    await i18n.changeLanguage("en");
  });
  afterEach(() => vi.restoreAllMocks());

  test.each([
    ["closed, or the tenant is made up", REGISTRATION_CLOSED],
    ["unknown to an older server", new Error("404")],
  ])("offers only sign-in when sign-up is %s", async (_, offer) => {
    const { api } = open(offer);
    await waitFor(() => expect(api.offer).toHaveBeenCalledWith("acme"));
    await act(async () => {});
    expect(screen.queryByTestId("portal-entry-switch")).not.toBeInTheDocument();
    expect(screen.queryByText(/sign-up/i)).not.toBeInTheDocument();
    expect(await action("Sign in")).toBeEnabled();
  });

  // 邀请码只在一个租户里唯一，光有它也猜不出是谁家的。
  test.each(["/portal", "/portal?invite=FRIEND88", "/portal?signup=1"])(
    "never asks about sign-up without a tenant: %s",
    async (address) => {
      const { api } = open(OPEN, address);
      await act(async () => {});
      expect(api.offer).not.toHaveBeenCalled();
      expect(api.previewInvite).not.toHaveBeenCalled();
      expect(screen.queryByTestId("portal-entry-switch")).not.toBeInTheDocument();
      expect(screen.queryByText(/sign-up/i)).not.toBeInTheDocument();
      expect(await action("Sign in")).toBeEnabled();
    },
  );

  test("tells an invited visitor that the link does not work, and not whose it is", async () => {
    open(REGISTRATION_CLOSED, INVITED);
    expect((await screen.findAllByText("This sign-up link is not working right now"))[0]).toBeInTheDocument();
    expect(await action("Sign in")).toBeEnabled();
  });

  test("says whose portal it is and starts with sign-in", async () => {
    const { user } = open(OPEN);
    expect((await screen.findAllByText("Acme Labs"))[0]).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Enter password")).toBeInTheDocument();
    await user.click(await action("No account yet? Sign up, get $5"));
    await email();
    expect(screen.getAllByText("Acme Labs")[0]).toBeInTheDocument();
    await user.click(await action("Have an account? Sign in"));
    expect(await screen.findByPlaceholderText("Enter password")).toBeInTheDocument();
  });

  test("says nothing about the administrator where people sign up themselves and the portal has no name", async () => {
    open({ ...OPEN, tenantName: "" });
    expect(await screen.findByTestId("portal-entry-switch")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(t("portal_desk.entry.login_prompt_hint"))).toBeNull());
  });

  test("goes from email to a credited account", async () => {
    const { api, onRegistered, user } = open(OPEN);
    await user.click(await action("No account yet? Sign up, get $5"));
    const field = await reachDetails(user);
    expect(api.sendCode).toHaveBeenCalledWith("acme", "ann@example.com", "en");
    expect(api.verifyCode).toHaveBeenCalledWith("acme", "ann@example.com", "123456");
    await waitFor(() => expect(field).toHaveFocus());

    await user.type(field, STRONG);
    await user.type(await invite(), "friend-88");
    expect(await screen.findByText("+$10")).toBeInTheDocument();
    await user.click(await action("Create account"));
    expect(api.register).toHaveBeenCalledWith({
      tenant: "acme",
      email: "ann@example.com",
      ticket: "tk",
      password: STRONG,
      inviteCode: "friend-88",
    });

    expect((await screen.findAllByText("$5 for signing up"))[0]).toBeInTheDocument();
    expect(screen.getAllByText("$10 from your invite")[0]).toBeInTheDocument();
    expect(onRegistered).not.toHaveBeenCalled();
    await user.click(await action("Get started"));
    expect(onRegistered).toHaveBeenCalledWith(session);
  });

  test("carries the tenant and the code of an invite link", async () => {
    const { api, user } = open(OPEN, INVITED);
    await reachDetails(user);
    expect(await invite()).toHaveValue("FRIEND88");
    expect(api.offer).toHaveBeenCalledWith("acme");
    expect(api.previewInvite).toHaveBeenCalledWith("acme", "FRIEND88", expect.anything());
  });

  test("keeps the cursor in the password when the link's code is no good", async () => {
    const { api, user } = open(OPEN, `${LINK}&invite=GONE2026`);
    api.previewInvite.mockRejectedValue(refusal("invite_used_up"));
    const field = await reachDetails(user);
    await user.type(field, STRONG);
    expect(field).toHaveValue(STRONG);

    await user.click(await action("Create account"));
    expect(api.register).not.toHaveBeenCalled();
    expect((await screen.findAllByText("This invite code is used up"))[0]).toBeInTheDocument();
    await user.click(await action("Clear the invite code"));
    await user.click(await action("Create account"));
    expect(api.register).toHaveBeenCalledWith(expect.objectContaining({ inviteCode: "" }));
  });

  test("says how many tries are left and clears a wrong code", async () => {
    const { api, user } = open(OPEN, INVITED);
    api.verifyCode.mockRejectedValueOnce(refusal("email_code_wrong", { remaining: 4 }));
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    const field = await code();
    await user.type(field, "000000");
    expect((await screen.findAllByText("Wrong code. 4 tries left"))[0]).toBeInTheDocument();
    await waitFor(() => expect(field).toHaveValue(""));
    await user.type(field, "123456");
    expect(await password()).toBeInTheDocument();
  });

  test("counts down in a line of text, then offers to send again", async () => {
    const { api, user } = open(OPEN, INVITED);
    api.sendCode.mockResolvedValueOnce({ resendAfter: 60, expiresIn: 600 });
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    expect(await screen.findByText(/^Nothing yet\? Send again in \d+ s$/)).toBeInTheDocument();
    // 填满就自动往下走，这一步没有主按钮。
    await waitFor(() => expect(screen.queryByTestId("portal-entry-submit")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "send again" })).not.toBeInTheDocument();
  });

  test("sends another code from that line", async () => {
    const { api, user } = open(OPEN, INVITED);
    api.sendCode.mockResolvedValueOnce({ resendAfter: 0, expiresIn: 600 });
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    await user.click(await action("send again"));
    expect(api.sendCode).toHaveBeenCalledTimes(2);
    expect(await code()).toHaveFocus();
    expect(await screen.findByText(/^Nothing yet\? Send again in \d+ s$/)).toBeInTheDocument();
  });

  test("keeps the digits when the server cannot be reached and tries them again", async () => {
    const { api, user } = open(OPEN, INVITED);
    api.verifyCode.mockRejectedValueOnce(new Error("offline"));
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    await user.type(await code(), "123456");
    await user.click(await action("Try again"));
    expect(api.verifyCode).toHaveBeenCalledTimes(2);
    expect(await password()).toBeInTheDocument();
  });

  test("asks in one line for what the password still needs", async () => {
    const { user } = open(OPEN, INVITED);
    const field = await reachDetails(user);
    expect(screen.getAllByText("12+ characters: upper, lower and a symbol")[0]).toBeInTheDocument();
    await user.type(field, "correct");
    // 读屏读的是同一句，满足一条就少一条。
    expect(field).toHaveAccessibleDescription("Needs 12+ characters, uppercase, a symbol");
    await user.type(field, "-Horse");
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(field).toHaveAccessibleDescription("This password works");
    await waitFor(() => expect(screen.queryByText(/^Needs /)).not.toBeInTheDocument());
  });

  test("stops a weak password and a missing required invite before asking the server", async () => {
    const { api, user } = open({ ...OPEN, inviteRequired: true }, INVITED);
    const field = await reachDetails(user);
    await user.clear(await invite());
    await user.type(field, "short");
    await user.click(await action("Create account"));
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("Needs 12+ characters, uppercase, a symbol");
    expect((await screen.findAllByText("An invite code is required"))[0]).toBeInTheDocument();
    expect(api.register).not.toHaveBeenCalled();
  });

  test("returns to the email when it turns out to be taken", async () => {
    const { api, user } = open(OPEN, INVITED);
    api.register.mockRejectedValue(refusal("email_taken", {}, 409));
    await user.type(await reachDetails(user), STRONG);
    await user.click(await action("Create account"));
    expect((await screen.findAllByText(/already has an account/))[0]).toBeInTheDocument();
    expect(await action("Send code")).toBeInTheDocument();
  });

  test("skips the code when the address needs no proof", async () => {
    const { api, user } = open({ ...OPEN, emailVerification: false }, INVITED);
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Next"));
    expect(await password()).toBeInTheDocument();
    expect(api.sendCode).not.toHaveBeenCalled();
  });

  test("refuses a domain that is not on the list without sending anything", async () => {
    const { api, user } = open({ ...OPEN, emailDomains: ["corp.com"] }, INVITED);
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    expect(await screen.findByText(/not accepted here/)).toBeInTheDocument();
    expect(api.sendCode).not.toHaveBeenCalled();
  });

  test("does not pass off a later reward as none", async () => {
    const { api, user } = open(OPEN, INVITED);
    api.previewInvite.mockResolvedValue({ rewardUsd: 0, rules: [reward("spend", 5, { usd: 1 })] });
    await reachDetails(user);
    expect((await screen.findAllByText("Once you have used $1, you get $5 in credit."))[0]).toBeInTheDocument();
    expect(screen.queryByText(/^\+\$/)).not.toBeInTheDocument();
  });

  test("drops the used code from the address and keeps the tenant", async () => {
    const { user } = open(OPEN, INVITED);
    await user.type(await reachDetails(user), STRONG);
    await user.click(await action("Create account"));
    await action("Get started");
    expect(screen.getByTestId("address")).toHaveTextContent(/^\/portal\?tenant=acme$/);
  });

  // 手机去邮箱看验证码，回来时这一页可能已经被系统收掉重开。
  test("picks up where it was after the tab is reloaded, in that tenant only", async () => {
    const first = open(OPEN, INVITED);
    await first.user.type(await email(), "ann@example.com");
    await first.user.click(await action("Send code"));
    await code();
    first.unmount();

    for (const address of ["/portal", "/portal?tenant=other"]) {
      const elsewhere = open(OPEN, address);
      await act(async () => {});
      expect(screen.queryByRole("textbox", { name: "Email" })).not.toBeInTheDocument();
      elsewhere.unmount();
    }

    const { api, user } = open(OPEN);
    api.sendCode.mockClear();
    await user.type(await code(), "123456");
    expect(api.verifyCode).toHaveBeenCalledWith("acme", "ann@example.com", "123456");
    expect(api.sendCode).not.toHaveBeenCalled();
  });
});
