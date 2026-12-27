import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test } from "vitest";
import i18n from "@code-proxy/i18n";
import type { QuotaResets } from "../../data/quotaResetsApi";
import { ResetPanel } from "../ResetPanel";

const now = new Date(2026, 11, 27, 21, 0).getTime();
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const resets: QuotaResets = {
  enabled: true,
  pool: {
    resets: [{ started_at: at(27, 6, 39), ended_at: at(27, 7, 20), share: 1 }],
    next_due_at: new Date(2027, 0, 3, 6, 57).toISOString(),
  },
  news: {
    checked_at: at(27, 20, 45),
    stale: false,
    source_url: "https://codexradar.com/#quota-reset",
    upcoming: { id: "next", deadline: at(28, 8), detail: { zh: "节日重置", en: "Holiday reset" } },
    events: [
      {
        id: "a",
        kind: "direct",
        confirmed: "official",
        date: "2026-12-27",
        title: { zh: "", en: "" },
        detail: { zh: "已完成", en: "Completed" },
        url: "https://example.com/post",
      },
      {
        id: "b",
        kind: "card",
        confirmed: "owner",
        date: "2026-11-13",
        title: { zh: "", en: "" },
        detail: { zh: "", en: "" },
      },
    ],
  },
};

describe("ResetPanel", () => {
  beforeEach(() => i18n.changeLanguage("en"));

  test("says when the quota came back, what is announced, and that own limits stay", () => {
    render(<ResetPanel resets={resets} now={now} />);
    const panel = screen.getByRole("region", { name: "Codex reset quotas today at 06:39" });
    expect(panel).toHaveTextContent("Every account in the pool is full again.");
    expect(panel).toHaveTextContent("Another reset is announced by tomorrow 08:00");
    expect(panel).toHaveTextContent("Your own limits do not change.");
    expect(within(panel).getByRole("link", { name: "News from Codex Radar" })).toHaveAttribute(
      "href",
      resets.news?.source_url,
    );
  });

  test("the list of resets is closed until asked for, and leads to the original post", async () => {
    render(<ResetPanel resets={resets} now={now} />);
    const toggle = screen.getByRole("button", { name: "Show each reset" });
    expect(document.getElementById(toggle.getAttribute("aria-controls") ?? "")).toHaveAttribute(
      "inert",
    );
    await userEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Hide" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Arrived at 06:39, every account full")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the original post" })).toHaveAttribute(
      "href",
      "https://example.com/post",
    );
  });

  test("nothing to tell is said plainly, without an empty list to open", () => {
    render(<ResetPanel resets={{ enabled: true, pool: { resets: [] } }} now={now} />);
    expect(screen.getByRole("region", { name: "No recent Codex quota reset" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
