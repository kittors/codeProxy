import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { InviteTemplate } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { credit, mocks, resetBackend, rulebook, stored, termsOf, withSettings } from "./backend";
import { reachable, refused, renderPage, toggle, WAIT } from "./page";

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

const card = (name: string) => screen.findByRole("radio", { name: new RegExp(name) }, WAIT);
/** 换一套时旧的那层还在退场，取碰得到的那个。 */
const numberOf = (name: string) => screen.getAllByLabelText(name).find((node) => reachable(node))!;
const preview = () => screen.getByTestId("invite-preview");
const OWN: InviteTemplate = {
  id: "own-1",
  builtin: false,
  modified: false,
  name: "春节活动",
  terms: {
    ...termsOf(credit("invitee", "signup", 8), credit("inviter", "spend", 6, { usd: 5 })),
    max_people: 20,
  },
};
const withOwn = () => {
  stored.book = rulebook({ templates: [...rulebook().templates, OWN] });
};

describe("两级开关", () => {
  test("总开关关着，下面都收起来；打开才有下一级和规则", async () => {
    const user = userEvent.setup();
    withSettings({});
    renderPage("?tab=rules");
    const codes = await toggle("邀请码");
    expect(codes).not.toBeChecked();
    expect(screen.queryByRole("switch", { name: "用户可以邀请别人" })).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "邀请规则" })).toBeNull();
    expect(screen.getByText("现在门户里没有邀请页")).toBeInTheDocument();
    await user.click(codes);
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_codes: true });
    expect(await toggle("用户可以邀请别人")).toBeChecked();
    expect(await toggle("必须填邀请码")).not.toBeChecked();
    expect(await card("用起来再奖励")).toBeChecked();
    expect(await screen.findByText("已保存，立即生效")).toBeInTheDocument();
  });

  test("关掉「用户可以邀请别人」，规则收起来", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    await card("双方都得");
    await user.click(await toggle("用户可以邀请别人"));
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ user_invites: false });
    await waitFor(() => expect(screen.queryByRole("radiogroup", { name: "邀请规则" })).toBeNull());
  });

  test.each([
    [true, /只有被用户邀请的人能注册/],
    [false, /现在谁都注册不了/],
  ])(
    "必须填、后台又没有能用的码（用户能邀请：%s）：说清楚谁还进得来",
    async (user_invites, text) => {
      withSettings({ invite_codes: true, invite_required: true, user_invites });
      renderPage("?tab=rules");
      expect(await screen.findByText(text, {}, WAIT)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "去新建" })).toHaveAttribute(
        "href",
        expect.stringContaining("tab=invites"),
      );
    },
  );
});

describe("选一套", () => {
  test("点一下就换上并保存，右边的话和要填的数跟着变", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    expect(await card("用起来再奖励")).toBeChecked();
    expect(preview()).toHaveTextContent("朋友用满 $1 后，你得 $5 额度。");
    await user.click(await card("只送新用户"));
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_template: "newcomer" });
    expect(await card("只送新用户")).toBeChecked();
    await waitFor(() => expect(preview()).not.toHaveTextContent("你得"));
    expect(numberOf("给新用户 注册成功 送多少额度")).toHaveValue("5");
    expect(reachable(screen.queryByLabelText("给邀请人 累计用满一定金额 用满多少"))).toBe(false);
  });

  test("方向键也能换，焦点跟着走", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    (await card("用起来再奖励")).focus();
    await user.keyboard("{ArrowRight}");
    expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_template: "both" });
    expect(await card("双方都得")).toHaveFocus();
  });

  test("改一个数，离开就存；填错留着原样并说明，接着改就收起", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    await card("用起来再奖励");
    const spend = numberOf("给邀请人 累计用满一定金额 用满多少");
    await user.clear(spend);
    await user.type(spend, "3");
    expect(mocks.rules.update).not.toHaveBeenCalled();
    await user.tab();
    await waitFor(() =>
      expect(mocks.rules.update).toHaveBeenCalledWith(
        "spend_first",
        "",
        termsOf(credit("invitee", "signup", 5), credit("inviter", "spend", 5, { usd: 3 })),
      ),
    );
    await waitFor(() => expect(preview()).toHaveTextContent("朋友用满 $3 后"));
    await user.clear(spend);
    await user.type(spend, "0{Enter}");
    expect(await screen.findByText("填 0.01 到 100000 的金额")).toBeInTheDocument();
    expect(spend).toHaveValue("0");
    expect(mocks.rules.update).toHaveBeenCalledTimes(1);
    await user.type(spend, ".5");
    expect(screen.queryByText("填 0.01 到 100000 的金额")).toBeNull();
  });

  test("内置的改过才有「恢复默认」", async () => {
    const user = userEvent.setup();
    const changed = rulebook();
    stored.book = {
      ...changed,
      templates: changed.templates.map((item) =>
        item.id === "spend_first"
          ? { ...item, modified: true, terms: termsOf(credit("invitee", "signup", 9)) }
          : item,
      ),
    };
    renderPage("?tab=rules");
    expect(await card("用起来再奖励")).toHaveTextContent("改过");
    await user.click(screen.getByRole("button", { name: "恢复默认" }));
    expect(mocks.rules.remove).toHaveBeenCalledWith("spend_first");
    await waitFor(() => expect(screen.queryByRole("button", { name: "恢复默认" })).toBeNull());
    expect(preview()).toHaveTextContent("朋友用满 $1 后，你得 $5 额度。");
  });

  test("没存上就变回来，并说明原因", async () => {
    const user = userEvent.setup();
    mocks.api.updateSettings.mockRejectedValue(new Error("断网了"));
    renderPage("?tab=rules");
    await user.click(await card("双方都得"));
    expect(await screen.findByText("没保存成功：断网了")).toBeInTheDocument();
    expect(await card("用起来再奖励")).toBeChecked();
  });
});

describe("提醒", () => {
  test("要等付款的：卡片上标明，选中后说明开通前不发，能点过去开收款", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    const paid = await card("付款后奖励");
    expect(paid).toHaveTextContent("要先开收款");
    expect(paid).toBeEnabled();
    expect(screen.queryByText(/开通前不会发放/)).toBeNull();
    await user.click(paid);
    expect(await screen.findByText(/开通前不会发放/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去开收款" })).toHaveAttribute(
      "href",
      "/access/billing",
    );
  });

  test("没开邮箱验证，又是注册成功就奖励邀请人：提醒会被刷", async () => {
    const user = userEvent.setup();
    withSettings({ invite_codes: true, email_verification: false });
    renderPage("?tab=rules");
    await card("用起来再奖励");
    expect(screen.queryByText(/小号刷额度/)).toBeNull();
    await user.click(await card("双方都得"));
    expect(await screen.findByText(/小号刷额度/)).toBeInTheDocument();
  });

  test("开着邮箱验证就不提醒刷小号", async () => {
    withSettings({ invite_codes: true, invite_template: "both" });
    renderPage("?tab=rules");
    await card("双方都得");
    expect(screen.queryByText(/小号刷额度/)).toBeNull();
  });

  test("新账号没有总额度上限：给新用户的额度没处加", async () => {
    withSettings({ invite_codes: true }, { reward_applies: false });
    renderPage("?tab=rules");
    expect(await screen.findByText(/给新用户的额度没处加/, {}, WAIT)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去填自带额度" })).toBeInTheDocument();
  });
});

describe("高级编辑", () => {
  const openModal = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
    await card("用起来再奖励");
    await user.click(screen.getByRole("button", { name }));
    return screen.findByRole("dialog");
  };
  const pick = async (
    user: ReturnType<typeof userEvent.setup>,
    box: HTMLElement,
    option: string,
  ) => {
    await user.click(box);
    await user.click(await screen.findByRole("option", { name: option }));
  };

  test("平时不展开；删一条、加一条、设上限，攒着一起存", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    await card("用起来再奖励");
    expect(screen.queryByLabelText("什么时候")).toBeNull();
    const dialog = within(await openModal(user, "高级编辑"));
    expect(dialog.queryByLabelText("名字")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "删掉第 1 条" }));
    await user.click(dialog.getByRole("button", { name: "加一条" }));
    expect(dialog.getAllByLabelText("什么时候")).toHaveLength(2);
    await user.type(dialog.getByLabelText("每个邀请人最多奖励几个人"), "20");
    await user.type(dialog.getByLabelText("每个邀请人最多累计拿多少"), "abc");
    await user.click(dialog.getByRole("button", { name: "保存" }));
    expect(dialog.getByText("填 0 到 100000 的金额")).toBeInTheDocument();
    expect(mocks.rules.update).not.toHaveBeenCalled();
    const cap = dialog.getByLabelText("每个邀请人最多累计拿多少");
    await user.clear(cap);
    await user.type(cap, "100");
    expect(dialog.getByTestId("rule-preview")).toHaveTextContent("最多累计拿 $100。");
    expect(dialog.getByTestId("rule-preview")).toHaveTextContent("每邀请一人，最多送出 $10");
    await user.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.rules.update).toHaveBeenCalledWith("spend_first", "", {
        rules: [credit("inviter", "spend", 5, { usd: 1 }), credit("invitee", "signup", 5)],
        max_people: 20,
        max_usd: 100,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("复制成新的：要起名字，存好就换上", async () => {
    const user = userEvent.setup();
    renderPage("?tab=rules");
    const dialog = within(await openModal(user, "复制成新的"));
    const name = dialog.getByLabelText("名字");
    expect(name).toHaveValue("用起来再奖励（副本）");
    await user.clear(name);
    await user.click(dialog.getByRole("button", { name: "保存并使用" }));
    expect(dialog.getByText("起个名字，最多 60 个字")).toBeInTheDocument();
    await user.type(name, "春节活动");
    await user.click(dialog.getByRole("button", { name: "保存并使用" }));
    await waitFor(() =>
      expect(mocks.rules.create).toHaveBeenCalledWith("春节活动", rulebook().templates[0].terms),
    );
    await waitFor(() =>
      expect(mocks.api.updateSettings).toHaveBeenCalledWith({ invite_template: "own-5" }),
    );
    expect(await card("春节活动")).toBeChecked();
  });

  test("自建的能改名；正在用的删不掉，换成别的再删", async () => {
    const user = userEvent.setup();
    withOwn();
    withSettings({ invite_codes: true, invite_template: "own-1" });
    renderPage("?tab=rules");
    await user.click(await screen.findByRole("button", { name: "「春节活动」的更多操作" }, WAIT));
    expect(screen.getByRole("menuitem", { name: "正在用，换成别的才能删" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.click(screen.getByRole("menuitem", { name: "改名、改规则" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.clear(dialog.getByLabelText("名字"));
    await user.type(dialog.getByLabelText("名字"), "元宵活动");
    await user.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.rules.update).toHaveBeenCalledWith("own-1", "元宵活动", OWN.terms),
    );

    await user.click(await card("用起来再奖励"));
    await user.click(await screen.findByRole("button", { name: "「元宵活动」的更多操作" }));
    await user.click(screen.getByRole("menuitem", { name: "删除" }));
    const sure = within(await screen.findByRole("dialog", { name: "删除「元宵活动」？" }));
    expect(mocks.rules.remove).not.toHaveBeenCalled();
    await user.click(sure.getByRole("button", { name: "删除" }));
    await waitFor(() => expect(mocks.rules.remove).toHaveBeenCalledWith("own-1"));
    await waitFor(() => expect(screen.queryByRole("radio", { name: /元宵活动/ })).toBeNull());
  });

  test("后端说哪一条的哪一格不对，就写在那一格下面，窗口不关", async () => {
    const user = userEvent.setup();
    mocks.rules.update.mockRejectedValue(
      refused(400, "invalid_field", { field: "rules[1].when_params.usd", reason: "invalid" }),
    );
    renderPage("?tab=rules");
    const dialog = within(await openModal(user, "高级编辑"));
    await user.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(dialog.getByLabelText("用满多少")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(dialog.getByText("这一项填得不对")).toBeInTheDocument();
  });

  test("清单里多出一种没翻译的时机：能选、能填、能存，平时那几个数也画得出来", async () => {
    const user = userEvent.setup();
    const book = rulebook();
    stored.book = {
      ...book,
      triggers: [
        ...book.triggers,
        {
          id: "requests",
          fields: [{ name: "count", kind: "count", min: 1, max: 1000, default: 100 }],
          ready: true,
          needs: "",
        },
      ],
    };
    renderPage("?tab=rules");
    const dialog = within(await openModal(user, "高级编辑"));
    await pick(user, dialog.getAllByLabelText("什么时候")[1], "requests");
    const count = dialog.getByLabelText("count");
    expect(count).toHaveValue("100");
    await user.clear(count);
    await user.type(count, "2.5");
    await user.click(dialog.getByRole("button", { name: "保存" }));
    expect(dialog.getByText("填 1 到 1000 的整数")).toBeInTheDocument();
    await user.clear(count);
    await user.type(count, "250");
    await user.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.rules.update).toHaveBeenCalledWith(
        "spend_first",
        "",
        termsOf(credit("invitee", "signup", 5), credit("inviter", "requests", 5, { count: 250 })),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const field = numberOf("给邀请人 requests count");
    expect(field).toHaveValue("250");
    await user.clear(field);
    await user.type(field, "300{Enter}");
    await waitFor(() =>
      expect(mocks.rules.update).toHaveBeenLastCalledWith(
        "spend_first",
        "",
        termsOf(credit("invitee", "signup", 5), credit("inviter", "requests", 5, { count: 300 })),
      ),
    );
  });
});

test("只能看的人：卡片点不动，数改不了，没有编辑入口", async () => {
  mocks.can.current = (permission) => permission !== "end_users.write";
  withOwn();
  renderPage("?tab=rules");
  expect(await card("双方都得")).toBeDisabled();
  expect(numberOf("给新用户 注册成功 送多少额度")).toBeDisabled();
  expect(screen.queryByRole("button", { name: "高级编辑" })).toBeNull();
  expect(screen.queryByRole("button", { name: /更多操作/ })).toBeNull();
});
