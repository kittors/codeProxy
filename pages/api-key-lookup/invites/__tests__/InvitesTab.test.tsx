import { createRef } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ApiClientError,
  type InvitedPerson,
  type InviteReward,
  type PortalInvites,
} from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ThemeProvider } from "@code-proxy/ui";
import { InvitesTab, type InvitesHandle } from "..";

const mocks = vi.hoisted(() => ({ get: vi.fn(), copy: vi.fn(async (_text: string) => true) }));

vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  portalInvitesApi: { get: mocks.get },
}));
vi.mock("@code-proxy/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/ui")>()),
  copyTextToClipboard: mocks.copy,
}));

const RULE = {
  to: "inviter",
  when: "spend",
  when_params: { usd: 1 },
  give: "credit",
  give_params: { usd: 5 },
} as const;
const reward = (over: Partial<InviteReward> = {}): InviteReward => ({
  id: "r1",
  rule: RULE,
  status: "pending",
  reason: "",
  amount_usd: 5,
  created_at: "2027-01-01T00:00:00Z",
  progress: { have: 0.6, need: 1 },
  ...over,
});
const person = (n: number, rewards: InviteReward[] = []): InvitedPerson => ({
  id: `p${n}`,
  email: `p${n}***@example.test`,
  joined_at: "2026-12-20T00:00:00Z",
  rewards,
});
const invites = (over: Partial<PortalInvites> = {}): PortalInvites => ({
  code: "K7WQ-3M9T",
  tenant_slug: "acme-labs",
  enabled: true,
  terms: {
    rules: [{ ...RULE, to: "invitee", when: "signup", when_params: {} }, RULE],
    max_people: 0,
    max_usd: 0,
  },
  reward_applies: true,
  summary: { people: 0, earned_usd: 0, pending_usd: 0 },
  people: [],
  total: 0,
  ...over,
});
const refused = (status: number, code: string) =>
  new ApiClientError({ message: code, status, data: { error: { code, message: code } } });

const LINK = `${window.location.origin}/manage/portal?tenant=acme-labs&invite=K7WQ-3M9T`;

const tab = (props: Partial<Parameters<typeof InvitesTab>[0]> = {}) => (
  <ThemeProvider>
    <InvitesTab active pending={false} {...props} />
  </ThemeProvider>
);
const show = async (data: PortalInvites) => {
  mocks.get.mockResolvedValue(data);
  const view = render(tab());
  await waitFor(() =>
    expect(screen.getByTestId("invite-ticket")).not.toHaveAttribute("data-state", "wait"),
  );
  return view;
};
const sums = () =>
  [...screen.getByTestId("invited-list").querySelectorAll<HTMLElement>("[data-sum]")].map(
    (node) => node.dataset.sum,
  );

beforeEach(async () => {
  await i18n.changeLanguage("zh-CN");
  mocks.get.mockReset();
  mocks.copy.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the invite page", () => {
  test("asks nothing until it is opened, and not while the account is being switched", async () => {
    mocks.get.mockResolvedValue(invites());
    const { rerender } = render(tab({ active: false }));
    rerender(tab({ pending: true }));
    expect(mocks.get).not.toHaveBeenCalled();
    rerender(tab());
    expect(await screen.findByText("K7WQ-3M9T")).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledExactlyOnceWith(1, 10);
    // 离开再回来：上次的还在，后台补读一遍。
    rerender(tab({ active: false }));
    expect(screen.getByTestId("portal-invites")).not.toBeVisible();
    rerender(tab());
    expect(screen.getByText("K7WQ-3M9T")).toBeVisible();
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });

  test("keeps the shape of the page while it is loading", () => {
    mocks.get.mockReturnValue(new Promise(() => undefined));
    render(tab());
    expect(screen.getByTestId("portal-invites")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("invite-ticket")).toHaveAttribute("data-state", "wait");
    expect(screen.getByRole("button", { name: i18n.t("common.loading") })).toBeDisabled();
    expect(screen.queryByText("还没有朋友用你的码注册")).not.toBeInTheDocument();
  });

  test("nobody yet: the code, the rules and where friends will turn up", async () => {
    await show(invites());
    expect(screen.getByText("朋友注册成功，对方得 $5 额度。")).toBeInTheDocument();
    expect(screen.getByText("朋友用满 $1 后，你得 $5 额度。")).toBeInTheDocument();
    expect(screen.getByText("奖励自动加到你的总额度里，不用领。")).toBeInTheDocument();
    expect(screen.getByText("还没有朋友用你的码注册")).toBeInTheDocument();
    expect(screen.queryByTestId("invited-list")).not.toBeInTheDocument();
  });

  test("one click copies the code or the link, and says so in place", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await show(invites());
    const ticket = screen.getByTestId("invite-ticket");
    await user.click(screen.getByRole("button", { name: "复制邀请码 K7WQ-3M9T" }));
    expect(mocks.copy).toHaveBeenLastCalledWith("K7WQ-3M9T");
    await waitFor(() => expect(ticket).toHaveAttribute("data-done"));
    expect(within(ticket).getByText("已复制")).toBeInTheDocument();

    const link = screen.getByRole("button", { name: /邀请链接/ });
    expect(link).not.toHaveAttribute("data-done");
    await user.click(link);
    expect(mocks.copy).toHaveBeenLastCalledWith(LINK);
    await waitFor(() => expect(link).toHaveAttribute("data-done"));
    // 过一会儿自己变回来，还能再复制。
    act(() => void vi.advanceTimersByTime(2000));
    expect(ticket).not.toHaveAttribute("data-done");
    expect(link).not.toHaveAttribute("data-done");
  });

  test("a copy that did not happen is not claimed", async () => {
    await show(invites());
    mocks.copy.mockResolvedValueOnce(false);
    await userEvent.click(screen.getByRole("button", { name: "复制邀请码 K7WQ-3M9T" }));
    expect(screen.getByTestId("invite-ticket")).not.toHaveAttribute("data-done");
  });

  test("only a phone that can share gets the share button", async () => {
    const share = vi.fn((_data: ShareData) =>
      Promise.reject(new DOMException("cancelled", "AbortError")),
    );
    vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator), { share }));
    const wide = await show(invites());
    expect(screen.queryByRole("button", { name: "分享给朋友" })).not.toBeInTheDocument();
    wide.unmount();

    const { matchMedia } = window;
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...matchMedia(query),
      matches: /max-width/.test(query),
    }));
    await show(invites());
    // 在系统面板里点了取消，页面照旧。
    await userEvent.click(screen.getByRole("button", { name: "分享给朋友" }));
    expect(share).toHaveBeenCalledExactlyOnceWith({
      text: "点开链接就能注册，邀请码 K7WQ-3M9T 已经填好。",
      url: LINK,
    });
    expect(screen.getByRole("button", { name: /邀请链接/ })).toBeInTheDocument();
  });

  test("shows who joined and how far each one is", async () => {
    await show(
      invites({
        summary: { people: 2, earned_usd: 5, pending_usd: 5 },
        total: 2,
        people: [
          person(1, [reward()]),
          person(2, [reward({ id: "r2", status: "granted", progress: undefined })]),
        ],
      }),
    );
    expect(sums()).toEqual(["people", "earned", "pending"]);
    const [first, second] = within(screen.getByTestId("invited-list")).getAllByRole("listitem");
    expect(first).toHaveTextContent("p1***@example.test");
    expect(first).toHaveTextContent("还差 $0.4");
    expect(first!.querySelector(".dk-inv-reward b")).toHaveStyle({ width: "60%" });
    expect(second).toHaveTextContent("到账 $5");
    expect(second!.querySelector(".dk-inv-reward b")).toBeNull();
    // 一页就放得下，不给翻页条。
    expect(screen.queryByRole("button", { name: /下一页/ })).not.toBeInTheDocument();
  });

  test("money that is not there is not shown as $0", async () => {
    const { unmount } = await show(
      invites({
        summary: { people: 1, earned_usd: 0, pending_usd: 5 },
        total: 1,
        people: [person(1, [reward()])],
      }),
    );
    expect(sums()).toEqual(["people", "pending"]);
    unmount();
    // 规则里没有给邀请人的：只有人和时间，也不提「自动加到你的额度里」。
    const newcomers = { rules: [{ ...RULE, to: "invitee" as const }], max_people: 0, max_usd: 0 };
    await show(
      invites({
        terms: newcomers,
        summary: { people: 1, earned_usd: 0, pending_usd: 0 },
        total: 1,
        people: [person(1)],
      }),
    );
    expect(sums()).toEqual(["people"]);
    expect(screen.queryByText("奖励自动加到你的总额度里，不用领。")).not.toBeInTheDocument();
    expect(screen.getByTestId("invited-list").querySelector(".dk-inv-reward")).toBeNull();
  });

  test("an account without a limit is told nothing will be added to it", async () => {
    await show(invites({ reward_applies: false }));
    expect(screen.getByText("你的账号本来就不限额，邀请朋友不会再加额度。")).toBeInTheDocument();
    // 给朋友的照样说，给自己的那条不再许诺。
    expect(screen.getByText("朋友注册成功，对方得 $5 额度。")).toBeInTheDocument();
    expect(screen.queryByText(/你得 \$5/)).not.toBeInTheDocument();
  });

  test("a code the administrator disabled cannot be copied or sent", async () => {
    await show(
      invites({
        enabled: false,
        summary: { people: 1, earned_usd: 0, pending_usd: 5 },
        total: 1,
        people: [person(1, [reward()])],
      }),
    );
    const ticket = screen.getByTestId("invite-ticket");
    expect(ticket).toHaveAttribute("data-state", "off");
    expect(within(ticket).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /邀请链接/ })).not.toBeInTheDocument();
    expect(screen.getByText("你的邀请码被管理员停用了，朋友现在用不了。")).toBeInTheDocument();
    expect(screen.getByText("已经答应的奖励照常到账。")).toBeInTheDocument();
    expect(screen.getByTestId("invited-list")).toHaveTextContent("还差 $0.4");
  });

  test("turns pages, keeping the one on screen when the next does not come", async () => {
    // 「减少动态」时旧的一页直接换掉，不留退场的那层。
    const { matchMedia } = window;
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...matchMedia(query),
      matches: /reduced-motion/.test(query),
    }));
    const everyone = Array.from({ length: 23 }, (_, n) => person(n + 1));
    const page = (at: number) =>
      invites({
        summary: { people: 23, earned_usd: 0, pending_usd: 0 },
        total: 23,
        people: everyone.slice((at - 1) * 10, at * 10),
      });
    await show(page(1));
    const list = within(screen.getByTestId("invited-list"));
    expect(list.getAllByRole("listitem")).toHaveLength(10);
    expect(list.getByText("第 1 到 10 条，共 23 条")).toBeInTheDocument();
    expect(list.getByRole("button", { name: /上一页/ })).toBeDisabled();

    mocks.get.mockRejectedValueOnce(new TypeError("offline"));
    await userEvent.click(list.getByRole("button", { name: /下一页/ }));
    expect(await list.findByRole("alert")).toHaveTextContent("这一页没读到，再点一次试试");
    expect(list.getByText("p1***@example.test")).toBeInTheDocument();

    mocks.get.mockImplementation(async (at: number) => page(at));
    await userEvent.click(list.getByRole("button", { name: /下一页/ }));
    expect(await list.findByText("p11***@example.test")).toBeInTheDocument();
    expect(mocks.get).toHaveBeenLastCalledWith(2, 10);
    expect(list.queryByText("p1***@example.test")).not.toBeInTheDocument();
    await userEvent.click(list.getByRole("button", { name: /下一页/ }));
    expect(await list.findByText("第 21 到 23 条，共 23 条")).toBeInTheDocument();
    expect(list.getAllByRole("listitem")).toHaveLength(3);
    expect(list.getByRole("button", { name: /下一页/ })).toBeDisabled();
  });

  test("the page that is leaving is not there for a screen reader", async () => {
    await show(
      invites({
        summary: { people: 12, earned_usd: 0, pending_usd: 0 },
        total: 12,
        people: [person(1)],
      }),
    );
    mocks.get.mockResolvedValue(
      invites({
        summary: { people: 12, earned_usd: 0, pending_usd: 0 },
        total: 12,
        people: [person(11)],
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /下一页/ }));
    await screen.findByText("p11***@example.test");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("p1***@example.test").closest("[inert]")).not.toBeNull();
  });

  test("says so when inviting was switched off while the page is open", async () => {
    mocks.get
      .mockResolvedValueOnce(invites())
      .mockRejectedValueOnce(refused(403, "invites_closed"));
    const ref = createRef<InvitesHandle>();
    render(tab({ ref }));
    expect(await screen.findByText("K7WQ-3M9T")).toBeInTheDocument();
    await act(async () => void (await ref.current!.refresh()));
    expect(screen.getByText("邀请已经关了")).toBeInTheDocument();
    expect(screen.queryByText("K7WQ-3M9T")).not.toBeInTheDocument();
    // 再试也没用，不给重试按钮；又打开了的话，后台再读一遍就回来。
    expect(screen.queryByRole("button", { name: i18n.t("common.retry") })).not.toBeInTheDocument();
    mocks.get.mockResolvedValue(invites());
    await act(async () => void (await ref.current!.refresh()));
    expect(screen.getByText("K7WQ-3M9T")).toBeInTheDocument();
  });

  test("a first read that fails can be tried again, a later one leaves the page alone", async () => {
    mocks.get.mockRejectedValueOnce(new TypeError("offline"));
    const ref = createRef<InvitesHandle>();
    render(tab({ ref }));
    expect(await screen.findByText("没读到邀请信息")).toBeInTheDocument();
    mocks.get.mockResolvedValueOnce(invites());
    await userEvent.click(screen.getByRole("button", { name: i18n.t("common.retry") }));
    expect(await screen.findByText("K7WQ-3M9T")).toBeInTheDocument();

    mocks.get.mockRejectedValueOnce(refused(500, "internal"));
    await act(async () => expect(await ref.current!.refresh()).toBe(false));
    expect(screen.getByText("K7WQ-3M9T")).toBeInTheDocument();
    expect(screen.queryByText("没读到邀请信息")).not.toBeInTheDocument();
  });
});
