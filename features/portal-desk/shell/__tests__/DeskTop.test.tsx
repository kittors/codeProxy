import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider } from "@code-proxy/ui";
import { DeskTop } from "../DeskTop";
import { SideSheet } from "../SideSheet";

const viewport = (phone: boolean) =>
  vi
    .spyOn(window, "matchMedia")
    .mockImplementation(
      (query) =>
        ({
          matches: phone && query.includes("max-width"),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );

function Account() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Alice
      </button>
      <SideSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Alice"
        note="alice@work"
        end={<button type="button">Log out</button>}
      />
    </>
  );
}

const renderTop = (compact: boolean) =>
  render(
    <ThemeProvider>
      <DeskTop title="Portal" testId="top" compact={compact}>
        <Account />
      </DeskTop>
    </ThemeProvider>,
  );

const theme = () => i18n.t("theme.dark");
const language = () => i18n.t("language.switch");

describe("DeskTop", () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18n.changeLanguage("en");
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("on a phone, language and theme live in the side sheet and switch in place", async () => {
    viewport(true);
    renderTop(true);
    // 顶栏右边只剩账号。
    expect(screen.getAllByRole("button")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Alice" }));
    const sheet = await screen.findByRole("dialog", { name: "Alice" });
    expect(sheet).toHaveAccessibleDescription("alice@work");
    await userEvent.click(within(sheet).getByRole("button", { name: theme() }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    // 选了不关，接着换语言。
    await userEvent.click(within(sheet).getByRole("button", { name: "中文" }));
    await waitFor(() => expect(i18n.language).toBe("zh-CN"));
    expect(within(sheet).getByRole("button", { name: "中文" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("a phone page without an account keeps them behind one button", async () => {
    viewport(true);
    renderTop(false);
    await userEvent.click(screen.getByTestId("portal-preferences"));
    const sheet = await screen.findByRole("dialog", { name: i18n.t("portal_desk.preferences") });
    expect(within(sheet).getByRole("button", { name: "Русский" })).toBeInTheDocument();
  });

  test("on a desktop page without an account they sit in the top bar", () => {
    viewport(false);
    renderTop(false);
    expect(screen.getByRole("button", { name: language() })).toBeInTheDocument();
    expect(screen.queryByTestId("portal-preferences")).not.toBeInTheDocument();
  });

  test("on a desktop with an account they sit right before the account", async () => {
    viewport(false);
    renderTop(true);
    const names = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    expect(names).toEqual([language(), i18n.t("theme.switch"), "Alice"]);

    await userEvent.click(screen.getByRole("button", { name: i18n.t("theme.switch") }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: theme() }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
  });
});
