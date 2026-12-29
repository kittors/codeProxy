import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider } from "@code-proxy/ui";
import type { ChartDataResponse } from "../../data/types";
import { SpendSection } from "../SpendSection";

const NOW = new Date(2026, 11, 30, 15).getTime();
const chart = (costs: boolean): ChartDataResponse => ({
  daily_series: [],
  heatmap_series: [{ date: "2026-12-30", requests: 40, sessions: 2, tokens: 90_000, cost: costs ? 3 : 0 }],
  model_distribution: [{ model: "gpt-test", requests: 40, tokens: 90_000, cost: costs ? 3 : 0 }],
  api_key_distribution: [],
  stats: { total: 40, success_rate: 100, total_tokens: 90_000, total_sessions: 2, total_cost: costs ? 3 : 0 },
  display: { "today-usage": true, "requests-left": true, balance: true, "request-costs": costs },
});
const show = (data: ChartDataResponse) => {
  render(
    <ThemeProvider>
      <SpendSection data={data} loading={false} days={7} rangeControl={null} showKeys showYear now={NOW} />
    </ThemeProvider>,
  );
  return screen.getByTestId("portal-spend");
};

describe("SpendSection", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  test("opens on the costs", () => {
    const section = show(chart(true));
    expect(within(section).getByRole("heading", { name: "花在哪了" })).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: /费用/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(section).getByRole("button", { name: /请求/, pressed: false }));
    expect(section).toHaveTextContent("花了 $3.00");
  });

  test("withheld costs leave no trace, not even a zero", () => {
    const section = show(chart(false));
    expect(within(section).getByRole("heading", { name: "用在哪了" })).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: /费用/ })).toBeNull();
    expect(within(section).getByRole("button", { name: /^请求/ })).toHaveAttribute("aria-pressed", "true");
    expect(section).toHaveTextContent("90K Token");
    fireEvent.pointerMove(section.querySelector('[data-date="2026-12-30"]')!);
    expect(within(section).getByTestId("portal-year")).toHaveTextContent("40 个请求，90K Token");
    fireEvent.click(within(section).getByRole("button", { name: /^Token/ }));
    expect(section).toHaveTextContent("40 个请求");
    expect(section).not.toHaveTextContent("$");
  });
});
