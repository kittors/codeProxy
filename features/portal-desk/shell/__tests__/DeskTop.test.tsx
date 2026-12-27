import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { DropdownMenu, ThemeProvider } from "@code-proxy/ui";
import { DeskTop } from "../DeskTop";
import { PhonePreferences } from "../PhonePreferences";

const viewport = (phone: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({ matches: phone && query.includes("max-width"), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
  );

function renderTop(compact: boolean) {
  return render(
    <ThemeProvider>
      <DeskTop title="Portal" testId="top" compact={compact}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button">Alice</button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content>
              <PhonePreferences />
              <DropdownMenu.Item>Log out</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </DeskTop>
    </ThemeProvider>,
  );
}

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

  test("on a phone, language and theme live in the account menu and switch in place", async () => {
    viewport(true);
    renderTop(true);
    // 顶栏右边只剩账号。
    expect(screen.getAllByRole("button")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Alice" }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: theme() }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    // 选了不关菜单，接着换语言。
    await userEvent.click(screen.getByRole("menuitemradio", { name: "中文" }));
    await waitFor(() => expect(i18n.language).toBe("zh-CN"));
    expect(screen.getByRole("menuitemradio", { name: "中文" })).toHaveAttribute("aria-checked", "true");
  });

  test("a phone page without an account menu keeps them behind one button", async () => {
    viewport(true);
    renderTop(false);
    await userEvent.click(screen.getByTestId("portal-preferences"));
    expect(await screen.findByRole("menuitemradio", { name: "Русский" })).toBeInTheDocument();
  });

  test("on a desktop they stay in the top bar, not in the menu", async () => {
    viewport(false);
    renderTop(true);
    expect(screen.getByRole("button", { name: language() })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Alice" }));
    expect(await screen.findByRole("menuitem", { name: "Log out" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitemradio")).not.toBeInTheDocument();
  });
});
