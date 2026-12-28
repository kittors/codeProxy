import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import type { RoleIdentity } from "@code-proxy/api-client";
import { RolesPage } from "../RolesPage";

const mocks = vi.hoisted(() => ({
  roles: vi.fn(),
  permissions: vi.fn(),
  users: vi.fn(),
  createRole: vi.fn(),
  replaceRolePermissions: vi.fn(),
  replaceRoleUsers: vi.fn(),
  denied: new Set<string>(),
}));

const auth = {
  can: (permission: string) => !mocks.denied.has(permission),
  state: { principal: { menus: [], user: { id: "me" } } },
};
vi.mock("@app/providers/AuthProvider", () => ({
  useAuth: () => auth,
  useOptionalAuth: () => auth,
}));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  identityApi: mocks,
}));

const role = (code: string, overrides: Partial<RoleIdentity> = {}): RoleIdentity => ({
  id: `r-${code}`,
  tenant_id: "t",
  code,
  name: code,
  description: "",
  scope: "tenant",
  system_protected: true,
  permissions: [],
  version: 1,
  ...overrides,
});
const permission = (code: string, scope: "tenant" | "platform" = "tenant") => {
  const parts = code.split(".");
  const action = parts.pop() ?? "";
  return { code, name: code, scope, resource: parts.join("_"), action, menu_code: "", sensitive: false };
};

const renderPage = async () => {
  render(
    <ThemeProvider>
      <ToastProvider>
        <RolesPage />
      </ToastProvider>
    </ThemeProvider>,
  );
  await screen.findByText("Viewer");
};
const rowOf = (name: string) => screen.getByText(name).closest("tr") as HTMLElement;

describe("RolesPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.denied.clear();
    await i18n.changeLanguage("en");
    mocks.roles.mockResolvedValue({
      items: [
        role("role_support", {
          name: "Support",
          description: "Answers tickets",
          system_protected: false,
          permissions: ["request_logs.read"],
        }),
        role("tenant_viewer", { permissions: ["request_logs.read"] }),
        role("tenant_channels", {
          permissions: ["auth_files.write", "auth_files.export", "system.config.read"],
        }),
        role("tenant_admin"),
      ],
    });
    mocks.permissions.mockResolvedValue({
      items: [
        permission("request_logs.read"),
        permission("auth_files.write"),
        permission("auth_files.export"),
        permission("system.config.read", "platform"),
      ],
    });
    mocks.users.mockResolvedValue({
      items: [
        {
          id: "u-1",
          username: "alice",
          display_name: "Alice",
          status: "active",
          role_ids: [],
          role_codes: [],
        },
      ],
    });
  });

  test("built-in roles come first and say what they are for", async () => {
    await renderPage();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Tenant Administrator"),
      expect.stringContaining("Channel Maintenance"),
      expect.stringContaining("Viewer"),
      expect.stringContaining("Support"),
    ]);
    expect(within(rowOf("Viewer")).getByText(/sees no credentials or request bodies/)).toBeInTheDocument();
    expect(within(rowOf("Support")).getByText("Answers tickets")).toBeInTheDocument();
    // 内部代号不给人看。
    expect(screen.queryByText("tenant_viewer")).not.toBeInTheDocument();
  });

  test("a built-in role can be handed out as it is; the administrator role cannot", async () => {
    mocks.replaceRoleUsers.mockResolvedValue(undefined);
    await renderPage();
    expect(
      within(rowOf("Tenant Administrator")).queryByRole("button", { name: "Assign members" }),
    ).not.toBeInTheDocument();
    await userEvent.click(within(rowOf("Viewer")).getByRole("button", { name: "Assign members" }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Alice/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save assignments" }));
    await waitFor(() =>
      expect(mocks.replaceRoleUsers).toHaveBeenCalledWith("r-tenant_viewer", ["u-1"], 1),
    );
  });

  test("copying a role carries over what the person may give and goes on to its permissions", async () => {
    mocks.denied.add("auth_files.export");
    mocks.createRole.mockImplementation(async (body: { name: string; permissions: string[] }) =>
      role("role_new", { ...body, id: "r-new", system_protected: false }),
    );
    await renderPage();
    await userEvent.click(
      within(rowOf("Channel Maintenance")).getByRole("button", { name: "Copy and adjust" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Copy and adjust" });
    expect(within(dialog).getByLabelText(/^Role name/)).toHaveValue("Channel Maintenance (copy)");
    expect(within(dialog).getByText(/do not hold yourself are left out/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Next: adjust permissions" }));
    // 平台权限和操作者自己没有的都不带：后端会整个拒绝。
    expect(mocks.createRole).toHaveBeenCalledWith({
      name: "Channel Maintenance (copy)",
      description: "",
      permissions: ["auth_files.write"],
    });
    expect(
      await screen.findByRole("dialog", { name: "Permissions for Channel Maintenance (copy)" }),
    ).toBeInTheDocument();
  });

  test("permissions with consequences say so where they are ticked", async () => {
    await renderPage();
    await userEvent.click(within(rowOf("Support")).getByRole("button", { name: "Edit permissions" }));
    const dialog = await screen.findByRole("dialog", { name: "Permissions for Support" });
    expect(within(dialog).getByText("Download account credentials")).toBeInTheDocument();
    expect(within(dialog).getByText(/whoever has the file can use the account elsewhere/)).toBeInTheDocument();
  });
});
