import { beforeEach, describe, expect, test } from "vitest";
import type { InviteRule, InviteTerms } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import {
  NO_TERMS,
  givenUsd,
  inviteeTerms,
  inviteSentences,
  templateName,
  type InviteViewpoint,
} from "@features/invite-rules";

const rule = (
  to: InviteRule["to"],
  when: string,
  whenParams: Record<string, number>,
  usd: number,
): InviteRule => ({
  to,
  when,
  when_params: whenParams,
  give: "credit",
  give_params: { usd },
});
const terms = (rules: InviteRule[], caps: Partial<InviteTerms> = {}): InviteTerms => ({
  ...NO_TERMS,
  rules,
  ...caps,
});

const SPEND_FIRST = terms([
  rule("invitee", "signup", {}, 5),
  rule("inviter", "spend", { usd: 1 }, 5),
]);

const say = (value: InviteTerms, viewpoint: InviteViewpoint) =>
  inviteSentences(i18n.t, value, viewpoint);

describe("invite rules in words", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  test("each side reads the same rules from its own seat", () => {
    expect(say(SPEND_FIRST, "operator")).toEqual([
      "新用户注册成功，新用户得 $5 额度。",
      "新用户用满 $1 后，邀请人得 $5 额度。",
    ]);
    expect(say(SPEND_FIRST, "inviter")).toEqual([
      "朋友注册成功，对方得 $5 额度。",
      "朋友用满 $1 后，你得 $5 额度。",
    ]);
    // 正在注册的人只听得到给自己的，邀请人拿多少不跟他说。
    expect(say(SPEND_FIRST, "invitee")).toEqual(["注册成功，你得 $5 额度。"]);
  });

  test("both rewards of one moment are one sentence, the newcomer first", () => {
    const both = terms([rule("inviter", "signup", {}, 2.5), rule("invitee", "signup", {}, 5)]);
    expect(say(both, "inviter")).toEqual(["朋友注册成功，对方得 $5 额度，你得 $2.50 额度。"]);
  });

  test("the same trigger with another amount is another moment", () => {
    const steps = terms([
      rule("inviter", "spend", { usd: 1 }, 1),
      rule("inviter", "spend", { usd: 10 }, 5),
    ]);
    expect(say(steps, "inviter")).toHaveLength(2);
  });

  test.each(["zh-CN", "en", "ru"])(
    "a trigger or reward this panel has never seen still reads as a sentence (%s)",
    async (language) => {
      await i18n.changeLanguage(language);
      const unseen = terms([
        {
          to: "invitee",
          when: "verified_phone",
          when_params: { days: 3 },
          give: "plan_days",
          give_params: { days: 7 },
        },
        {
          to: "inviter",
          when: "verified_phone",
          when_params: { days: 3 },
          give: "credit",
          give_params: { usd: 5 },
        },
      ]);
      for (const viewpoint of ["operator", "inviter", "invitee"] as const) {
        const lines = say(unseen, viewpoint);
        expect(lines).toHaveLength(1);
        expect(lines[0]).not.toMatch(/invite_rules|verified_phone|plan_days|\{\{|undefined/);
      }
    },
  );

  test("no rules says so, whoever is reading", () => {
    expect(say(NO_TERMS, "operator")).toEqual(["不送额度，只记录谁邀请了谁。"]);
    expect(say(NO_TERMS, "inviter")).toEqual(["朋友可以用你的邀请码注册，没有额外奖励。"]);
    expect(say(NO_TERMS, "invitee")).toEqual(["邀请码有效，没有额外奖励。"]);
    // 规则里只有给邀请人的，对正在注册的人来说就是没有。
    expect(say(terms([rule("inviter", "signup", {}, 5)]), "invitee")).toEqual([
      "邀请码有效，没有额外奖励。",
    ]);
  });

  test("the caps come last, and only when the inviter gets something", () => {
    const caps = { max_people: 20, max_usd: 200 };
    expect(say({ ...SPEND_FIRST, ...caps }, "inviter").slice(2)).toEqual([
      "最多拿 20 个人的奖励。",
      "最多累计拿 $200。",
    ]);
    expect(say({ ...SPEND_FIRST, max_usd: 200 }, "operator").slice(2)).toEqual([
      "每个邀请人最多累计拿 $200。",
    ]);
    expect(say({ ...SPEND_FIRST, ...caps }, "invitee")).toHaveLength(1);
    // 光有上限、没有给邀请人的奖励：上限管不着谁，不提。
    expect(say(terms([], caps), "inviter")).toHaveLength(1);
    expect(say(terms([rule("invitee", "signup", {}, 5)], caps), "inviter")).toEqual([
      "朋友注册成功，对方得 $5 额度。",
    ]);
  });

  test("what is left for a code without an inviter", () => {
    expect(inviteeTerms({ ...SPEND_FIRST, max_people: 20, max_usd: 200 })).toEqual(
      terms([SPEND_FIRST.rules[0]!]),
    );
  });

  test("adds up the dollars given per invitation, and only dollars", () => {
    expect(givenUsd(NO_TERMS)).toBe(0);
    expect(givenUsd(SPEND_FIRST)).toBe(10);
    const days: InviteRule = {
      to: "inviter",
      when: "signup",
      when_params: {},
      give: "plan_days",
      give_params: { days: 7 },
    };
    expect(givenUsd(terms([...SPEND_FIRST.rules, days]))).toBe(10);
  });

  test("a template is called what the operator named it, else by its id", () => {
    expect(templateName(i18n.t, { id: "spend_first", name: "" })).toBe("用起来再奖励");
    expect(templateName(i18n.t, { id: "spend_first", name: "新年活动" })).toBe("新年活动");
    expect(templateName(i18n.t, { id: "0d9f", name: "" })).toBe("没有名字");
  });
});
