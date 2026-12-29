import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { ResetPeriods } from "../../data/resetPeriodsApi";
import { PeriodPanel } from "../PeriodPanel";

const NOW = new Date(2026, 11, 28, 15).getTime();
const days = Array.from({ length: 30 }, (_, index) => {
  const at = new Date(2026, 10, 29 + index);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
});
const reset = days.map((_, index) => (index === 27 ? 1 : 0));
const vendor = (name: string, used: number, cost: number) => ({
  vendor: name,
  window_seconds: 604_800,
  used_percent: used,
  taken: days.map(() => 8),
  reset,
  early: reset.map((value) => value * 0.25),
  due: [
    { day: "2026-12-31", at: new Date(2026, 11, 31, 9, 30).toISOString(), share: 1, returns: used },
  ],
  mine: { requests: days.map(() => 10), tokens: days.map(() => 0), cost: days.map(() => cost) },
});
const periods: ResetPeriods = {
  enabled: true,
  days,
  ahead: [
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
    "2027-01-04",
  ],
  vendors: [vendor("openai", 62, 1), vendor("claude", 35, 2)],
};

describe("PeriodPanel", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    await i18n.changeLanguage("en");
  });

  test("says how far the round is, what comes back, and what I spent in it", () => {
    render(<PeriodPanel periods={periods} now={NOW} />);
    const panel = screen.getByTestId("portal-reset-periods");
    // 先开自己用得多的那家。
    expect(within(panel).getByRole("heading")).toHaveTextContent(
      "35% of the Claude pool’s weekly allowance is used",
    );
    expect(panel).toHaveTextContent("35% comes back from December 31 09:30.");
    expect(panel).toHaveTextContent("You spent $6.00 this round, 30 requests.");
    fireEvent.click(within(panel).getByRole("button", { name: "OpenAI 62%" }));
    expect(within(panel).getByRole("heading")).toHaveTextContent("62% of the OpenAI pool");
  });

  test("without costs to show, my part is told in requests", () => {
    const noCosts = (of: ReturnType<typeof vendor>) => ({ ...of, mine: { ...of.mine, cost: [] } });
    render(<PeriodPanel periods={{ ...periods, vendors: periods.vendors?.map((item) => noCosts(item as never)) }} now={NOW} />);
    const panel = screen.getByTestId("portal-reset-periods");
    expect(panel).toHaveTextContent("You sent 30 requests this round.");
    expect(panel).toHaveTextContent("I used10 requests");
    expect(panel).not.toHaveTextContent("$");
    // 自己那份的柱子还在，按次数画。
    expect(panel.querySelector('[data-when="today"]')?.getAttribute("style")).toContain("--mine: 1.000");
  });

  test("starts on today and walks day by day with the arrow keys", () => {
    render(<PeriodPanel periods={periods} now={NOW} />);
    const panel = screen.getByTestId("portal-reset-periods");
    const chart = within(panel).getByRole("slider");
    expect(chart).toHaveAttribute("aria-valuetext", "December 28");
    expect(panel).toHaveTextContent("No reset");
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(chart).toHaveAttribute("aria-valuetext", "December 26");
    expect(panel).toHaveTextContent("100% reset, 25% ahead of schedule");
    for (let step = 0; step < 5; step += 1) fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(chart).toHaveAttribute("aria-valuetext", "December 31");
    expect(panel).toHaveTextContent("35% back from 09:30");
    expect(panel).toHaveTextContent("Not yet");
  });

  test("one vendor needs no switch; nothing to show takes no room", () => {
    const { container, rerender } = render(
      <PeriodPanel periods={{ ...periods, vendors: periods.vendors?.slice(0, 1) }} now={NOW} />,
    );
    expect(screen.queryByRole("group", { name: "Choose a vendor" })).toBeNull();
    rerender(<PeriodPanel periods={{ enabled: true, days, vendors: [] }} now={NOW} />);
    expect(container).toBeEmptyDOMElement();
  });
});
