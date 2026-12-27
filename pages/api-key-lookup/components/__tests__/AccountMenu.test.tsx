import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { EndUser, SavedPortalAccount } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ThemeProvider } from "@code-proxy/ui";
import { AccountMenu } from "../AccountMenu";

const account = (id: string, name: string) =>
  ({
    accountKey: `key:${id}`,
    user: { id, username: id, display_name: name },
  }) as SavedPortalAccount;

function renderMenu(portalUser: EndUser | null) {
  const actions = {
    onLogout: vi.fn(),
    onAddAccount: vi.fn(),
    onChangePassword: vi.fn(),
    onSwitchAccount: vi.fn(),
  };
  render(
    <ThemeProvider>
      <AccountMenu
        {...actions}
        displayName="Alice"
        portalUser={portalUser}
        accounts={portalUser ? [account("alice", "Alice"), account("bob", "Bob")] : []}
        suppressFocusRestoreRef={{ current: false }}
      />
    </ThemeProvider>,
  );
  return actions;
}

const open = async () => {
  await userEvent.click(screen.getByTestId("apikey-lookup-account-menu"));
  return screen.findByRole("dialog", { name: "Alice" });
};
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: query.includes("max-width"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
});

test("on a phone the account opens a sheet that lists only the accounts to switch to", async () => {
  const actions = renderMenu({ id: "alice", username: "alice", display_name: "Alice" } as EndUser);
  let sheet = await open();
  expect(within(sheet).queryByRole("button", { name: "Alice" })).not.toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole("button", { name: "Bob" }));
  expect(actions.onSwitchAccount).toHaveBeenCalledWith("key:bob");
  await closed();

  sheet = await open();
  await userEvent.click(
    within(sheet).getByRole("button", { name: i18n.t("apikey_lookup.change_password") }),
  );
  expect(actions.onChangePassword).toHaveBeenCalledOnce();
  await closed();

  sheet = await open();
  await userEvent.click(within(sheet).getByRole("button", { name: i18n.t("common.logout") }));
  expect(actions.onLogout).toHaveBeenCalledOnce();
  await closed();
});

test("someone signed in with a bare key can only sign out", async () => {
  renderMenu(null);
  const sheet = await open();
  expect(within(sheet).getByRole("button", { name: i18n.t("common.logout") })).toBeInTheDocument();
  expect(
    within(sheet).queryByRole("button", { name: i18n.t("apikey_lookup.add_account") }),
  ).not.toBeInTheDocument();
});
