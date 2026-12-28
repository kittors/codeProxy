import { describe, expect, test } from "vitest";
import {
  accountBoard,
  breakdown,
  consumerBoard,
  laneWindows,
  openBook,
  successRate,
  summarize,
} from "../model/board";
import { dayFacts, rangeFacts } from "../model/facts";
import { formatCell, formatShare } from "../model/format";
import { buildAxis, periodBlock, periodTone, projectedAllowance } from "../model/timeline";
import { niceMax } from "../components/DayMatrix";
import { DAYS, SECOND, account, board, consumers, period, quota, totals } from "./fixtures";

const NONE = { row: null, span: null };
const book = (provider = "") =>
  openBook(board(), consumers(), provider ? (a) => a.provider === provider : null);
const pick = <T extends { id: string }>(rows: T[], id: string) => rows.find((r) => r.id === id);

describe("每天占额度", () => {
  test("账号格子是占自己整份额度的百分比，合计是有读数的账号的平均", () => {
    const shares = accountBoard(book(), "share");
    expect(pick(shares.rows, "codex:a")?.values).toEqual([20, 10, 0]);
    expect(pick(shares.rows, "claude:b")?.values).toEqual([40, null, null]);
    // 25 日两个账号都有读数取平均；26 日只有 a 有，不把 b 当 0 算进去。
    expect(shares.totals).toEqual([30, 10, 0]);
  });

  test("用户的份额按费用折算，各人加起来等于当天的合计", () => {
    const shares = consumerBoard(book(), "share");
    expect(pick(shares.rows, "eu:ann")?.values).toEqual([7.5, 10, 0]);
    expect(pick(shares.rows, "eu:ben")?.values).toEqual([22.5, 0, 0]);
    expect(shares.totals[0]).toBe(30);
  });

  test("没有价格的用量按请求数折算", () => {
    const free = account({
      daily: { requests: [100, 0, 0], failures: [0, 0, 0], tokens: [0, 0, 0], cost: [0, 0, 0] },
    });
    const rows = [
      { day: DAYS[0], consumer: "eu:ann", account: "codex:a", ...totals(25, 0) },
      { day: DAYS[0], consumer: "eu:ben", account: "codex:a", ...totals(75, 0) },
    ];
    const shares = consumerBoard(openBook(board([free]), { ...consumers(), rows }, null), "share");
    expect(pick(shares.rows, "eu:ann")?.values[0]).toBe(5);
    expect(pick(shares.rows, "eu:ben")?.values[0]).toBe(15);
  });

  test("那天没有任何读数时，用户的格子是「不知道」而不是 0", () => {
    const blind = account({ windows: [quota({ used: [null, 10, 0] })] });
    const shares = consumerBoard(openBook(board([blind]), consumers(), null), "share");
    expect(pick(shares.rows, "eu:ann")?.values).toEqual([null, 10, 0]);
    expect(shares.totals[0]).toBeNull();
  });

  test("一个账号有几个各算各的周额度时各占一行，池子按先用满的那个算", () => {
    const two = account({
      windows: [
        quota({ key: "antigravity:gemini_weekly", used: [10, 0, 0] }),
        quota({ key: "antigravity:3p_weekly", used: [50, 0, 0] }),
        quota({ key: "antigravity:gemini_5h", window_seconds: 18_000, used: [null, null, null] }),
      ],
    });
    expect(laneWindows(two).map((w) => w.key)).toEqual([
      "antigravity:gemini_weekly",
      "antigravity:3p_weekly",
    ]);
    const shares = accountBoard(openBook(board([two]), consumers(), null), "share");
    expect(shares.rows).toHaveLength(2);
    expect(shares.totals[0]).toBe(50);
  });
});

describe("费用、请求与名单", () => {
  test("不属于任何账号的用量单独一行，合计不漏", () => {
    const cost = accountBoard(book(), "cost");
    expect(pick(cost.rows, "other")?.values).toEqual([0, 3, 0]);
    expect(cost.rows.at(-1)?.id).toBe("other");
    expect(cost.totals).toEqual([50, 23, 0]);
  });

  test("按服务商筛过之后只剩这一家的用量", () => {
    const cost = accountBoard(book("claude"), "cost");
    expect(cost.rows.map((r) => r.id)).toEqual(["claude:b"]);
    expect(consumerBoard(book("claude"), "cost").rows.map((r) => r.id)).toEqual(["eu:ben"]);
  });

  test("选中账号和日期后列出谁用了多少", () => {
    const items = breakdown(book(), "accounts", "cost", { row: "codex:a", span: { from: 0, to: 0 } });
    expect(items.map((i) => [i.label, i.value, i.fraction])).toEqual([
      ["Ann", 30, 0.75],
      ["Ben", 10, 0.25],
    ]);
    const shares = breakdown(book(), "accounts", "share", { row: "codex:a", span: { from: 0, to: 0 } });
    expect(shares.map((i) => i.value)).toEqual([15, 5]);
  });

  test("没选日期时占额度折成每天，和图表的日均同一个口径", () => {
    const items = breakdown(book(), "accounts", "share", NONE);
    const ann = pick(consumerBoard(book(), "share").rows, "eu:ann");
    expect(pick(items, "eu:ann")?.value).toBeCloseTo((ann?.total ?? 0) / DAYS.length);
  });

  test("看用户时另一头是账号", () => {
    const items = breakdown(book(), "consumers", "requests", { row: "eu:ben", span: null });
    expect(items.map((i) => [i.label, i.value])).toEqual([
      ["lab@example.com", 100],
      ["ops@example.com", 50],
    ]);
  });

  test("总数：占额度给每天平均，不把没过完的今天算进去", () => {
    expect(summarize(accountBoard(book(), "share"), "share")).toMatchObject({
      value: 20,
      today: 0,
    });
    expect(summarize(accountBoard(book(), "cost"), "cost")).toMatchObject({
      value: 73,
      today: 0,
      dailyAverage: 36.5,
    });
    expect(successRate([account(), SECOND])).toBeCloseTo((1 - 3 / 400) * 100);
    expect(successRate([])).toBeNull();
  });

  test("悬停提示列全几个指标；整行的占比是有读数那几天的平均", () => {
    const shares = accountBoard(book(), "share");
    const a = pick(shares.rows, "codex:a") ?? null;
    expect(dayFacts(book(), "accounts", a, 0)).toMatchObject({
      share: 20,
      requests: 200,
      cost: 40,
    });
    expect(dayFacts(book(), "accounts", null, 1)).toMatchObject({
      share: 10,
      requests: 157,
      cost: 23,
    });
    const b = pick(shares.rows, "claude:b")!;
    expect(rangeFacts(book(), "accounts", b)).toMatchObject({ share: 40, requests: 100, cost: 10 });
  });
});

describe("重置周期", () => {
  const now = new Date("2026-12-27T12:00:00").getTime();

  test("进行中的周期画到现在为止，曲线从 0 走到已用的百分比", () => {
    const block = periodBlock(period(), now);
    expect(block).toMatchObject({ running: true, used: 30, tone: "healthy" });
    expect(block.curve[0]).toEqual({ x: 0, y: 0 });
    expect(block.curve.at(-1)).toEqual({ x: 0.5, y: 30 });
    const ys = block.curve.map((p) => p.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });

  test("提前重置的周期到实际重置时结束，原定时间留着", () => {
    const ended_at = new Date("2026-12-26T00:00:00").toISOString();
    const block = periodBlock(period({ ended_at, early: true }), now);
    expect(block).toMatchObject({ running: false, early: true });
    expect(block.endMs).toBeLessThan(block.dueMs);
  });

  test("没有记录占比的老周期不画曲线，也不当成 0%", () => {
    const block = periodBlock(period({ used_percent: undefined, used_by_day: undefined }), now);
    expect(block).toMatchObject({ used: null, curve: [], tone: "unknown" });
  });

  test("用满一成以上才推算整份额度值多少", () => {
    expect(projectedAllowance({ used: 30, usage: totals(1, 60) })).toBe(200);
    expect(projectedAllowance({ used: 9, usage: totals(1, 60) })).toBeNull();
    expect(projectedAllowance({ used: 30, usage: null })).toBeNull();
  });

  test("时间轴右边最多留八天：月额度不会把前几周压成一条线", () => {
    const month = quota({
      window_seconds: 2_592_000,
      periods: [period({ due_at: new Date("2027-01-20T00:00:00").toISOString() })],
    });
    const days = Array.from({ length: 30 }, (_, i) =>
      new Date(Date.UTC(2026, 10, 28 + i)).toISOString().slice(0, 10),
    );
    expect(buildAxis(days, [month], now).endMs - now).toBeLessThanOrEqual(8 * 86_400_000);
  });

  test("分档和额度条一致", () => {
    expect([0, 40, 41, 80, 81, null].map(periodTone)).toEqual([
      "healthy",
      "healthy",
      "warning",
      "warning",
      "danger",
      "unknown",
    ]);
  });
});

describe("数字写法", () => {
  test("用了一点点不写成 0；格子里写不下就留空", () => {
    expect(formatShare(0.04)).toBe("<0.1%");
    expect(formatShare(0)).toBe("0%");
    expect(formatCell("share", 0.04)).toBe("");
    expect(formatCell("share", 4.26)).toBe("4%");
    expect(formatCell("share", 0.43)).toBe("0.4%");
    expect(formatCell("cost", 1_234)).toBe("$1.2K");
    expect(formatCell("cost", 16_540)).toBe("$17K");
    expect(formatCell("requests", 2_340_000)).toBe("2.3M");
  });

  test("刻度取整", () => {
    expect([0, 0.7, 18.3, 580, 1_100].map(niceMax)).toEqual([1, 0.8, 20, 600, 2_000]);
  });
});
