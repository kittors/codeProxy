import { beforeEach, describe, expect, test } from "vitest";
import type { InviteReward } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { joinedDay, rewardLine } from "../rewardLine";

const reward = (over: Partial<InviteReward>): InviteReward => ({
  id: "r1",
  rule: {
    to: "inviter",
    when: "spend",
    when_params: { usd: 1 },
    give: "credit",
    give_params: { usd: 5 },
  },
  status: "pending",
  reason: "",
  amount_usd: 5,
  created_at: "2027-01-01T00:00:00Z",
  ...over,
});
const line = (over: Partial<InviteReward>) => rewardLine(i18n.t, reward(over));
/** 后端加了新标识、面板还没跟上的时候。 */
const unseen = (reason: string) => reason as InviteReward["reason"];

beforeEach(async () => {
  await i18n.changeLanguage("zh-CN");
});

describe("where a reward stands", () => {
  test("granted says how much, or just that it arrived when it is not money", () => {
    expect(line({ status: "granted" })).toEqual({ tone: "good", text: "到账 $5" });
    expect(line({ status: "granted", amount_usd: 2.5 }).text).toBe("到账 $2.50");
    expect(line({ status: "granted", amount_usd: 0 }).text).toBe("奖励已到账");
  });

  test("pending says what is left and how far along it is", () => {
    expect(line({ progress: { have: 0.6, need: 1 } })).toEqual({
      tone: "going",
      text: "还差 $0.4",
      done: 0.6,
    });
    // 差不到一分也是差，不能写成还差 $0。
    expect(line({ progress: { have: 0.998, need: 1 } }).text).toBe("还差 $0.01");
    // 已经够了、还没轮到结算。
    expect(line({ progress: { have: 1.2, need: 1 } })).toEqual({
      tone: "going",
      text: "马上到账",
      done: 1,
    });
  });

  test("progress that is not money is shown as it is", () => {
    const rule = { ...reward({}).rule, when: "requests", when_params: { count: 20 } };
    expect(line({ rule, progress: { have: 5, need: 20 } })).toMatchObject({
      text: "5 / 20",
      done: 0.25,
    });
  });

  test("with nothing to measure it says what it waits for", () => {
    const rule = (when: string) => ({ ...reward({}).rule, when, when_params: {} });
    expect(line({ rule: rule("paid") })).toEqual({ tone: "going", text: "等对方第一次付款" });
    expect(line({ rule: rule("verified_phone") }).text).toBe("等对方满足条件");
  });

  test("a disabled side pauses it", () => {
    const progress = { have: 0.4, need: 1 };
    expect(line({ reason: "invitee_disabled", progress })).toEqual({
      tone: "note",
      text: "对方账号停用中，恢复后接着算",
    });
    expect(line({ reason: "recipient_disabled", progress }).text).toBe(
      "你的账号停用中，恢复后接着算",
    );
    expect(line({ reason: unseen("on_hold"), progress }).text).toBe("暂停中，恢复后接着算");
  });

  test.each(["zh-CN", "en", "ru"])(
    "every reason for not giving it has its own words (%s)",
    async (language) => {
      await i18n.changeLanguage(language);
      const other = line({ status: "skipped", reason: unseen("brand_new") }).text;
      const texts = (
        [
          "unlimited",
          "cap_people",
          "cap_usd",
          "recipient_disabled",
          "invitee_disabled",
          "recipient_deleted",
          "invitee_deleted",
        ] as const
      ).map((reason) => line({ status: "cancelled", reason }).text);
      expect(new Set([...texts, other]).size).toBe(8);
      for (const text of [...texts, other]) expect(text).not.toMatch(/portal_desk|_/);
    },
  );

  test("an unseen reason is not left blank", () => {
    expect(line({ status: "skipped", reason: unseen("brand_new") })).toEqual({
      tone: "note",
      text: "没有发放",
    });
  });
});

describe("when someone joined", () => {
  const now = new Date(2027, 0, 1, 9).getTime();
  const on = (...at: [number, number, number, number]) =>
    joinedDay(new Date(...at).toISOString(), now, "zh-CN");

  test("is told by the calendar, not by 24 hours", () => {
    expect(on(2027, 0, 1, 1)).toBe("今天");
    expect(on(2026, 11, 31, 23)).toBe("昨天");
    expect(on(2026, 11, 30, 23)).toBe("12月30日");
    // 两边时钟差一点，也不会冒出「明天」。
    expect(on(2027, 0, 2, 0)).toBe("今天");
  });

  test("carries the year once it is long ago", () => {
    expect(on(2026, 5, 1, 9)).toBe("6月1日");
    expect(on(2025, 11, 30, 9)).toBe("2025年12月30日");
  });
});
