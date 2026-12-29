import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import i18n from "@code-proxy/i18n";
import type { PortalDisplay, PublicQuotaLeft, PublicUsageSummaryResponse } from "../../data/types";
import { FiguresCard } from "../FiguresCard";
import { buildFigures } from "../figures";
import { todaySpend } from "../todaySpend";

const NOW = new Date(2026, 11, 30, 15).getTime();
const ALL: PortalDisplay = { "today-usage": true, "requests-left": true, balance: true, "request-costs": true };
const left = (metric: PublicQuotaLeft["metric"], window: PublicQuotaLeft["window"], value: number, more: Partial<PublicQuotaLeft> = {}) => ({
  metric,
  window,
  left: value,
  ...more,
});
const summary = (over: Partial<PublicUsageSummaryResponse> = {}): PublicUsageSummaryResponse => ({
  found: true,
  range: "today",
  stats: { total_calls: 128, total_tokens: 2_360_000, quota_cost: 2.36 },
  display: ALL,
  ...over,
});
const show = (value: PublicUsageSummaryResponse | null, loading = false) =>
  render(<FiguresCard summary={value} loading={loading} now={NOW} />);

describe("FiguresCard", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  test("says what was used today, how many requests are left, and how much money", () => {
    show(
      summary({
        "quota-left": [
          left("cost", "day", 7.64),
          left("cost", "lifetime", 13.8),
          left("requests", "day", 864),
          left("requests", "month", 20_000),
        ],
      }),
    );
    const today = screen.getByTestId("portal-figure-today-usage");
    expect(today).toHaveTextContent("今天用了");
    expect(today).toHaveTextContent("$2.36");
    expect(today).toHaveTextContent("128 个请求");
    expect(today).toHaveTextContent("2.4M Token");
    // 两道次数限制，先用完的是今天的。
    const requests = screen.getByTestId("portal-figure-requests-left");
    expect(requests).toHaveTextContent("864次");
    expect(requests).toHaveTextContent("今天的额度明天恢复");
    // 有总额度说总额度，今天还能用多少写在旁边。
    const balance = screen.getByTestId("portal-figure-balance");
    expect(balance).toHaveTextContent("$13.80");
    expect(balance).toHaveTextContent("今天还能用 $7.64");
  });

  test("a figure the administrator withholds takes no room, and none at all no card", () => {
    const { rerender, container } = show(summary({ display: { ...ALL, balance: false } }));
    expect(screen.queryByTestId("portal-figure-balance")).toBeNull();
    expect(screen.getByTestId("portal-figure-requests-left")).toHaveTextContent("不限次数");
    rerender(
      <FiguresCard
        summary={summary({ stats: undefined, display: { "today-usage": false, "requests-left": false, balance: false, "request-costs": true } })}
        loading={false}
        now={NOW}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    // 旧后端没有这份数据，也不能编一个「不限」出来。
    rerender(<FiguresCard summary={summary({ display: undefined })} loading={false} now={NOW} />);
    expect(container).toBeEmptyDOMElement();
  });

  test("holds its place on the first read only", () => {
    const { container, rerender } = show(null, true);
    expect(container.querySelector(".dk-figures-wait")).not.toBeNull();
    rerender(<FiguresCard summary={null} loading={false} now={NOW} />);
    expect(container).toBeEmptyDOMElement();
  });

  test("a spent quota turns red, and a key bound by its account says so", () => {
    show(
      summary({
        "quota-left": [
          left("cost", "day", 0, { shared: true }),
          left("requests", "5h", 12, { "resets-at": new Date(2026, 11, 30, 17, 20).toISOString() }),
        ],
      }),
    );
    const balance = screen.getByTestId("portal-figure-balance");
    expect(balance).toHaveAttribute("data-out");
    expect(balance).toHaveTextContent("和账号里的其他 Key 共用");
    expect(screen.getByTestId("portal-figure-requests-left")).toHaveTextContent("17:20 恢复");
  });
});

describe("buildFigures", () => {
  test("tokens stand in where requests are not limited", () => {
    const figures = buildFigures(summary({ "quota-left": [left("tokens", "week", 5_000), left("tokens", "day", 900)] }));
    expect(figures[1]).toMatchObject({ id: "requests-left", left: { unit: "tokens", left: 900, period: "day" } });
    expect(figures[2]).toEqual({ id: "balance", left: null, also: null });
  });

  test("a periodic budget is only worth a mention when it runs out before the total", () => {
    const of = (day: number) =>
      buildFigures(summary({ "quota-left": [left("cost", "day", day), left("cost", "lifetime", 5)] }))[2];
    expect(of(2)).toMatchObject({ left: { period: "lifetime", left: 5 }, also: { period: "day", left: 2 } });
    expect(of(9)).toMatchObject({ left: { period: "lifetime", left: 5 }, also: null });
  });
});

describe("todaySpend", () => {
  const chart = { daily_series: [], heatmap_series: [{ date: "2026-12-30", requests: 1, sessions: 1, tokens: 1, cost: 4 }], model_distribution: [], stats: { total: 1, success_rate: 100, total_tokens: 1, total_cost: 4 } };

  test("comes from the summary, which knows whether it may be shown", () => {
    expect(todaySpend(summary(), chart, NOW).today).toBe(2.36);
    expect(todaySpend(summary({ stats: undefined }), chart, NOW).today).toBeNull();
    // 旧后端没有 display，沿用图表里的今天。
    expect(todaySpend(summary({ display: undefined }), chart, NOW).today).toBe(4);
    expect(todaySpend(null, null, NOW).today).toBeNull();
  });
});
