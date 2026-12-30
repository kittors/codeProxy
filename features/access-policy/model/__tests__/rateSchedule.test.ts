import { afterEach, describe, expect, test } from "vitest";
import {
  billingClockNow,
  billingClockZone,
  forgetBillingClock,
  pricingOver,
  readAccessPolicyCapabilities,
  supportsRateSchedules,
  type RateWindow,
} from "@code-proxy/api-client";
import { isModelGroup, modelGroupOf, seriesOf } from "../modelGroups";
import { draftToPricing, emptyRateWindowDraft, pricingToDraft, samePricing, validatePricingDraft } from "../pricingDraft";
import { daySegments, dayPresetOf, overlappingWindow, rateAt } from "../rateSchedule";

afterEach(forgetBillingClock);

const WORK: RateWindow = { days: [1, 2, 3, 4, 5], from: "09:00", to: "18:00", rate: 1.5 };
const NIGHT: RateWindow = { from: "22:00", to: "06:00", rate: 0.5 };
const at = (day: number, hour: number, minute = 0) => ({ day, minute: hour * 60 + minute });

describe("rates by the clock", () => {
  // 和后端 TestRatesByTheClock 同一组情形。
  test("the window that covers the moment decides, the usual rate the rest", () => {
    const schedule = [WORK, NIGHT];
    expect(rateAt(1, schedule, at(3, 8, 59))).toBe(1);
    expect(rateAt(1, schedule, at(3, 9))).toBe(1.5);
    expect(rateAt(1, schedule, at(3, 18))).toBe(1);
    expect(rateAt(1, schedule, at(4, 5, 59))).toBe(0.5);
    expect(rateAt(1, schedule, at(6, 12))).toBe(1);
    expect(rateAt(1, undefined, at(6, 12))).toBe(1);
    // 跨过午夜的算在开始的那天：周日夜里那段延到周一早上。
    const sunday = [{ days: [7], from: "23:00", to: "01:00", rate: 0 }];
    expect(rateAt(1, sunday, at(1, 0, 30))).toBe(0);
    expect(rateAt(1, sunday, at(7, 0, 30))).toBe(1);
  });

  test("a day falls into the stretches a picture shows", () => {
    expect(daySegments(1, [WORK, NIGHT], 1)).toEqual([
      { from: 0, to: 360, rate: 0.5 },
      { from: 360, to: 540, rate: 1 },
      { from: 540, to: 1080, rate: 1.5 },
      { from: 1080, to: 1320, rate: 1 },
      { from: 1320, to: 1440, rate: 0.5 },
    ]);
    expect(daySegments(0.6, [], 2)).toEqual([{ from: 0, to: 1440, rate: 0.6 }]);
  });

  test("overlapping windows are found, also across midnight", () => {
    expect(overlappingWindow([WORK, NIGHT], 1)).toBe(-1);
    expect(overlappingWindow([WORK, { ...WORK, from: "17:59", to: "20:00" }], 1)).toBe(0);
    expect(overlappingWindow([{ ...NIGHT, days: [7] }, { days: [1], from: "05:00", to: "07:00" }], 1)).toBe(0);
    expect([dayPresetOf([]), dayPresetOf([5, 4, 3, 2, 1]), dayPresetOf([6, 7]), dayPresetOf([2])]).toEqual([
      "every",
      "workdays",
      "weekend",
      "some",
    ]);
  });

  test("the hours are the server's, once it says it knows them", () => {
    expect(supportsRateSchedules()).toBe(false);
    readAccessPolicyCapabilities({ "rate-schedules": true, "rate-utc-offset-minutes": 480 });
    expect(supportsRateSchedules()).toBe(true);
    // 2026-12-30 是周三；UTC 17:30 在东八区已经是周四。
    expect(billingClockNow(Date.UTC(2026, 11, 30, 17, 30))).toEqual({ day: 4, minute: 90 });
    expect(billingClockZone()).toBe("UTC+8");
  });
});

describe("kinds of models", () => {
  test("a series goes by the name, a wrapped model by what is inside", () => {
    expect(["claude-opus-5-6", "gpt-5.6-sol(high)", "o3-mini", "ollama/qwen3-coder", "my-own"].map(seriesOf)).toEqual([
      "claude",
      "gpt",
      "gpt",
      "qwen",
      null,
    ]);
    expect(modelGroupOf("series:Claude")).toEqual({ kind: "series", key: "claude", name: "Claude" });
    expect(modelGroupOf("tag:image")).toEqual({ kind: "tag", key: "image" });
    expect(modelGroupOf("series:nobody")).toBeNull();
    expect(isModelGroup("gpt-oss:20b")).toBe(false);
  });
});

describe("the draft of a rate with windows", () => {
  test("goes there and back, midnight included", () => {
    const pricing = {
      rate: 1,
      schedule: [WORK, { from: "18:00", to: "24:00", rate: 0.5 }],
      "model-rates": [{ id: "a", models: ["series:claude"], rate: 0.8, schedule: [{ from: "00:00", to: "24:00", rate: 0.7 }] }],
    };
    const draft = pricingToDraft(pricing);
    expect(draft.windows[1]!.to).toBe("00:00");
    const back = draftToPricing(draft);
    expect(back["model-rates"]?.[0]?.schedule).toEqual([{ from: "00:00", to: "24:00", rate: 0.7 }]);
    expect(back.schedule).toEqual([WORK, { from: "18:00", to: "00:00", rate: 0.5 }]);
    expect(validatePricingDraft(draft)).toEqual({});
    expect(samePricing(pricing, { ...pricing, schedule: [WORK] })).toBe(false);
  });

  test("a new window goes on where the last one ends", () => {
    const first = { ...emptyRateWindowDraft(), days: [6, 7], to: "23:00" };
    expect(emptyRateWindowDraft(first)).toMatchObject({ days: [6, 7], from: "23:00", to: "03:00", rate: "" });
  });

  test("says what does not work", () => {
    const window = (over: object) => ({ ...emptyRateWindowDraft(), rate: "2", ...over });
    const issue = (windows: ReturnType<typeof window>[], rate = "1") =>
      Object.entries(validatePricingDraft({ rate, windows, rates: [] })).map(([path, { key }]) => [path.replace(/\.p?[^.]*$/, ""), key]);
    expect(issue([window({})], "")).toEqual([["pricing", "billing_rate.issue_rate"]]);
    expect(issue([window({ from: "9点" })])[0]![1]).toBe("billing_rate.issue_time");
    expect(issue([window({ to: "09:00" })])[0]![1]).toBe("billing_rate.issue_no_length");
    expect(issue([window({}), window({ from: "17:00", to: "19:00" })])[0]![1]).toBe("billing_rate.issue_overlap");
    expect(issue([window({ rate: "" })])[0]![1]).toBe("billing_rate.issue_rate");
    const unknown = validatePricingDraft({ rate: "", windows: [], rates: [{ key: "k", id: "", models: ["series:nobody"], rate: "1", windows: [] }] });
    expect(unknown["pricing.k.models"]?.key).toBe("billing_rate.issue_unknown_group");
  });

  test("a layer takes the windows along with the rate they belong to", () => {
    const own = { "model-rates": [{ id: "o", models: ["o3"], rate: 2 }] };
    expect(pricingOver(own, { rate: 1, schedule: [NIGHT] }).schedule).toEqual([NIGHT]);
    expect(pricingOver({ rate: 0.6 }, { rate: 1, schedule: [NIGHT] }).schedule).toBeUndefined();
  });
});
