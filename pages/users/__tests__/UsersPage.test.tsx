import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { UsersPage } from "../UsersPage";

const mocks = vi.hoisted(() => ({
  users: vi.fn(),
  roles: vi.fn(),
  assignUserRoles: vi.fn(),
  principal: { platform_admin: true, user: { id: "me" } },
  denied: new Set<string>(),
}));

const auth = {
  can: (permission: string) => !mocks.denied.has(permission),
  state: { principal: mocks.principal },
};
vi.mock("@app/providers/AuthProvider", () => ({
  useAuth: () => auth,
  useOptionalAuth: () => auth,
}));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  identityApi: mocks,
}));

const user = (id: string, name: string, roles: string[] = []) => ({
  id,
  tenant_id: "t",
  username: name.toLowerCase().replaceAll(" ", "-"),
  display_name: name,
  status: "active",
  last_login_at: null,
  role_ids: roles.map((code) => `r-${code}`),
  role_codes: roles,
  version: 1,
});
const role = (code: string, scope: string, permissions: string[] = []) => ({
  id: `r-${code}`,
  code,
  name: code,
  description: "",
  scope,
  system_protected: true,
  permissions,
  version: 1,
});

const renderPage = async () => {
  render(
    <ThemeProvider>
      <ToastProvider>
        <UsersPage />
      </ToastProvider>
    </ThemeProvider>,
  );
  await screen.findByText("Nobody Yet");
};
const rowOf = (name: string) => screen.getByText(name).closest("tr") as HTMLElement;
const openRoles = (name: string) =>
  userEvent.click(within(rowOf(name)).getByRole("button", { name: "Set roles" }));

describe("UsersPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.denied.clear();
    mocks.principal.platform_admin = true;
    await i18n.changeLanguage("en");
    mocks.users.mockResolvedValue({
      items: [
        user("00000000-0000-0000-0000-000000000003", "Super Administrator", ["platform_super_admin"]),
        user("u-second", "Second Admin", ["platform_super_admin"]),
        user("u-none", "Nobody Yet"),
        user("u-ops", "Ops Person", ["tenant_operator"]),
      ],
    });
    mocks.roles.mockResolvedValue({
      items: [
        role("tenant_operator", "tenant", ["end_users.write"]),
        role("tenant_viewer", "tenant", ["dashboard.read"]),
        role("platform_super_admin", "platform"),
      ],
    });
  });

  test("a member without a role stands out", async () => {
    await renderPage();
    expect(within(rowOf("Nobody Yet")).getByText("Cannot open any page")).toBeInTheDocument();
  });

  test("a second platform administrator can be managed; the built-in one cannot", async () => {
    mocks.assignUserRoles.mockResolvedValue(undefined);
    await renderPage();
    expect(
      within(rowOf("super-administrator")).getByRole("switch", { name: /Change status/ }),
    ).toBeDisabled();
    const second = rowOf("Second Admin");
    expect(within(second).getByRole("switch", { name: /Change status/ })).toBeEnabled();

    await openRoles("Second Admin");
    // 系统租户里平台管理员也在可选的角色里，换掉它就是撤销管理员。
    await userEvent.click(await screen.findByRole("checkbox", { name: /Platform Administrator/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Viewer/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save roles" }));
    await waitFor(() =>
      expect(mocks.assignUserRoles).toHaveBeenCalledWith("u-second", ["r-tenant_viewer"]),
    );
  });

  test("somebody who is not a platform administrator cannot touch one, and is told why", async () => {
    mocks.principal.platform_admin = false;
    await renderPage();
    expect(
      within(rowOf("Second Admin")).getByRole("switch", { name: /Change status/ }),
    ).toBeDisabled();
    await openRoles("Second Admin");
    expect(
      await screen.findByText(/Only a platform administrator can change the roles/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save roles" })).toBeDisabled();
  });

  test("a role stronger than one's own locks the member instead of failing on save", async () => {
    mocks.denied.add("end_users.write");
    await renderPage();
    await openRoles("Ops Person");
    expect(await screen.findByText(/a role with permissions you do not hold/)).toBeInTheDocument();
  });
});
