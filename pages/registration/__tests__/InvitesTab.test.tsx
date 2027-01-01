import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import {
  credit,
  invite,
  mocks,
  record,
  resetBackend,
  reward,
  termsOf,
  withSettings,
} from "./backend";
import { refused, renderPage, WAIT } from "./page";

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
  withSettings({ invite_codes: true });
});

const LINK = `${window.location.origin}/manage/portal?tenant=acme-labs&invite=`;
const lina = { id: "u1", username: "lina@example.com", status: "active" };
/** 按 kind 分开给，和后端一样。 */
const serve = (issued: ReturnType<typeof invite>[], personal: ReturnType<typeof invite>[] = []) =>
  mocks.api.invites.mockImplementation(async ({ kind }: { kind: string }) => {
    const items = kind === "personal" ? personal : issued;
    return { items, total: items.length };
  });

describe("邀请码列表", () => {
  test("功能没开时提醒，点一下就打开", async () => {
    const user = userEvent.setup();
    withSettings({});
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("button", { name: "打开" }, WAIT));
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_codes: true });
    await waitFor(() => expect(screen.queryByText(/邀请码还没打开/)).toBeNull());
  });

  test("默认只看后台发的；奖励写总数，不是一次给全的写明先到多少", async () => {
    serve([
      invite("WELCOME"),
      invite("STEPS", {
        terms: termsOf(credit("invitee", "signup", 2), credit("invitee", "spend", 3, { usd: 10 })),
      }),
      invite("PASS", { terms: termsOf() }),
    ]);
    renderPage("?tab=invites");
    expect(
      within((await screen.findByText("WELCOME", {}, WAIT)).closest("tr")!).getByText("$10.00"),
    ).toBeInTheDocument();
    expect(mocks.api.invites).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "issued" }));
    const steps = within(screen.getByText("STEPS").closest("tr")!);
    expect(steps.getByText("$5.00")).toBeInTheDocument();
    expect(steps.getByText("注册先到 $2")).toBeInTheDocument();
    expect(within(screen.getByText("PASS").closest("tr")!).getByText("不送")).toBeInTheDocument();
  });

  test("用户的码：写着是谁的，能停用、改备注、复制链接，不能删，也没有新建", async () => {
    const user = userEvent.setup();
    const mine = invite("PX4K-7M2D", { owner: lina });
    serve(
      [invite("WELCOME")],
      [
        mine,
        invite("GONE", {
          owner: { ...lina, username: "old@example.com", status: "deleted" },
          status: "disabled",
        }),
      ],
    );
    mocks.api.batchInvites.mockResolvedValue({ changed: 1 });
    mocks.api.updateInvite.mockResolvedValue(mine);
    renderPage("?tab=invites");
    await screen.findByText("WELCOME", {}, WAIT);
    await user.click(screen.getByRole("radio", { name: "用户的" }));
    const row = within((await screen.findByText("PX4K-7M2D")).closest("tr")!);
    expect(row.getByText("lina@example.com")).toBeInTheDocument();
    expect(screen.getByText("账号已删除")).toBeInTheDocument();
    expect(screen.queryByText("WELCOME")).toBeNull();
    expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
    expect(screen.queryByRole("button", { name: "新建邀请码" })).toBeNull();
    await user.click(row.getByRole("button", { name: "复制邀请链接" }));
    expect(mocks.copy).toHaveBeenCalledWith(`${LINK}PX4K-7M2D`);
    await user.click(row.getByRole("button", { name: "停用" }));
    expect(mocks.api.batchInvites).toHaveBeenCalledWith("disable", ["id-PX4K-7M2D"]);
    await user.click(row.getByRole("button", { name: "改备注" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.queryByLabelText("送什么")).toBeNull();
    await user.type(dialog.getByLabelText(/备注/), "先观察");
    await user.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.api.updateInvite).toHaveBeenCalledWith("id-PX4K-7M2D", { note: "先观察" }),
    );
  });

  test("「用户可以邀请别人」关着：用户的码那边提醒，点一下就打开", async () => {
    const user = userEvent.setup();
    withSettings({ invite_codes: true, user_invites: false });
    renderPage("?tab=invites&kind=personal");
    await screen.findByText(/这些码现在都用不了/, {}, WAIT);
    await user.click(screen.getByRole("button", { name: "打开" }));
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ user_invites: true });
  });

  test("用过的次数点过去，只看这个码的注册记录", async () => {
    const user = userEvent.setup();
    serve([invite("FRIEND88", { used_count: 3 })]);
    renderPage("?tab=invites");
    await user.click(
      await screen.findByRole("link", { name: "FRIEND88 用了 3 次，看是谁用的" }, WAIT),
    );
    await waitFor(() =>
      expect(mocks.api.records).toHaveBeenLastCalledWith(
        expect.objectContaining({ inviteCodeId: "id-FRIEND88" }),
      ),
    );
    await user.click(await screen.findByRole("button", { name: /只看一个邀请码/ }));
    await waitFor(() =>
      expect(mocks.api.records).toHaveBeenLastCalledWith(
        expect.objectContaining({ inviteCodeId: "" }),
      ),
    );
  });

  test("删除要确认，说清楚什么会失效", async () => {
    const user = userEvent.setup();
    serve([invite("FRIEND88")]);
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

describe("新建和修改", () => {
  const openModal = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click((await screen.findAllByRole("button", { name: "新建邀请码" }, WAIT))[0]);
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByLabelText("送什么");
    return dialog;
  };
  const choose = async (
    user: ReturnType<typeof userEvent.setup>,
    dialog: HTMLElement,
    name: string,
  ) => {
    await user.click(within(dialog).getByLabelText("送什么"));
    await user.click(await screen.findByRole("option", { name }));
  };

  test("照现在那一套带出给新用户的金额，当场改只影响这批码；建完直接给码和链接", async () => {
    const user = userEvent.setup();
    const terms = termsOf(credit("invitee", "signup", 8));
    mocks.api.createInvites.mockResolvedValue([
      invite("AAAA-1111", { terms }),
      invite("BBBB-2222", { terms }),
    ]);
    renderPage("?tab=invites");
    const dialog = await openModal(user);
    expect(within(dialog).getByLabelText("送什么")).toHaveTextContent("用起来再奖励");
    const amount = within(dialog).getByLabelText("送多少额度");
    expect(amount).toHaveValue("5");
    await user.clear(amount);
    await user.type(amount, "8");
    expect(within(dialog).getByTestId("invite-gives")).toHaveTextContent(
      "新用户会看到：注册成功，你得 $8 额度。改这里不影响邀请规则。",
    );
    await user.clear(within(dialog).getByLabelText("生成几个"));
    await user.type(within(dialog).getByLabelText("生成几个"), "2");
    await user.click(within(dialog).getByRole("button", { name: "新建" }));
    expect(mocks.api.createInvites).toHaveBeenCalledWith({
      code: "",
      count: 2,
      note: "",
      terms,
      max_uses: 1,
      expires_at: null,
    });
    expect(mocks.rules.update).not.toHaveBeenCalled();
    expect(await within(dialog).findByText("建好了 2 个邀请码")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "复制邀请链接" }));
    expect(mocks.copy).toHaveBeenCalledWith(`${LINK}AAAA-1111\n${LINK}BBBB-2222`);
  });

  test("选了不送新用户的那一套，就是纯凭证：没有金额可填，小券上写明", async () => {
    const user = userEvent.setup();
    mocks.api.createInvites.mockResolvedValue([
      invite("PASS-0001", { terms: termsOf(), max_uses: 1 }),
    ]);
    renderPage("?tab=invites");
    const dialog = await openModal(user);
    await choose(user, dialog, "只作邀请凭证");
    expect(within(dialog).queryByLabelText("送多少额度")).toBeNull();
    expect(within(dialog).getByTestId("invite-gives")).toHaveTextContent(
      "邀请码有效，没有额外奖励。",
    );
    await user.click(within(dialog).getByRole("button", { name: "新建" }));
    expect(mocks.api.createInvites).toHaveBeenCalledWith(
      expect.objectContaining({ terms: termsOf() }),
    );
    expect(await within(dialog).findByText("只当凭证")).toBeInTheDocument();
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
    expect(mocks.api.createInvites).toHaveBeenCalledWith(
      expect.objectContaining({ code: "friends", count: 1, max_uses: 0 }),
    );
    expect(await within(dialog).findByText("已经有这个邀请码了，换一个")).toBeInTheDocument();
  });

  test("新账号没有总额度上限：先选不送额度的，说明原因", async () => {
    const user = userEvent.setup();
    withSettings({ invite_codes: true }, { reward_applies: false });
    renderPage("?tab=invites");
    const dialog = await openModal(user);
    expect(within(dialog).getByLabelText("送什么")).toHaveTextContent("只作邀请凭证");
    expect(within(dialog).getByText(/送额度没处加/)).toBeInTheDocument();
  });

  test("规则没读到时不能存，免得存成什么都不送；可以重试", async () => {
    const user = userEvent.setup();
    mocks.rules.get.mockRejectedValueOnce(new Error("断网了"));
    renderPage("?tab=invites");
    await user.click((await screen.findAllByRole("button", { name: "新建邀请码" }, WAIT))[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("断网了")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "新建" })).toBeDisabled();
    await user.click(within(dialog).getByRole("button", { name: "重试" }));
    expect(await within(dialog).findByLabelText("送多少额度")).toHaveValue("5");
  });

  test("改过期的码：没动到期时间和奖励就不带上，不会被拦", async () => {
    const user = userEvent.setup();
    const old = invite("OLDCODE", {
      status: "expired",
      expires_at: "2026-12-01T00:00:00Z",
      used_count: 2,
      max_uses: 5,
    });
    serve([old]);
    mocks.api.updateInvite.mockResolvedValue(old);
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("button", { name: "编辑" }, WAIT));
    const dialog = await screen.findByRole("dialog");
    await user.type(await within(dialog).findByLabelText(/备注/), "给老张");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.api.updateInvite).toHaveBeenCalledWith("id-OLDCODE", {
        note: "给老张",
        max_uses: 5,
      }),
    );
  });

  test("改码：先保持它现在的，换一套或改金额才带上新的", async () => {
    const user = userEvent.setup();
    const old = invite("WELCOME");
    serve([old]);
    mocks.api.updateInvite.mockResolvedValue(old);
    renderPage("?tab=invites");
    await user.click(await screen.findByRole("button", { name: "编辑" }, WAIT));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByLabelText("送什么")).toHaveTextContent("保持现在的");
    expect(within(dialog).getByLabelText("送多少额度")).toHaveValue("10");
    await choose(user, dialog, "只送新用户");
    expect(within(dialog).getByLabelText("送多少额度")).toHaveValue("5");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.api.updateInvite).toHaveBeenCalledWith("id-WELCOME", {
        note: "",
        max_uses: 0,
        terms: termsOf(credit("invitee", "signup", 5)),
      }),
    );
  });
});

describe("注册记录", () => {
  const signup = credit("invitee", "signup", 1);
  const spend = credit("inviter", "spend", 2, { usd: 1 });
  const show = async (...items: ReturnType<typeof record>[]) => {
    mocks.api.records.mockResolvedValue({ items, total: items.length });
    renderPage("?tab=records");
    return within((await screen.findByText(items[0].email, {}, WAIT)).closest("tr")!);
  };

  test("写着谁邀请的、到账多少、还有多少待发放；点开看每一份", async () => {
    const user = userEvent.setup();
    const row = await show(
      record("new@example.com", {
        invite_code: "PX4K-7M2D",
        inviter: lina,
        rewards: [
          reward("a", signup, { settled_at: "2027-01-01T08:00:00Z" }),
          reward("b", spend, { status: "pending", progress: { have: 0.6, need: 1 } }),
        ],
      }),
    );
    expect(row.getByText("lina@example.com 邀请")).toBeInTheDocument();
    expect(row.getByText("$1.00")).toBeInTheDocument();
    expect(row.getByText("$2 待发放")).toBeInTheDocument();
    await user.click(row.getByRole("button", { expanded: false }));
    const detail = within(await screen.findByRole("list", { name: "邀请奖励" }));
    expect(detail.getByText("新用户注册成功，新用户得 $1 额度。")).toBeInTheDocument();
    expect(detail.getByText("已到账")).toBeInTheDocument();
    expect(detail.getByText("新用户用满 $1 后，邀请人得 $2 额度。")).toBeInTheDocument();
    expect(detail.getByText("待发放")).toBeInTheDocument();
    expect(detail.getByText("还差 $0.40")).toBeInTheDocument();
  });

  test.each([
    ["skipped", "unlimited", "账号本来就不限额，不用加"],
    ["skipped", "cap_people", "邀请人的奖励人数到上限了"],
    ["skipped", "cap_usd", "邀请人累计拿到的到上限了"],
    ["pending", "recipient_disabled", "收奖励的账号停用了，恢复后再发"],
    ["pending", "invitee_disabled", "新用户的账号停用了，恢复后再发"],
    ["cancelled", "recipient_deleted", "收奖励的账号已删除"],
    ["cancelled", "invitee_deleted", "新用户的账号已删除"],
    ["skipped", "something_new", "没有发放"],
  ] as const)("没发的说人话：%s / %s", async (status, reason, text) => {
    const user = userEvent.setup();
    const row = await show(
      record("new@example.com", {
        invite_code: "PX4K-7M2D",
        inviter: lina,
        rewards: [
          reward("a", spend, {
            status,
            reason: reason as "unlimited",
            progress: { have: 1, need: 1 },
          }),
        ],
      }),
    );
    await user.click(row.getByRole("button", { expanded: false }));
    expect(
      within(await screen.findByRole("list", { name: "邀请奖励" })).getByText(text),
    ).toBeInTheDocument();
  });

  test("没用邀请码的、只当凭证的，点开都有一句说明；没验证的邮箱写出来", async () => {
    const user = userEvent.setup();
    const row = await show(
      record("plain@example.com", { email_verified: false }),
      record("pass@example.com", { invite_code: "PASS" }),
    );
    expect(row.getByText("邮箱没验证")).toBeInTheDocument();
    const pass = within(screen.getByText("pass@example.com").closest("tr")!);
    expect(pass.getByText("后台发的")).toBeInTheDocument();
    await user.click(row.getByRole("button", { expanded: false }));
    expect(await screen.findByText("没用邀请码，没有邀请奖励。")).toBeInTheDocument();
    await user.click(pass.getByRole("button", { expanded: false }));
    expect(await screen.findByText("这个邀请码不送额度。")).toBeInTheDocument();
  });
});
