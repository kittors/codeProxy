import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ApiClientError,
  REGISTRATION_CLOSED,
  portalRegistrationApi,
  type RegistrationOffer,
} from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { PortalEntry } from "../PortalEntry";

const t = i18n.t.bind(i18n);
const OPEN: RegistrationOffer = {
  open: true,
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

function open(offer: RegistrationOffer | Error, address = "/portal") {
  const api = {
    offer: vi.spyOn(portalRegistrationApi, "offer"),
    sendCode: vi.spyOn(portalRegistrationApi, "sendCode").mockResolvedValue({ resendAfter: 60, expiresIn: 600 }),
    verifyCode: vi.spyOn(portalRegistrationApi, "verifyCode").mockResolvedValue({ ticket: "tk", expiresIn: 1800 }),
    previewInvite: vi.spyOn(portalRegistrationApi, "previewInvite").mockResolvedValue(10),
    register: vi
      .spyOn(portalRegistrationApi, "register")
      .mockResolvedValue({ session, initialCreditUsd: 5, rewardUsd: 10 }),
  };
  if (offer instanceof Error) api.offer.mockRejectedValue(offer);
  else api.offer.mockResolvedValue(offer);
  const onRegistered = vi.fn();
  const onSubmit = vi.fn();
  render(
    <MemoryRouter initialEntries={[address]}>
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
  return { api, onRegistered, onSubmit, user: userEvent.setup() };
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
    ["closed", REGISTRATION_CLOSED],
    ["unknown to an older server", new Error("404")],
  ])("offers only sign-in when sign-up is %s", async (_, offer) => {
    const { api } = open(offer);
    await waitFor(() => expect(api.offer).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByTestId("portal-entry-switch")).not.toBeInTheDocument();
    expect(await action("Sign in")).toBeEnabled();
  });

  test("tells an invited visitor when sign-up is closed", async () => {
    open(REGISTRATION_CLOSED, "/portal?invite=FRIEND88");
    expect((await screen.findAllByText("Sign-up is closed right now"))[0]).toBeInTheDocument();
    expect(await action("Sign in")).toBeEnabled();
  });

  test("goes from email to a credited account", async () => {
    const { api, onRegistered, user } = open(OPEN);
    await user.click(await action("Create an account, get $5"));
    const field = await reachDetails(user);
    expect(api.sendCode).toHaveBeenCalledWith("", "ann@example.com", "en");
    expect(api.verifyCode).toHaveBeenCalledWith("", "ann@example.com", "123456");
    await waitFor(() => expect(field).toHaveFocus());

    await user.type(field, STRONG);
    await user.type(await invite(), "friend-88");
    expect(await screen.findByText("+$10")).toBeInTheDocument();
    await user.click(await action("Create account"));
    expect(api.register).toHaveBeenCalledWith({
      tenant: "",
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
    const { api, user } = open(OPEN, "/portal?invite=FRIEND88&tenant=acme");
    await reachDetails(user);
    expect(await invite()).toHaveValue("FRIEND88");
    expect(api.offer).toHaveBeenCalledWith("acme");
    expect(api.previewInvite).toHaveBeenCalledWith("acme", "FRIEND88", expect.anything());
  });

  test("keeps the cursor in the password when the link's code is no good", async () => {
    const { api, user } = open(OPEN, "/portal?invite=GONE2026");
    api.previewInvite.mockRejectedValue(refusal("invite_used_up"));
    const field = await reachDetails(user);
    await user.type(field, STRONG);
    expect(field).toHaveValue(STRONG);

    await user.click(await action("Create account"));
    expect(api.register).not.toHaveBeenCalled();
    await user.click(await action("Skip the code"));
    await user.click(await action("Create account"));
    expect(api.register).toHaveBeenCalledWith(expect.objectContaining({ inviteCode: "" }));
  });

  test("says how many tries are left and clears a wrong code", async () => {
    const { api, user } = open(OPEN, "/portal?signup=1");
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

  test("counts down before another code can be sent", async () => {
    const { user } = open(OPEN, "/portal?signup=1");
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    expect(await action(/^Send again in /)).toBeDisabled();
  });

  test("stops a weak password and a missing required invite before asking the server", async () => {
    const { api, user } = open({ ...OPEN, inviteRequired: true }, "/portal?signup=1");
    const field = await reachDetails(user);
    await user.type(field, "short");
    await user.click(await action("Create account"));
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect((await screen.findAllByText("An invite code is required"))[0]).toBeInTheDocument();
    expect(api.register).not.toHaveBeenCalled();
  });

  test("returns to the email when it turns out to be taken", async () => {
    const { api, user } = open(OPEN, "/portal?signup=1");
    api.register.mockRejectedValue(refusal("email_taken", {}, 409));
    await user.type(await reachDetails(user), STRONG);
    await user.click(await action("Create account"));
    expect((await screen.findAllByText(/already has an account/))[0]).toBeInTheDocument();
    expect(await action("Send code")).toBeInTheDocument();
  });

  test("skips the code when the address needs no proof", async () => {
    const { api, user } = open({ ...OPEN, emailVerification: false }, "/portal?signup=1");
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Next"));
    expect(await password()).toBeInTheDocument();
    expect(api.sendCode).not.toHaveBeenCalled();
  });

  test("refuses a domain that is not on the list without sending anything", async () => {
    const { api, user } = open({ ...OPEN, emailDomains: ["corp.com"] }, "/portal?signup=1");
    await user.type(await email(), "ann@example.com");
    await user.click(await action("Send code"));
    expect(await screen.findByText(/not accepted here/)).toBeInTheDocument();
    expect(api.sendCode).not.toHaveBeenCalled();
  });

  // 手机去邮箱看验证码，回来时这一页可能已经被系统收掉重开。
  test("picks up where it was after the tab is reloaded", async () => {
    window.sessionStorage.setItem(
      "code-proxy-portal-signup",
      JSON.stringify({
        tenant: "",
        step: "code",
        email: "ann@example.com",
        resendAt: Date.now() + 30_000,
        expiresAt: Date.now() + 300_000,
        ticket: "",
        invite: "FRIEND88",
      }),
    );
    const { api, user } = open(OPEN);
    await user.type(await code(), "123456");
    expect(api.verifyCode).toHaveBeenCalledWith("", "ann@example.com", "123456");
    expect(api.sendCode).not.toHaveBeenCalled();
  });
});
