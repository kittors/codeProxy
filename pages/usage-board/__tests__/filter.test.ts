import { describe, expect, test } from "vitest";
import { NO_FILTER, accountState, filterOptions, matcher, sortAccounts } from "../model/filter";
import { account, period, quota, SECOND } from "./fixtures";

const using = (subject: string, used: number, due: string) =>
  account({
    subject,
    name: `${subject}@example.com`,
    windows: [quota({ periods: [period({ used_percent: used, due_at: due })] })],
  });

describe("额度用量的筛选和排序", () => {
  test("一个条件都没有时不筛，调用方据此把不属于账号的用量也算上", () => {
    expect(matcher(NO_FILTER)).toBeNull();
    expect(matcher({ ...NO_FILTER, query: "  " })).toBeNull();
  });

  test("名字可以一次搜几个，命中任意一个就算；和分类同时生效", () => {
    const all = [account(), SECOND, account({ subject: "x", name: "Night@example.com" })];
    const names = (patch: object) =>
      all.filter(matcher({ ...NO_FILTER, ...patch }) ?? (() => true)).map((a) => a.name);
    expect(names({ query: "night, OPS" })).toEqual(["ops@example.com", "Night@example.com"]);
    expect(names({ query: "example", provider: "claude" })).toEqual(["lab@example.com"]);
    expect(names({ provider: "codex", plan: "max" })).toEqual([]);
  });

  test("状态：停用优先，其次快用完，没有请求的是没用过", () => {
    expect(accountState(account())).toBe("steady");
    expect(accountState(using("a", 80, "2026-12-31T00:00:00Z"))).toBe("tight");
    expect(accountState({ ...using("a", 95, "2026-12-31T00:00:00Z"), disabled: true })).toBe("off");
    const idle = { requests: [0, 0], failures: [0, 0], tokens: [0, 0], cost: [0, 0] };
    expect(accountState(account({ daily: idle, windows: [] }))).toBe("idle");
  });

  test("可选项带个数，套餐只列当前服务商有的", () => {
    const options = filterOptions([account(), account({ subject: "c" }), SECOND], "codex");
    expect(options.providers).toEqual([
      { value: "claude", count: 1 },
      { value: "codex", count: 2 },
    ]);
    expect(options.plans).toEqual([{ value: "pro", count: 2 }]);
  });

  test("排序：没有进行中周期的账号排在最后，两个都没有时按名字", () => {
    const soon = using("soon", 10, "2026-12-28T00:00:00Z");
    const full = using("full", 90, "2026-12-31T00:00:00Z");
    const none = [account({ subject: "z", name: "z", windows: [] })];
    none.push(account({ subject: "y", name: "y", windows: [] }));
    const order = (sort: "used" | "reset" | "name") =>
      sortAccounts([...none, soon, full], sort).map((a) => a.subject);
    expect(order("used")).toEqual(["full", "soon", "y", "z"]);
    expect(order("reset")).toEqual(["soon", "full", "y", "z"]);
    expect(order("name")).toEqual(["full", "soon", "y", "z"]);
  });
});
