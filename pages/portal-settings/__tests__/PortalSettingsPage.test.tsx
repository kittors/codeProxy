import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { PortalSettingsPage } from "../PortalSettingsPage";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  status: vi.fn(),
  access: vi.fn(),
  auth: { current: { can: (_permission: string): boolean => true } },
}));

vi.mock("@app/providers/AuthProvider", () => ({ useOptionalAuth: () => mocks.auth.current }));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  configApi: { getConfig: mocks.getConfig },
  serviceStatusSettingsApi: { get: mocks.status, update: vi.fn() },
  portalAccessApi: { get: mocks.access, update: vi.fn() },
  quotaResetsApi: { get: async () => ({ provider: "codex", accounts: 0, waves: [], reading: false }) },
}));

const renderPage = () =>
  render(
    <ThemeProvider>
      <ToastProvider>
        <PortalSettingsPage />
      </ToastProvider>
    </ThemeProvider>,
  );

describe("PortalSettingsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.auth.current = { can: () => true };
    mocks.getConfig.mockResolvedValue({
      capabilities: { "service-status": true, "portal-access": true },
    });
    mocks.status.mockResolvedValue({ enabled: false, show_pools: false, notice: "" });
    mocks.access.mockResolvedValue({
      features: [{ id: "manage-keys", default: true, ready: true, exceptions: {} }],
      profiles: [],
      unbound_accounts: 1,
    });
  });

  test("shows the two addresses to hand out, each with who it is for", async () => {
    renderPage();
    expect(screen.getByText(`${window.location.origin}/manage/portal`)).toBeInTheDocument();
    expect(screen.getByText(`${window.location.origin}/manage/key`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy the User portal address" })).toBeInTheDocument();
    expect(await screen.findByRole("switch", { name: "Publish service status" })).toBeEnabled();
    expect(await screen.findByRole("switch", { name: "Manage their own keys" })).toBeEnabled();
  });

  test("a backend without the settings only gets the addresses, and no request", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: {} });
    renderPage();
    await waitFor(() => expect(mocks.getConfig).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(mocks.status).not.toHaveBeenCalled();
    expect(mocks.access).not.toHaveBeenCalled();
  });

  test("not being able to ask the backend is an error to retry, not an old backend", async () => {
    mocks.getConfig.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("switch", { name: "Publish service status" })).toBeInTheDocument();
  });

  test("somebody who may only read sees everything and can change nothing", async () => {
    mocks.auth.current = { can: (permission) => permission === "tenant_settings.read" };
    renderPage();
    await screen.findByRole("switch", { name: "Manage their own keys" });
    for (const item of screen.getAllByRole("switch")) expect(item).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });
});
