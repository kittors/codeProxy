import { describe, expect, test } from "vitest";
import type { ResetPeriods, VendorPeriods } from "../../data/resetPeriodsApi";
import {
  barHeights,
  dropOf,
  formatShare,
  periodDays,
  periodSummary,
  startingVendor,
} from "../periodsView";

const NOW = new Date(2026, 11, 28, 15).getTime();
const days = Array.from({ length: 10 }, (_, index) => `2026-12-${19 + index}`);
const ahead = [
  "2026-12-29",
  "2026-12-30",
  "2026-12-31",
  "2027-01-01",
  "2027-01-02",
  "2027-01-03",
  "2027-01-04",
];
const zeros = () => days.map(() => 0);
const vendor = (change: Partial<VendorPeriods> = {}): VendorPeriods => ({
  vendor: "openai",
  window_seconds: 604_800,
  used_percent: 40,
  taken: days.map((_, index) => index),
  reset: zeros(),
  early: zeros(),
  due: [],
  mine: { requests: days.map(() => 2), tokens: zeros(), cost: days.map(() => 1) },
  ...change,
});
const answer = (one: VendorPeriods): ResetPeriods => ({
  enabled: true,
  days,
  ahead,
  vendors: [one],
});
const local = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

describe("periodDays", () => {
  test("keeps the newest days, marks today, and puts the next seven after it", () => {
    const list = periodDays(answer(vendor()), vendor(), 4);
    expect(list.map((day) => day.key)).toEqual([...days.slice(-4), ...ahead]);
    expect(list.map((day) => day.when).slice(0, 5)).toEqual([
      "past",
      "past",
      "past",
      "today",
      "ahead",
    ]);
    expect(list[3]).toMatchObject({ taken: 9, mine: { requests: 2, cost: 1 } });
    expect(list[4].taken).toBeNull();
    expect(new Date(list[7].dayMs).getFullYear()).toBe(2027);
  });

  test("a day without a record is not the same as a day with nothing used", () => {
    const one = vendor({ taken: [null, 0, ...days.slice(2).map(() => 3)], mine: undefined });
    const list = periodDays(answer(one), one, 30);
    expect(list[0].taken).toBeNull();
    expect(list[1].taken).toBe(0);
    expect(list[0].mine).toBeUndefined();
  });
});

describe("dropOf", () => {
  const day = (reset: number, early = 0, share?: number) => ({
    key: "k",
    dayMs: 0,
    when: "past" as const,
    taken: 1,
    reset,
    early,
    due: share === undefined ? undefined : { atMs: 0, share, returns: 1 },
  });

  test("tells a scheduled reset from an early one and from one still to come", () => {
    expect(dropOf(day(0.5))).toEqual({ kind: "reset", share: 0.5 });
    expect(dropOf(day(0.5, 0.4))).toEqual({ kind: "early", share: 0.5 });
    expect(dropOf(day(0, 0, 0.3))).toEqual({ kind: "due", share: 0.3 });
    // 今天已经重置过、晚些还有一次：画已经发生的。
    expect(dropOf(day(0.5, 0, 0.3))?.kind).toBe("reset");
  });

  test("one account out of a hundred does not hang a drop on every day", () => {
    expect(dropOf(day(0.01))).toBeNull();
    expect(dropOf(day(0, 0, 0.01))).toBeNull();
  });
});

describe("periodSummary", () => {
  test("counts my spend from the day the whole pool started over", () => {
    const reset = zeros();
    reset[7] = 1;
    const one = vendor({ reset });
    const summary = periodSummary(one, periodDays(answer(one), one, 30), NOW);
    expect(summary.mine).toEqual({ cost: 3, requests: 6, round: true });
  });

  test("falls back to the last seven days when accounts reset one by one", () => {
    const one = vendor({ reset: days.map(() => 0.15) });
    expect(periodSummary(one, periodDays(answer(one), one, 30), NOW).mine).toEqual({
      cost: 7,
      requests: 14,
      round: false,
    });
  });

  test("names the next return and the total, leaving out what already passed or is next to nothing", () => {
    const one = vendor({
      due: [
        { day: "2026-12-30", at: local(30, 9), share: 0.3, returns: 25 },
        { day: "2026-12-29", at: local(29, 9), share: 0.2, returns: 0.2 },
        { day: "2026-12-28", at: local(28, 9), share: 0.1, returns: 5 },
        { day: "2026-12-29", at: local(29, 18), share: 0.2, returns: 12 },
      ],
    });
    const summary = periodSummary(one, periodDays(answer(one), one, 30), NOW);
    expect(summary.next).toEqual({ atMs: Date.parse(local(29, 18)), returns: 12 });
    expect(summary.total).toBe(37);
  });
});

test("the tallest day fills the lane and a little is still visible", () => {
  expect(barHeights([null, 0, 0.1, 10, 5])).toEqual([0, 0, 0.05, 1, 0.5]);
  expect(barHeights([undefined, 0])).toEqual([0, 0]);
});

test("opens on the vendor I spend the most on", () => {
  const mine = (cost: number) => ({ requests: zeros(), tokens: zeros(), cost: [cost] });
  const list = [
    vendor({ mine: undefined }),
    vendor({ vendor: "claude", mine: mine(3) }),
    vendor({ vendor: "grok", mine: mine(1) }),
  ];
  expect(startingVendor(list)).toBe("claude");
  expect(
    startingVendor([vendor({ mine: undefined }), vendor({ vendor: "grok", mine: undefined })]),
  ).toBe("openai");
});

test("small shares keep a digit, tiny ones say so", () => {
  expect([0, 0.4, 4.62, 62.4].map((value) => formatShare(value, "en"))).toEqual([
    "0%",
    "<1%",
    "4.6%",
    "62%",
  ]);
});
