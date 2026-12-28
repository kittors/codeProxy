import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { LanguageSelector } from "../LanguageSelector";
import { ThemeProvider, ThemeToggleButton } from "../ThemeProvider";

const root = document.documentElement;

/** 假的 View Transitions：立刻执行更新，`end()` 才算播完。 */
function fakeTransitions() {
  const seen: Array<{ swap?: string; x: string }> = [];
  let end = () => {};
  const start = vi.fn((update: () => void) => {
    seen.push({ swap: root.dataset.viewSwap, x: root.style.getPropertyValue("--cp-wipe-x") });
    update();
    const finished = new Promise<void>((resolve) => (end = resolve));
    return { ready: Promise.resolve(), finished };
  });
  Object.assign(document, { startViewTransition: start });
  return { start, seen, end: () => act(async () => end()) };
}

const media = (reduced: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: reduced && query.includes("reduced-motion"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );

const pick = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Theme" }));
  fireEvent.click(screen.getByRole("menuitemradio", { name }));
};

const renderToggle = () =>
  render(
    <ThemeProvider>
      <ThemeToggleButton />
    </ThemeProvider>,
  );

describe("view swap", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    localStorage.clear();
    root.className = "";
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 10,
      width: 40,
      height: 40,
      right: 140,
      bottom: 50,
      x: 100,
      y: 10,
    } as DOMRect);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "startViewTransition");
  });

  test("spreads a new theme from the button and cleans up afterwards", async () => {
    media(false);
    const view = fakeTransitions();
    renderToggle();
    pick("Dark");
    expect(view.seen).toEqual([{ swap: "wipe", x: "120px" }]);
    expect(root).toHaveClass("dark");
    await view.end();
    expect(root.dataset.viewSwap).toBeUndefined();
    expect(root.style.getPropertyValue("--cp-wipe-x")).toBe("");
  });

  test("does not replay when the page would look the same", () => {
    media(false);
    const view = fakeTransitions();
    renderToggle();
    // 跟随系统且系统是浅色，换成浅色：偏好变了，画面没变。
    pick("Light");
    expect(view.start).not.toHaveBeenCalled();
    expect(localStorage.getItem("code-proxy-admin-theme")).toBe("light");
  });

  test("switches at once when motion is reduced", () => {
    media(true);
    const view = fakeTransitions();
    renderToggle();
    pick("Dark");
    expect(view.start).not.toHaveBeenCalled();
    expect(root).toHaveClass("dark");
  });

  test("changes the whole page's language inside one fade", async () => {
    media(false);
    const view = fakeTransitions();
    render(<LanguageSelector iconOnly />);
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: /中文/ }));
      await vi.waitFor(() => expect(view.start).toHaveBeenCalledOnce());
    });
    expect(view.seen).toEqual([{ swap: "fade", x: "" }]);
    expect(screen.getByRole("button", { name: i18n.t("language.switch") })).toBeInTheDocument();
  });
});
