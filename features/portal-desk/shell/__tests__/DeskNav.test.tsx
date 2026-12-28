import { useState } from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { Activity } from "@code-proxy/ui/icons";
import { DeskNav, type DeskNavItem } from "../DeskNav";

const ITEMS: DeskNavItem<string>[] = ["Overview", "Requests", "Keys", "Models", "Billing"].map((label) => ({
  id: label.toLowerCase(),
  label,
  icon: Activity,
}));

function Nav({ items = ITEMS }: { items?: DeskNavItem<string>[] }) {
  const [active, setActive] = useState("overview");
  return <DeskNav label="Pages" items={items} active={active} onChange={setActive} />;
}

// jsdom 不排版：每个标签按 100px 算，导航条的宽度由用例给。
let navWidth = 1000;
let remeasure: (() => void)[] = [];

const shownTabs = () =>
  within(screen.getByRole("tablist", { name: "Pages" }))
    .getAllByRole("tab")
    .filter((tab) => !tab.hasAttribute("data-over"))
    .map((tab) => tab.textContent);

describe("DeskNav", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    navWidth = 1000;
    remeasure = [];
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => navWidth);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          remeasure.push(callback);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("every page is a tab when they all fit on one line", () => {
    render(<Nav />);
    expect(shownTabs()).toEqual(ITEMS.map((item) => item.label));
    expect(screen.queryByTestId("portal-nav-more")).not.toBeInTheDocument();
  });

  test("what does not fit moves into More, and comes back when there is room", async () => {
    navWidth = 350;
    render(<Nav />);
    expect(shownTabs()).toEqual(["Overview", "Requests"]);

    const more = screen.getByTestId("portal-nav-more");
    expect(more).toHaveTextContent(i18n.t("portal_desk.nav.more"));
    await userEvent.click(more);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Billing" }));
    // 选中的是收起来的一项：按钮上直接写它的名字，不用再点开才知道在哪一页。
    expect(screen.getByTestId("portal-nav-more")).toHaveTextContent("Billing");
    expect(shownTabs()).toEqual(["Overview", "Requests"]);

    navWidth = 1000;
    act(() => remeasure.forEach((run) => run()));
    expect(shownTabs()).toEqual(ITEMS.map((item) => item.label));
    expect(screen.getByRole("tab", { name: "Billing" })).toHaveAttribute("aria-selected", "true");
  });
});
