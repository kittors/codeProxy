import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import i18n from "@code-proxy/i18n";
import {
  normalizeEndUser,
  type ApiKeyEntry,
  type ApiKeyPermissionProfileList,
  type EndUser,
} from "@code-proxy/api-client";
import { EndUsersPage } from "../EndUsersPage";

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  listProfiles: vi.fn(
    async (): Promise<ApiKeyPermissionProfileList> => ({ items: [], capabilities: {} as never, portalFeatures: [] }),
  ),
  listKeyEntries: vi.fn(),
  deleteKeyEntry: vi.fn(),
  updateKeyEntry: vi.fn(),
  keyPortalAccess: vi.fn(),
}));

const denied = vi.hoisted(() => new Set<string>());

vi.mock("@app/providers/PermissionGate", () => ({
  PermissionGate: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@app/providers/AuthProvider", () => ({
  useAuth: () => ({ can: (permission: string) => !denied.has(permission) }),
  useOptionalAuth: () => ({ can: (permission: string) => !denied.has(permission) }),
}));

vi.mock("@features/api-key-restrictions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/api-key-restrictions")>()),
  useApiKeyPermissionOptions: () => ({
    availableModels: [],
    availableChannels: [],
    availableChannelGroups: [],
    channelRouteGroupsByName: {},
    fetchModelOptions: async () => [],
    loadModels: async () => [],
    refreshPermissionOptions: async () => undefined,
  }),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    apiKeyPermissionProfilesApi: {
      ...actual.apiKeyPermissionProfilesApi,
      listDetailed: mocks.listProfiles,
    },
    apiKeyEntriesApi: {
      ...actual.apiKeyEntriesApi,
      list: mocks.listKeyEntries,
      delete: mocks.deleteKeyEntry,
      update: mocks.updateKeyEntry,
    },
    apiKeyPortalAccessApi: { get: mocks.keyPortalAccess, update: vi.fn() },
    endUsersApi: {
      ...actual.endUsersApi,
      list: mocks.listUsers,
    },
  };
});

const SECRET_ALPHA = "sk-orphan-alpha-secret-998877";
const SECRET_BETA = "sk-orphan-beta-secret-445566";
const SECRET_OWNED = "sk-owned-secret-112233";

const baseUser: EndUser = normalizeEndUser({
  id: "user-1",
  tenant_id: "tenant-1",
  username: "alice",
  display_name: "Alice",
  status: "active",
  must_change_password: false,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
  version: 1,
});

const fullCaps = {
  accessPolicy: true,
  modelFallback: true,
  batchProfileBinding: true,
  createWithProfile: true,
  ownedKeyAdmin: true,
  accessFreezes: false,
  portalFeatures: false,
  billingRates: false,
  portalSubjects: false,
  quotaGrants: false,
  ownedKeyRates: false,
};

function makeEntries(): ApiKeyEntry[] {
  return [
    {
      id: "entry-orphan-1",
      name: "Legacy CI Key",
      key: SECRET_ALPHA,
      disabled: false,
      "created-at": "2026-08-01T10:00:00Z",
    },
    {
      id: "entry-orphan-2",
      name: "Disabled Import",
      key: SECRET_BETA,
      disabled: true,
      "created-at": "2026-09-12T04:15:00Z",
    },
    {
      id: "entry-owned",
      name: "Alice Key",
      key: SECRET_OWNED,
      end_user_id: "user-1",
      disabled: false,
      "created-at": "2026-10-01T00:00:00Z",
    },
    {
      id: "entry-tombstone",
      name: "Deleted Key",
      key: "sk-deleted-00001111",
      disabled: true,
      "created-at": "2026-05-01T00:00:00Z",
    },
  ];
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <EndUsersPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe("EndUsersPage unassigned API keys", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    denied.clear();
    window.localStorage.clear();
    await i18n.changeLanguage("zh-CN");
    mocks.listUsers.mockResolvedValue({ items: [baseUser], capabilities: fullCaps });
    mocks.listProfiles.mockResolvedValue({ items: [], capabilities: fullCaps, portalFeatures: [] });
    mocks.listKeyEntries.mockResolvedValue(makeEntries());
    mocks.deleteKeyEntry.mockResolvedValue({ status: "ok" });
  });

  test("hides unassigned view switcher when no unassigned keys exist", async () => {
    mocks.listKeyEntries.mockResolvedValue([
      {
        id: "entry-owned",
        name: "Alice Key",
        key: SECRET_OWNED,
        end_user_id: "user-1",
        disabled: false,
      },
      {
        id: "entry-tombstone",
        name: "Deleted Key",
        key: "sk-deleted-00001111",
        disabled: true,
      },
    ]);
    renderPage();
    await screen.findByText("Alice");

    expect(screen.queryByRole("radio", { name: /无归属 API Key/ })).not.toBeInTheDocument();
  });

  test("lists unassigned keys with masked value, status, timestamps and hides plaintext everywhere", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Alice");

    const tab = await screen.findByRole("radio", { name: /无归属 API Key/ });
    expect(tab).toHaveTextContent("2");
    await user.click(tab);

    const alphaRow = (await screen.findByText("Legacy CI Key")).closest("tr") as HTMLElement;
    const betaRow = screen.getByText("Disabled Import").closest("tr") as HTMLElement;

    expect(alphaRow).toHaveTextContent("sk-or");
    expect(alphaRow).toHaveTextContent("启用");
    expect(alphaRow).toHaveTextContent("2026");

    expect(betaRow).toHaveTextContent("sk-or");
    expect(betaRow).toHaveTextContent(/停用|禁用/);
    expect(screen.getByRole("columnheader", { name: "操作" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /最近使用|Last used/ })).not.toBeInTheDocument();
    expect(within(betaRow).queryByText("—")).not.toBeInTheDocument();

    expect(screen.queryByText("Alice Key")).not.toBeInTheDocument();
    expect(screen.queryByText("Deleted Key")).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(SECRET_ALPHA);
    expect(document.body.innerHTML).not.toContain(SECRET_BETA);
    expect(document.body.innerHTML).not.toContain(SECRET_OWNED);
  });

  test("deletes unassigned key with consequences modal and returns to accounts when last key removed", async () => {
    const user = userEvent.setup();
    mocks.listKeyEntries.mockResolvedValueOnce([makeEntries()[0]]).mockResolvedValueOnce([]);
    renderPage();
    await screen.findByText("Alice");

    await user.click(await screen.findByRole("radio", { name: /无归属 API Key/ }));
    const alphaRow = (await screen.findByText("Legacy CI Key")).closest("tr") as HTMLElement;
    await user.click(within(alphaRow).getByRole("button", { name: /删除/ }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/立即失效/);
    expect(dialog).toHaveTextContent(/无法恢复/);
    expect(dialog.innerHTML).not.toContain(SECRET_ALPHA);

    const deleteLogsCheckbox = within(dialog).getByRole("checkbox", { name: /同时删除.*日志/ });
    expect(deleteLogsCheckbox).toBeChecked();
    await user.click(deleteLogsCheckbox);
    expect(deleteLogsCheckbox).not.toBeChecked();

    await user.click(within(dialog).getByRole("button", { name: /确认删除|删除/ }));

    await waitFor(() => {
      expect(mocks.deleteKeyEntry).toHaveBeenCalledWith({
        id: "entry-orphan-1",
        deleteLogs: false,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole("radio", { name: /无归属 API Key/ })).not.toBeInTheDocument();
    });
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });

  test("removes deleted key from view even if the follow-up list refresh fails", async () => {
    const user = userEvent.setup();
    mocks.listKeyEntries
      .mockResolvedValueOnce([makeEntries()[0]])
      .mockRejectedValueOnce(new Error("network offline"));
    renderPage();
    await screen.findByText("Alice");

    await user.click(await screen.findByRole("radio", { name: /无归属 API Key/ }));
    const alphaRow = (await screen.findByText("Legacy CI Key")).closest("tr") as HTMLElement;
    await user.click(within(alphaRow).getByRole("button", { name: /删除/ }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /确认删除|删除/ }));

    await waitFor(() => {
      expect(mocks.deleteKeyEntry).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.queryByText("Legacy CI Key")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("radio", { name: /无归属 API Key/ })).not.toBeInTheDocument();
  });

  test("redacts plaintext key from error messages when deletion fails", async () => {
    const user = userEvent.setup();
    mocks.deleteKeyEntry.mockRejectedValue(
      new Error(`cannot delete key ${SECRET_ALPHA}: upstream refused`),
    );
    renderPage();
    await screen.findByText("Alice");

    await user.click(await screen.findByRole("radio", { name: /无归属 API Key/ }));
    const alphaRow = (await screen.findByText("Legacy CI Key")).closest("tr") as HTMLElement;
    await user.click(within(alphaRow).getByRole("button", { name: /删除/ }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /确认删除|删除/ }));

    await waitFor(() => {
      expect(screen.getByText(/upstream refused/)).toBeInTheDocument();
    });
    expect(document.body.textContent).not.toContain(SECRET_ALPHA);
    expect(document.body.innerHTML).not.toContain(SECRET_ALPHA);
  });

  test("a key of nobody gets a billing rate and portal settings of its own", async () => {
    const user = userEvent.setup();
    const caps = { ...fullCaps, billingRates: true, portalSubjects: true };
    mocks.listUsers.mockResolvedValue({ items: [baseUser], capabilities: caps });
    mocks.listProfiles.mockResolvedValue({ items: [], capabilities: caps, portalFeatures: [] });
    mocks.updateKeyEntry.mockResolvedValue({ status: "ok" });
    mocks.keyPortalAccess.mockResolvedValue({ features: [], profile_id: "", profile_name: "" });
    renderPage();
    await user.click(await screen.findByRole("radio", { name: /无归属 API Key/ }));
    const row = (await screen.findByText("Legacy CI Key")).closest("tr") as HTMLElement;

    await user.click(within(row).getByRole("button", { name: "Legacy CI Key 的计费倍率" }));
    let dialog = await screen.findByRole("dialog", { name: "Legacy CI Key 的计费倍率" });
    const rate = within(dialog).getByRole("textbox", { name: "所有模型的倍率" });
    await user.type(rate, "abc");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(within(dialog).getByText(/请填 0 到 1000 的数字/)).toBeInTheDocument();
    expect(mocks.updateKeyEntry).not.toHaveBeenCalled();
    await user.clear(rate);
    await user.type(rate, "0.6");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(mocks.updateKeyEntry).toHaveBeenCalledWith({
        id: "entry-orphan-1",
        value: { pricing: { rate: 0.6 } },
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(within(row).getByRole("button", { name: "Legacy CI Key 的门户设置" }));
    dialog = await screen.findByRole("dialog", { name: "Legacy CI Key 的门户设置" });
    expect(mocks.keyPortalAccess).toHaveBeenCalledWith("entry-orphan-1");
  });

  test("an older backend offers neither", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("radio", { name: /无归属 API Key/ }));
    await screen.findByText("Legacy CI Key");
    expect(screen.queryByRole("button", { name: /计费倍率|门户设置$/ })).toBeNull();
  });

  test("respects api_keys.read and api_keys.write permissions", async () => {
    denied.add("api_keys.read");
    const { unmount } = renderPage();
    await screen.findByText("Alice");
    expect(mocks.listKeyEntries).not.toHaveBeenCalled();
    expect(screen.queryByRole("radio", { name: /无归属 API Key/ })).not.toBeInTheDocument();
    unmount();

    denied.clear();
    denied.add("api_keys.write");
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("radio", { name: /无归属 API Key/ }));
    await screen.findByText("Legacy CI Key");
    expect(screen.queryByRole("button", { name: /删除/ })).not.toBeInTheDocument();
  });
});
