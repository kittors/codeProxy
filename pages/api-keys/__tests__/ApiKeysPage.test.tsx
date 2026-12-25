import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ApiKeysPage } from "../ApiKeysPage";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";

const state = vi.hoisted(() => ({
  entries: [] as any[],
  channelGroups: [] as any[],
  configYaml: "",
  permissionProfiles: [] as any[],
}));

const mocks = vi.hoisted(() => ({
  apiKeyEntriesList: vi.fn(async () => state.entries),
  apiKeyEntriesReplace: vi.fn(async (entries: any[]) => {
    state.entries = entries;
    return {};
  }),
  apiKeyEntriesUpdate: vi.fn(async ({ id, index, value }: any) => {
    const targetIndex =
      typeof index === "number"
        ? index
        : state.entries.findIndex((entry) => (id ? entry.id === id : false));
    if (targetIndex >= 0) {
      state.entries[targetIndex] = { ...state.entries[targetIndex], ...value };
    }
    return {};
  }),
  apiKeyEntriesDelete: vi.fn(async ({ id, index, key }: any) => {
    const deleteIndex =
      typeof index === "number"
        ? index
        : state.entries.findIndex((entry) => (id ? entry.id === id : entry.key === key));
    if (deleteIndex >= 0) {
      state.entries.splice(deleteIndex, 1);
    }
    return { logs_deleted: 0 };
  }),
  apiKeyEntriesResetDailySpending: vi.fn(async ({ id, key }: { id?: string; key?: string }) => {
    const entry = state.entries.find((item) => (id ? item.id === id : item.key === key));
    if (entry) {
      entry["daily-spending-used"] = 0;
      entry["daily-spending-remaining"] = entry["daily-spending-limit"] ?? 0;
      entry["daily-spending-reset-count"] = (entry["daily-spending-reset-count"] ?? 0) + 1;
    }
    return {
      status: "ok",
      id: entry?.id,
      key: entry?.key,
      "daily-spending-used": 0,
      "daily-spending-remaining": entry?.["daily-spending-limit"] ?? 0,
      "daily-spending-reset-count": entry?.["daily-spending-reset-count"] ?? 0,
    };
  }),
  apiKeyEntriesResetPeriodSpending: vi.fn(
    async ({ id, key, periods }: { id?: string; key?: string; periods: string[] }) => {
      const entry = state.entries.find((item) => (id ? item.id === id : item.key === key));
      if (entry) {
        entry["period-spending"] = (entry["period-spending"] ?? []).map((item: any) =>
          periods.includes(item.period) ? { ...item, used: 0, remaining: item.limit } : item,
        );
      }
      return { status: "ok" };
    },
  ),
  apiKeyEntriesListDailySpendingResetHistory: vi.fn(async () => ({
    items: [],
    total: 0,
  })),
  apiKeysList: vi.fn(async (): Promise<string[]> => []),
  endUserListKeys: vi.fn(async (userId: string) => ({
    items: state.entries
      .filter((entry) => entry.end_user_id === userId)
      .map((entry) => ({
        id: entry.id,
        tenant_id: "tenant-1",
        end_user_id: userId,
        key_masked: entry.key ? `${entry.key.slice(0, 5)}•••${entry.key.slice(-3)}` : "",
        name: entry.name,
        disabled: Boolean(entry.disabled),
        is_default: Boolean(entry.is_default),
        created_at: entry["created-at"],
        "daily-spending-limit": entry["daily-spending-limit"] ?? 0,
        "period-spending-limits": entry["period-spending-limits"] ?? {
          "5h": 0,
          day: 0,
          week: 0,
          month: 0,
        },
        "period-spending": entry["period-spending"] ?? [],
        "daily-spending-used": entry["daily-spending-used"] ?? 0,
        "lifetime-spending-used": entry["lifetime-spending-used"] ?? 0,
        "daily-spending-reset-count": entry["daily-spending-reset-count"] ?? 0,
      })),
  })),
  endUserCreateKey: vi.fn(
    async (
      userId: string,
      body: { name?: string; "period-spending-limits"?: Record<string, number> },
    ) => {
      const entry = {
        id: "owned-created",
        key: "sk-owned-created-secret",
        name: body.name ?? "",
        end_user_id: userId,
        disabled: false,
        is_default: state.entries.length === 0,
        "created-at": "2026-07-21T00:00:00Z",
        "period-spending-limits": body["period-spending-limits"] ?? {
          "5h": 0,
          day: 0,
          week: 0,
          month: 0,
        },
      };
      state.entries.push(entry);
      return { api_key: entry, plaintext_key: entry.key };
    },
  ),
  endUserUpdateKey: vi.fn(
    async (
      userId: string,
      keyId: string,
      body: { name?: string; "period-spending-limits"?: Record<string, number> },
    ) => {
      const entry = state.entries.find((item) => item.id === keyId && item.end_user_id === userId);
      if (entry)
        Object.assign(entry, {
          name: body.name ?? entry.name,
          "period-spending-limits":
            body["period-spending-limits"] ?? entry["period-spending-limits"],
          "daily-spending-limit":
            body["period-spending-limits"]?.day ?? entry["daily-spending-limit"],
        });
      return entry;
    },
  ),
  endUserResetKeyPeriodSpending: vi.fn(async () => ({ status: "ok" })),
  endUserListKeyDailySpendingResetHistory: vi.fn(async () => ({ items: [], total: 0 })),
  endUserRotateKey: vi.fn(async (userId: string, keyId: string) => {
    const entry = state.entries.find((item) => item.id === keyId && item.end_user_id === userId);
    if (!entry) throw new Error("not found");
    entry.key = "sk-owned-rotated-secret";
    return { api_key: entry, plaintext_key: entry.key };
  }),
  endUserDeleteKey: vi.fn(async (userId: string, keyId: string) => {
    state.entries = state.entries.filter(
      (item) => !(item.id === keyId && item.end_user_id === userId),
    );
  }),
  fetchConfigYaml: vi.fn(async () => state.configYaml),
  saveConfigYaml: vi.fn(async (content: string) => {
    state.configYaml = content;
    return {};
  }),
  apiClientPut: vi.fn(async (url: string, body: any) => {
    if (url === "/api-key-permission-profiles") {
      state.permissionProfiles = body;
    }
    return {};
  }),
  authFilesList: vi.fn(async () => ({ files: [] })),
  getGeminiKeys: vi.fn(async (): Promise<unknown[]> => []),
  getClaudeConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getCodexConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOllamaCloudConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getVertexConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOpenAIProviders: vi.fn(async (): Promise<unknown[]> => []),
  apiClientGet: vi.fn(async (url: string) => {
    if (url === "/api-key-permission-profiles") {
      return { "api-key-permission-profiles": state.permissionProfiles };
    }
    if (url === "/channel-groups") {
      return { items: state.channelGroups };
    }
    if (url.includes("allowed_channel_groups=pro")) {
      return { data: [{ id: "gpt-5.3-codex" }, { id: "gpt-5.4" }] };
    }
    if (url.includes("allowed_channel_groups=team-a")) {
      return { data: [{ id: "claude-sonnet-4-5" }] };
    }
    return { data: [{ id: "gpt-4.1" }] };
  }),
  // Loop protection of a key reads through its own endpoint module, not through the mocked
  // `apiClient` above. By default the backend has no such route, as for every other test here.
  loopGuardGetKey: vi.fn(async (_id: string): Promise<unknown> => null),
  loopGuardPutKey: vi.fn(async (_id: string, _body: unknown): Promise<unknown> => null),
  handleViewUsage: vi.fn(),
  fetchUsageLogs: vi.fn(),
}));

vi.mock("@code-proxy/api-client/endpoints/api-keys", () => ({
  apiKeysApi: {
    list: mocks.apiKeysList,
  },
  apiKeyEntriesApi: {
    list: mocks.apiKeyEntriesList,
    replace: mocks.apiKeyEntriesReplace,
    update: mocks.apiKeyEntriesUpdate,
    delete: mocks.apiKeyEntriesDelete,
    resetDailySpending: mocks.apiKeyEntriesResetDailySpending,
    resetPeriodSpending: mocks.apiKeyEntriesResetPeriodSpending,
    listDailySpendingResetHistory: mocks.apiKeyEntriesListDailySpendingResetHistory,
  },
}));

vi.mock("@code-proxy/api-client/endpoints/end-users", async (importOriginal) => ({
  // 归一化函数是纯函数，用真实实现；只替换会发请求的接口。
  normalizeEndUserAPIKey: (await importOriginal<typeof import("@code-proxy/api-client/endpoints/end-users")>())
    .normalizeEndUserAPIKey,
  endUsersApi: {
    listKeys: mocks.endUserListKeys,
    createKey: mocks.endUserCreateKey,
    updateKey: mocks.endUserUpdateKey,
    resetKeyPeriodSpending: mocks.endUserResetKeyPeriodSpending,
    listKeyDailySpendingResetHistory: mocks.endUserListKeyDailySpendingResetHistory,
    rotateKey: mocks.endUserRotateKey,
    deleteKey: mocks.endUserDeleteKey,
  },
}));

vi.mock("@code-proxy/api-client/endpoints/config-file", () => ({
  configFileApi: {
    fetchConfigYaml: mocks.fetchConfigYaml,
    saveConfigYaml: mocks.saveConfigYaml,
  },
}));

vi.mock("@code-proxy/api-client/endpoints/channel-groups", () => ({
  channelGroupsApi: {
    list: vi.fn(async () => state.channelGroups),
  },
}));

vi.mock("@code-proxy/api-client/endpoints/api-key-permission-profiles", async (importOriginal) => {
  const mod =
    await importOriginal<
      typeof import("@code-proxy/api-client/endpoints/api-key-permission-profiles")
    >();
  return {
    ...mod,
    apiKeyPermissionProfilesApi: {
      list: async () =>
        mod.normalizeApiKeyPermissionProfiles(
          (await mocks.apiClientGet("/api-key-permission-profiles"))[
            "api-key-permission-profiles"
          ] ?? [],
        ),
      replace: async (profiles: Array<Record<string, unknown>>) =>
        mocks.apiClientPut("/api-key-permission-profiles", profiles),
    },
  };
});

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    apiClient: {
      get: mocks.apiClientGet,
      put: mocks.apiClientPut,
    },
    loopGuardApi: {
      ...mod.loopGuardApi,
      getKey: mocks.loopGuardGetKey,
      putKey: mocks.loopGuardPutKey,
    },
    authFilesApi: {
      ...mod.authFilesApi,
      list: mocks.authFilesList,
    },
    providersApi: {
      ...mod.providersApi,
      getGeminiKeys: mocks.getGeminiKeys,
      getClaudeConfigs: mocks.getClaudeConfigs,
      getCodexConfigs: mocks.getCodexConfigs,
      getOllamaCloudConfigs: mocks.getOllamaCloudConfigs,
      getVertexConfigs: mocks.getVertexConfigs,
      getOpenAIProviders: mocks.getOpenAIProviders,
    },
  };
});

vi.mock("../hooks/useApiKeyUsageView", () => ({
  useApiKeyUsageView: () => ({
    usageViewKey: null,
    usageViewName: "",
    usageLoading: false,
    usageTotalCount: 0,
    usageSummary: {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      requestCount: 0,
      successRate: 0,
    },
    usageCurrentPage: 1,
    usagePageSize: 20,
    setUsagePageSize: vi.fn(),
    usageLastUpdatedText: "--",
    usageTimeRange: 7,
    setUsageTimeRange: vi.fn(),
    usageKeyQuery: "",
    setUsageKeyQuery: vi.fn(),
    usageChannelQuery: "",
    setUsageChannelQuery: vi.fn(),
    usageModelQuery: "",
    setUsageModelQuery: vi.fn(),
    usageStatusFilter: "",
    setUsageStatusFilter: vi.fn(),
    usageContentModalOpen: false,
    setUsageContentModalOpen: vi.fn(),
    usageContentModalLogId: null,
    usageContentModalTab: "request",
    usageErrorModalOpen: false,
    setUsageErrorModalOpen: vi.fn(),
    usageErrorModalLogId: null,
    usageErrorModalModel: "",
    usageLogColumns: [],
    usageRows: [],
    usageTotalPages: 1,
    usageKeyOptions: [],
    usageChannelOptions: [],
    usageModelOptions: [],
    usageStatusOptions: [],
    fetchUsageLogs: mocks.fetchUsageLogs,
    handleViewUsage: mocks.handleViewUsage,
    closeUsageModal: vi.fn(),
  }),
}));

vi.mock("@features/log-content-viewer", () => ({
  LogContentModal: () => null,
  ErrorDetailModal: () => null,
}));


async function openMoreActions(index = 0) {
  await userEvent.click(screen.getAllByRole("button", { name: "More actions" })[index]!);
}

describe("ApiKeysPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    window.localStorage.clear();
    state.entries = [
      {
        key: "sk-existing-1234567890",
        name: "Existing Key",
        "created-at": "2026-04-14T00:00:00.000Z",
      },
    ];
    state.channelGroups = [];
    state.configYaml = "";
    state.permissionProfiles = [];
    mocks.apiKeyEntriesList.mockClear();
    mocks.apiKeyEntriesReplace.mockClear();
    mocks.apiKeyEntriesUpdate.mockClear();
    mocks.apiKeyEntriesDelete.mockClear();
    mocks.apiKeysList.mockClear();
    mocks.endUserCreateKey.mockClear();
    mocks.endUserUpdateKey.mockClear();
    mocks.endUserRotateKey.mockClear();
    mocks.endUserDeleteKey.mockClear();
    mocks.apiKeyEntriesResetPeriodSpending.mockClear();
    mocks.endUserResetKeyPeriodSpending.mockClear();
    mocks.endUserListKeyDailySpendingResetHistory.mockClear();
    mocks.fetchConfigYaml.mockClear();
    mocks.saveConfigYaml.mockClear();
    mocks.apiClientPut.mockClear();
    mocks.authFilesList.mockClear();
    mocks.getGeminiKeys.mockClear();
    mocks.getClaudeConfigs.mockClear();
    mocks.getCodexConfigs.mockClear();
    mocks.getVertexConfigs.mockClear();
    mocks.getOpenAIProviders.mockClear();
    mocks.apiClientGet.mockClear();
    mocks.loopGuardGetKey.mockClear();
    mocks.loopGuardPutKey.mockClear();
  });

  test("creates, edits, and deletes API key entries", async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Existing Key")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /new key/i }));
    await userEvent.type(screen.getAllByPlaceholderText(/team-a/i).at(-1)!, "New Key");
    await userEvent.click(screen.getByRole("button", { name: /^Create$/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesReplace).toHaveBeenCalled();
    });
    expect(await screen.findByText("New Key")).toBeInTheDocument();

    await openMoreActions(1);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const nameInput = screen.getAllByPlaceholderText(/team-a/i).at(-1)!;
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Renamed Key");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesUpdate).toHaveBeenCalled();
    });

    await openMoreActions(1);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await userEvent.click(screen.getByRole("button", { name: /confirm delete/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesDelete).toHaveBeenCalled();
    });
    expect(screen.queryByText("Renamed Key")).not.toBeInTheDocument();
  });

  test("allows manually entering an API key when creating an entry", async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Existing Key")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /new key/i }));
    await userEvent.type(screen.getAllByPlaceholderText(/team-a/i).at(-1)!, "Manual Key");

    const keyInput = screen.getByPlaceholderText(/enter api key/i);
    await userEvent.clear(keyInput);
    await userEvent.type(keyInput, "sk-team-a-manual-key");

    await userEvent.click(screen.getByRole("button", { name: /^Create$/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesReplace).toHaveBeenCalled();
    });
    expect(mocks.apiKeyEntriesReplace).toHaveBeenLastCalledWith([
      expect.objectContaining({ key: "sk-existing-1234567890" }),
      expect.objectContaining({ key: "sk-team-a-manual-key", name: "Manual Key" }),
    ]);
  });

  test("allows changing an existing API key value", async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Existing Key")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));

    const keyInput = screen.getByDisplayValue("sk-existing-1234567890");
    await userEvent.clear(keyInput);
    await userEvent.type(keyInput, "sk-restored-same-downstream-key");

    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesUpdate).toHaveBeenCalled();
    });
    expect(mocks.apiKeyEntriesUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        index: 0,
        value: expect.objectContaining({
          key: "sk-restored-same-downstream-key",
          name: "Existing Key",
        }),
      }),
    );
  });

  test("uses owner-scoped period reset and reset history in the owned-key embed", async () => {
    state.entries = [
      {
        id: "owned-key-week-only",
        key: "sk-owned-week-only",
        name: "Week-only Owned Key",
        end_user_id: "end-user-1",
        disabled: false,
        is_default: true,
        "created-at": "2026-07-21T00:00:00Z",
        "daily-spending-limit": 0,
        "period-spending-limits": { "5h": 0, day: 0, week: 300, month: 0 },
        "period-spending": [{ period: "week", limit: 300, used: 20, remaining: 280 }],
        "daily-spending-used": 20,
        "daily-spending-reset-count": 2,
      },
    ];

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage
              endUserId="end-user-1"
              accountPeriodSpendingLimits={{ "5h": 100, day: 300, week: 800, month: 4000 }}
              embed
            />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Week-only Owned Key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View reset history" }));
    await waitFor(() => {
      expect(mocks.endUserListKeyDailySpendingResetHistory).toHaveBeenCalledWith(
        "end-user-1",
        "owned-key-week-only",
        200,
      );
    });
    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    // 编辑是行内第一个操作，重置额度在更多菜单里。
    expect(screen.getByRole("button", { name: "Edit Key quota" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reset this Key quota" }));
    const resetDialog = await screen.findByRole("dialog", { name: "Reset Key quota" });
    expect(resetDialog).toHaveTextContent(/only this Key's current Week usage/i);
    await userEvent.click(within(resetDialog).getByRole("button", { name: "Reset quota" }));

    await waitFor(() => {
      expect(mocks.endUserResetKeyPeriodSpending).toHaveBeenCalledWith(
        "end-user-1",
        "owned-key-week-only",
        ["week"],
      );
    });
    expect(mocks.apiKeyEntriesResetPeriodSpending).not.toHaveBeenCalled();
  });

  test("keeps owner-scoped period reset on the endUserId query path", async () => {
    state.entries = [
      {
        id: "owned-query-key",
        key: "sk-owned-query",
        name: "Query Owned Key",
        end_user_id: "end-user-1",
        disabled: false,
        is_default: true,
        "created-at": "2026-07-21T00:00:00Z",
        "period-spending-limits": { "5h": 50, day: 0, week: 0, month: 0 },
        "period-spending": [{ period: "5h", limit: 50, used: 10, remaining: 40 }],
      },
    ];

    render(
      <MemoryRouter initialEntries={["/access/api-keys?endUserId=end-user-1"]}>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Query Owned Key")).toBeInTheDocument();
    expect(mocks.endUserListKeys).toHaveBeenCalledWith("end-user-1");
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reset this Key quota" }));
    const dialog = await screen.findByRole("dialog", { name: "Reset Key quota" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Reset quota" }));

    await waitFor(() => {
      expect(mocks.endUserResetKeyPeriodSpending).toHaveBeenCalledWith(
        "end-user-1",
        "owned-query-key",
        ["5h"],
      );
    });
    expect(mocks.apiKeyEntriesResetPeriodSpending).not.toHaveBeenCalled();
  });

  // 门户账号下的 Key 表读取失败时在表格里给「重试」；这一支提前返回，重试成功后必须清掉出错态。
  test("an owner-scoped retry after a failed load shows the keys instead of the error", async () => {
    state.entries = [
      {
        id: "owned-retry-key",
        key: "sk-owned-retry",
        name: "Retry Owned Key",
        end_user_id: "end-user-1",
        disabled: false,
        is_default: true,
        "created-at": "2026-07-21T00:00:00Z",
      },
    ];
    // 挂载时可能读不止一次，所以用开关控制「失败中」，而不是只让第一次失败。
    const listKeys = mocks.endUserListKeys.getMockImplementation();
    let failing = true;
    mocks.endUserListKeys.mockImplementation(async (userId: string) => {
      if (failing) throw new Error("owner keys unavailable");
      return listKeys!(userId);
    });
    try {
      render(
        <MemoryRouter initialEntries={["/access/api-keys?endUserId=end-user-1"]}>
          <ThemeProvider>
            <ToastProvider>
              <ApiKeysPage />
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>,
      );

      expect(await screen.findByText("Couldn't load the data")).toBeInTheDocument();
      failing = false;
      await userEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(await screen.findByText("Retry Owned Key")).toBeInTheDocument();
      expect(screen.queryByText("Couldn't load the data")).not.toBeInTheDocument();
    } finally {
      if (listKeys) mocks.endUserListKeys.mockImplementation(listKeys);
    }
  });

  test("uses owner-scoped rename and explicit rotation for an end-user key", async () => {
    state.entries = [
      {
        id: "owned-key-1",
        key: "sk-owned-original-secret",
        name: "Owned Key",
        end_user_id: "end-user-1",
        disabled: false,
        is_default: true,
        "created-at": "2026-07-21T00:00:00Z",
        "daily-spending-limit": 100,
        "period-spending-limits": { "5h": 50, day: 100, week: 300, month: 1000 },
        "period-spending": [{ period: "day", limit: 100, used: 20, remaining: 80 }],
        "daily-spending-used": 20,
        "lifetime-spending-used": 300.12,
        "daily-spending-reset-count": 2,
      },
    ];

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage
              endUserId="end-user-1"
              accountPeriodSpendingLimits={{ "5h": 100, day: 300, week: 800, month: 4000 }}
              embed
            />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Owned Key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit Key quota" }));

    const editDialog = await screen.findByRole("dialog");
    expect(
      within(editDialog).queryByDisplayValue("sk-owned-original-secret"),
    ).not.toBeInTheDocument();
    expect(
      within(editDialog).queryByRole("button", { name: /refresh key/i }),
    ).not.toBeInTheDocument();
    expect(editDialog).toHaveTextContent(/Key sub-quota/i);
    expect(editDialog).toHaveTextContent(/Account limit \$300/i);

    const nameInput = within(editDialog).getByPlaceholderText(/team-a/i);
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Renamed Owned Key");
    await userEvent.click(within(editDialog).getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(mocks.endUserUpdateKey).toHaveBeenCalledWith(
        "end-user-1",
        "owned-key-1",
        expect.objectContaining({
          name: "Renamed Owned Key",
          "period-spending-limits": { "5h": 50, day: 100, week: 300, month: 1000 },
        }),
      );
    });
    expect(mocks.apiKeyEntriesUpdate).not.toHaveBeenCalled();
    expect(await screen.findByText("Renamed Owned Key")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // 轮换会让旧密钥立即失效，放在更多菜单里。
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /rotate key/i }));
    const rotateDialog = await screen.findByRole("dialog");
    expect(rotateDialog).toHaveTextContent(/old key becomes invalid immediately/i);
    await userEvent.click(within(rotateDialog).getByRole("button", { name: /rotate key/i }));

    await waitFor(() => {
      expect(mocks.endUserRotateKey).toHaveBeenCalledWith("end-user-1", "owned-key-1");
    });
    expect(await screen.findByText("sk-owned-rotated-secret")).toBeInTheDocument();
    expect(state.entries[0]?.key).toBe("sk-owned-rotated-secret");
  });

  test("keeps permissions out of the edit modal and preserves them while saving basics", async () => {
    state.entries = [
      {
        key: "sk-existing-1234567890",
        name: "Pinned Key",
        "allowed-channels": ["Kimi渠道"],
        "allowed-channel-groups": ["kimi-pool"],
        "allowed-models": ["kimi-k2"],
        "spending-limit": 7.5,
        "created-at": "2026-04-14T00:00:00.000Z",
      },
    ];

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Pinned Key")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));

    expect(screen.queryByText(/Allowed channel groups/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Allowed channels/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Allowed models/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Daily request limit/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/System prompt/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: /exact channel override/i })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesUpdate).toHaveBeenCalled();
    });

    expect(mocks.apiKeyEntriesUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({
          name: "Pinned Key",
          "allowed-channels": ["Kimi渠道"],
          "allowed-channel-groups": ["kimi-pool"],
          "allowed-models": ["kimi-k2"],
          "spending-limit": 7.5,
        }),
      }),
    );
  });

  test("applies the selected permission config when creating an API key", async () => {
    state.permissionProfiles = [
      {
        id: "standard",
        name: "Standard",
        "daily-limit": 15000,
        "total-quota": 0,
        "daily-spending-limit": 150,
        "concurrency-limit": 0,
        "rpm-limit": 0,
        "tpm-limit": 0,
        "allowed-channel-groups": ["pro"],
        "allowed-channels": [],
        "allowed-models": ["gpt-5.4"],
        "system-prompt": "Use the standard workspace prompt.",
      },
    ];

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Existing Key")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /new key/i }));
    await userEvent.type(screen.getAllByPlaceholderText(/team-a/i).at(-1)!, "Profile Key");

    const profileSelect = screen.getByRole("combobox", { name: /permission config/i });
    await userEvent.click(profileSelect);
    await userEvent.click(await screen.findByRole("option", { name: /standard/i }));

    expect(screen.queryByText(/Daily request limit/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/System prompt/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: /daily spending limit/i })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /^Create$/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesReplace).toHaveBeenCalled();
    });

    expect(mocks.apiKeyEntriesReplace).toHaveBeenLastCalledWith([
      expect.objectContaining({ name: "Existing Key" }),
      expect.objectContaining({
        name: "Profile Key",
        "permission-profile-id": "standard",
        "daily-limit": 15000,
        "total-quota": 0,
        "daily-spending-limit": 150,
        "concurrency-limit": 0,
        "rpm-limit": 0,
        "tpm-limit": 0,
        "allowed-channel-groups": ["pro"],
        "allowed-channels": [],
        "allowed-models": ["gpt-5.4"],
        "system-prompt": "Use the standard workspace prompt.",
      }),
    ]);
    expect(mocks.fetchConfigYaml).not.toHaveBeenCalled();
    expect(mocks.saveConfigYaml).not.toHaveBeenCalled();
  });

  test("shows operation column icon tooltips without relying on the app-level tooltip listener", async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Existing Key")).toBeInTheDocument();

    await userEvent.hover(screen.getByRole("button", { name: /copy key/i }));

    expect(screen.getByRole("tooltip")).toHaveTextContent(/copy key/i);
  });

  test("selects API keys and deletes them in batch", async () => {
    state.entries = [
      {
        id: "key-1",
        key: "sk-existing-1234567890",
        name: "Existing Key",
        "created-at": "2026-04-14T00:00:00.000Z",
      },
      {
        id: "key-2",
        key: "sk-second-1234567890",
        name: "Second Key",
        "created-at": "2026-04-15T00:00:00.000Z",
      },
    ];

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Existing Key")).toBeInTheDocument();
    expect(screen.getByText("Second Key")).toBeInTheDocument();

    // 勾选列是表格自己的：每行一个「Select row」，勾选后表头换成选择条，批量删除在选择条上。
    const [first, second] = screen.getAllByRole("checkbox", { name: "Select row" });
    await userEvent.click(first);
    await userEvent.click(second);

    // 「2 selected」也会出现在读屏播报区里：只看选择条上的那一处。
    const selectionBar = document.querySelector<HTMLElement>("[data-grid-selection-bar]");
    expect(selectionBar).not.toBeNull();
    expect(selectionBar?.querySelector('[data-flow-text="2 selected"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clear selection/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /batch delete/i }));
    await userEvent.click(screen.getByRole("button", { name: /confirm delete/i }));

    await waitFor(() => {
      expect(mocks.apiKeyEntriesDelete).toHaveBeenCalledTimes(2);
    });
    expect(mocks.apiKeyEntriesDelete).toHaveBeenNthCalledWith(1, {
      id: "key-1",
      key: undefined,
    });
    expect(mocks.apiKeyEntriesDelete).toHaveBeenNthCalledWith(2, {
      id: "key-2",
      key: undefined,
    });
    expect(screen.queryByText("Existing Key")).not.toBeInTheDocument();
    expect(screen.queryByText("Second Key")).not.toBeInTheDocument();
  });

  test("falls back to execCommand when async clipboard copy is blocked", async () => {
    const originalClipboard = navigator.clipboard;
    const originalExecCommand = document.execCommand;
    const writeText = vi.fn(async () => {
      throw new Error("clipboard blocked");
    });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommand,
    });

    try {
      render(
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <ApiKeysPage />
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>,
      );

      expect(await screen.findByText("Existing Key")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: /copy key/i }));

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledWith("sk-existing-1234567890");
        expect(execCommand).toHaveBeenCalledWith("copy");
      });
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        value: originalExecCommand,
      });
    }
  });

  test("resets a configured period and refreshes the list", async () => {
    state.entries = [
      {
        id: "id-reset",
        key: "sk-reset-1",
        name: "Reset Me",
        "daily-spending-limit": 100,
        "daily-spending-used": 20,
        "daily-spending-remaining": 80,
        "created-at": "2026-04-14T00:00:00.000Z",
      },
    ];

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Reset Me")).toBeInTheDocument();
    await openMoreActions();
    await userEvent.click(await screen.findByRole("menuitem", { name: "Reset this Key quota" }));
    const dialog = await screen.findByRole("dialog", { name: "Reset Key quota" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Reset quota" }));
    await waitFor(() => {
      expect(mocks.apiKeyEntriesResetPeriodSpending).toHaveBeenCalledWith({
        id: "id-reset",
        periods: ["day"],
      });
    });
    await waitFor(() => {
      expect(mocks.apiKeyEntriesList).toHaveBeenCalledTimes(2);
    });
  });

  test("an end-user key's edit dialog carries that key's loop protection, saved before the key", async () => {
    state.entries = [
      {
        id: "owned-key-1",
        key: "sk-owned-original-secret",
        name: "Owned Key",
        end_user_id: "end-user-1",
        disabled: false,
        is_default: true,
        "created-at": "2026-07-21T00:00:00Z",
        "period-spending-limits": { "5h": 0, day: 0, week: 0, month: 0 },
      },
    ];
    const keyView = (replyEnabled: boolean | null) => ({
      key_id: "owned-key-1",
      reply: { enabled: replyEnabled, window: 0, max_distinct: 0 },
      tool: { enabled: null, repeats: 0 },
      tenant: {
        reply: { enabled: false, window: 0, max_distinct: 0 },
        tool: { enabled: false, repeats: 0 },
      },
      effective: {
        reply: { enabled: false, source: "", window: 0, max_distinct: 0 },
        tool: { enabled: false, source: "", repeats: 0 },
      },
      persistent: true,
      updated_at: "",
      defaults: { reply_window: 256, reply_max_distinct: 24, tool_repeats: 8 },
      bounds: {
        min_reply_window: 64,
        max_reply_window: 2048,
        min_reply_distinct: 2,
        reply_distinct_window_share: 4,
        min_tool_repeats: 3,
        max_tool_repeats: 32,
      },
    });
    const order: string[] = [];
    mocks.loopGuardGetKey.mockResolvedValue(keyView(null));
    mocks.loopGuardPutKey.mockImplementation(async () => {
      order.push("override");
      return keyView(false);
    });
    const fallbackUpdate = mocks.endUserUpdateKey.getMockImplementation()!;
    mocks.endUserUpdateKey.mockImplementation(async (...args: Parameters<typeof fallbackUpdate>) => {
      order.push("key");
      return fallbackUpdate(...args);
    });

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <ApiKeysPage
              endUserId="end-user-1"
              accountPeriodSpendingLimits={{ "5h": 100, day: 300, week: 800, month: 4000 }}
              embed
            />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Owned Key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit Key quota" }));
    const editDialog = await screen.findByRole("dialog");
    // The section is for the key being edited, not for some other entry.
    expect(
      await within(editDialog).findByRole("heading", { name: "Loop protection" }),
    ).toBeInTheDocument();
    expect(mocks.loopGuardGetKey).toHaveBeenCalledWith("owned-key-1");

    await userEvent.click(
      within(editDialog).getByRole("combobox", { name: "Stop repeating replies" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Off for this key" }));
    await userEvent.click(within(editDialog).getByRole("button", { name: /save/i }));

    await waitFor(() => expect(mocks.endUserUpdateKey).toHaveBeenCalledTimes(1));
    expect(order).toEqual(["override", "key"]);
    expect(mocks.loopGuardPutKey).toHaveBeenCalledWith("owned-key-1", {
      reply: { enabled: false },
      tool: { enabled: null },
    });
  });
});
