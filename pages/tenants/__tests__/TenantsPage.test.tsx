import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { TenantIdentity } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ToastProvider } from "@code-proxy/ui";
import { TenantsPage } from "../TenantsPage";

const mocks = vi.hoisted(() => ({
  tenants: vi.fn(),
  createTenant: vi.fn(),
  renameTenantAdmin: vi.fn(),
  setTenantAdminPassword: vi.fn(),
  platformAdmin: true,
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return { ...actual, identityApi: { ...actual.identityApi, ...mocks } };
});
vi.mock("@app/providers/AuthProvider", () => ({
  useAuth: () => ({
    state: { principal: { platform_admin: mocks.platformAdmin } },
    can: () => true,
  }),
}));
vi.mock("@app/providers/PermissionGate", () => ({
  PermissionGate: ({ children }: { children: React.ReactNode }) => children,
}));

const tenant = (overrides: Partial<TenantIdentity> = {}): TenantIdentity => ({
  id: "t-acme",
  slug: "tenant-acme",
  name: "Acme Team",
  type: "standard",
  status: "active",
  effective_status: "active",
  expires_at: "2030-01-01T00:00:00Z",
  description: "",
  version: 1,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-02T00:00:00Z",
  admins: [
    {
      id: "u-1",
      username: "acme-admin",
      display_name: "Acme Admin",
      status: "active",
      must_change_password: false,
      last_login_at: null,
      version: 4,
    },
  ],
  ...overrides,
});

const open = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <TenantsPage />
      </ToastProvider>
    </MemoryRouter>,
  );

describe("TenantsPage administrators", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.platformAdmin = true;
    mocks.tenants.mockResolvedValue({ items: [tenant()] });
    await i18n.changeLanguage("en");
  });

  test("names the administrator in the list and hands over a generated password once", async () => {
    mocks.setTenantAdminPassword.mockResolvedValue({ generated_password: "Generated-9!" });
    open();
    expect(await screen.findByText("acme-admin")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Administrators" }));
    const admins = await screen.findByRole("dialog", { name: "Administrators of Acme Team" });
    expect(within(admins).getByText(/Never signed in/)).toBeInTheDocument();
    await userEvent.click(within(admins).getByRole("button", { name: "Set password" }));

    const form = await screen.findByRole("dialog", { name: "Set password" });
    await userEvent.click(within(form).getByRole("button", { name: "Save password" }));
    expect(mocks.setTenantAdminPassword).toHaveBeenCalledWith("t-acme", "u-1", {
      password: "",
      must_change_password: true,
    });
    const handover = await screen.findByRole("dialog", { name: /Hand these to the administrator/ });
    expect(handover).toHaveTextContent("acme-admin");
    expect(handover).toHaveTextContent("Generated-9!");
    expect(handover).toHaveTextContent("/login");
  });

  test("a password typed by hand is handed over as typed, and can be kept", async () => {
    mocks.setTenantAdminPassword.mockResolvedValue({ generated_password: "" });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Administrators" }));
    await userEvent.click(await screen.findByRole("button", { name: "Set password" }));
    const form = await screen.findByRole("dialog", { name: "Set password" });
    await userEvent.click(within(form).getByRole("radio", { name: /^Set manually/ }));
    await userEvent.type(within(form).getByLabelText(/^New password/, { selector: "input" }), "Chosen-Password-1!");
    await userEvent.click(within(form).getByRole("checkbox", { name: /Require a new password/ }));
    await userEvent.click(within(form).getByRole("button", { name: "Save password" }));
    expect(mocks.setTenantAdminPassword).toHaveBeenCalledWith("t-acme", "u-1", {
      password: "Chosen-Password-1!",
      must_change_password: false,
    });
    expect(
      await screen.findByRole("dialog", { name: /Hand these to the administrator/ }),
    ).toHaveTextContent("Chosen-Password-1!");
  });

  test("renames the administrator with the version it read", async () => {
    mocks.renameTenantAdmin.mockResolvedValue({});
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Administrators" }));
    await userEvent.click(await screen.findByRole("button", { name: "Rename" }));
    const username = await screen.findByLabelText(/^Username/);
    await userEvent.clear(username);
    await userEvent.type(username, "acme-owner");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mocks.renameTenantAdmin).toHaveBeenCalledWith("t-acme", "u-1", {
        username: "acme-owner",
        version: 4,
      }),
    );
  });

  test("an older backend that names no administrators shows neither column nor action", async () => {
    mocks.tenants.mockResolvedValue({ items: [tenant({ admins: undefined })] });
    open();
    expect(await screen.findByText("Acme Team")).toBeInTheDocument();
    expect(screen.queryByText("Admin username")).toBeNull();
    expect(screen.queryByRole("button", { name: "Administrators" })).toBeNull();
  });

  test("only a platform administrator is offered the accounts", async () => {
    mocks.platformAdmin = false;
    open();
    expect(await screen.findByText("acme-admin")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Administrators" })).toBeNull();
  });
});
