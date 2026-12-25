import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { apiClient } from "@code-proxy/api-client";
import { ChannelGroupsPage } from "@pages/channel-groups/ChannelGroupsPage";
import { invalidateConfiguredModelAvailability } from "@features/model-availability";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";

const toastMocks = vi.hoisted(() => ({
  info: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
}));

// 页面顺带读 GET /config 的能力声明（池容量卡的门控）。这里的用例都不关心它：什么能力都没声明，
// 卡片不出现、也不会发池容量请求。
const capabilityMocks = vi.hoisted(() => ({
  getConfig: vi.fn(async (): Promise<Record<string, unknown>> => ({})),
}));

// Signed-in admin for the simulator's permission checks; null renders the page without an
// AuthProvider, which is how every other test here sees it.
const authMocks = vi.hoisted(() => ({
  current: null as null | { can: (permission: string) => boolean },
}));

vi.mock("@app/providers/AuthProvider", () => ({
  useOptionalAuth: () => authMocks.current,
}));

vi.mock("@code-proxy/api-client/endpoints/api-keys", () => ({
  apiKeyEntriesApi: { list: async () => [] },
}));

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function extractList(payload: unknown, key: string): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const value = record[key] ?? record.items ?? record.data;
  return Array.isArray(value) ? value : [];
}

async function normalizeProviderConfigs(path: string, key: string) {
  const payload = await apiMocks.get(path);
  return extractList(payload, key).map((entry) => {
    const item = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    return {
      apiKey: String(item["api-key"] ?? item.apiKey ?? ""),
      name: typeof item.name === "string" ? item.name : undefined,
      prefix: typeof item.prefix === "string" ? item.prefix : undefined,
      models: Array.isArray(item.models) ? item.models : [],
      excludedModels: Array.isArray(item["excluded-models"])
        ? item["excluded-models"]
        : Array.isArray(item.excludedModels)
          ? item.excludedModels
          : [],
    };
  });
}

// 提示条走 @code-proxy/ui 自己的 toast 仓库（ToastProvider.notify 也调用它）；
// 只替换 toast 本身，订阅接口保留原实现，Toaster 照常挂载。
vi.mock("@code-proxy/ui/feedback/toastStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/ui/feedback/toastStore")>()),
  toast: {
    info: toastMocks.info,
    success: toastMocks.success,
    warning: toastMocks.warning,
    error: toastMocks.error,
  },
}));

vi.mock("@code-proxy/api-client", () => ({
  apiClient: {
    get: apiMocks.get,
    put: apiMocks.put,
  },
  configApi: { getConfig: capabilityMocks.getConfig },
  readConfigCapabilities: () => ({
    payloadRulesDryRun: false,
    alerts: false,
    poolCapacity: false,
    privacyMasking: false,
    nodeMetrics: false,
  }),
  authFilesApi: {
    list: () => apiMocks.get("/auth-files"),
    getModelsForAuthFile: async (name: string) => {
      const payload = await apiMocks.get("/auth-files/models", { params: { name } });
      const record =
        payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      return {
        models: Array.isArray(record.models) ? record.models : [],
        source:
          typeof record.source === "string" ? String(record.source) : "registry",
      };
    },
    getModelDefinitions: async (channel: string) => {
      const normalizedChannel = String(channel ?? "")
        .trim()
        .toLowerCase();
      const payload = await apiMocks.get(
        `/model-definitions/${encodeURIComponent(normalizedChannel)}`,
      );
      const record =
        payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      return Array.isArray(record.models) ? record.models : [];
    },
  },
  providersApi: {
    getGeminiKeys: () => normalizeProviderConfigs("/gemini-api-key", "gemini-api-key"),
    getClaudeConfigs: () => normalizeProviderConfigs("/claude-api-key", "claude-api-key"),
    getCodexConfigs: () => normalizeProviderConfigs("/codex-api-key", "codex-api-key"),
    getOpenCodeGoConfigs: () =>
      normalizeProviderConfigs("/opencode-go-api-key", "opencode-go-api-key"),
    getOllamaCloudConfigs: () =>
      normalizeProviderConfigs("/ollama-cloud-api-key", "ollama-cloud-api-key"),
    getVertexConfigs: () => normalizeProviderConfigs("/vertex-api-key", "vertex-api-key"),
    getOpenAIProviders: async () => {
      const payload = await apiMocks.get("/openai-compatibility");
      return extractList(payload, "openai-compatibility").map((entry) => {
        const item = entry as Record<string, unknown>;
        return {
          name: String(item.name ?? ""),
          prefix: typeof item.prefix === "string" ? item.prefix : undefined,
          models: Array.isArray(item.models) ? item.models : [],
          apiKeyEntries: Array.isArray(item["api-key-entries"])
            ? item["api-key-entries"]
            : Array.isArray(item.apiKeyEntries)
              ? item.apiKeyEntries
              : [],
        };
      });
    },
  },
  modelsApi: {
    getAuthGroupModelOwnerMappingMap: async (options?: { signal?: AbortSignal }) => {
      const payload = await apiMocks.get("/auth-group-model-owner-mappings", options);
      const record =
        payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      const items = Array.isArray(record.items) ? record.items : [];
      return Object.fromEntries(
        items
          .map((entry) => {
            if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
            const row = entry as Record<string, unknown>;
            const authGroup = String(row.auth_group ?? "")
              .trim()
              .toLowerCase();
            const owner = String(row.owner ?? "")
              .trim()
              .toLowerCase();
            return authGroup && owner ? ([authGroup, owner] as const) : null;
          })
          .filter(Boolean) as Array<readonly [string, string]>,
      );
    },
  },
}));

vi.mock("@code-proxy/api-client/endpoints/routing-config", async (importOriginal) => ({
  // Keep the real capability reader: the page must interpret the response itself.
  ...(await importOriginal<typeof import("@code-proxy/api-client/endpoints/routing-config")>()),
  routingConfigApi: {
    get: (options?: { signal?: AbortSignal }) => apiMocks.get("/routing-config", options),
    update: (payload: unknown) => apiMocks.put("/routing-config", payload),
  },
}));

vi.mock("@code-proxy/api-client/endpoints/channel-groups", () => ({
  channelGroupsApi: {
    list: async (options?: { signal?: AbortSignal }) => {
      const payload = await apiMocks.get("/channel-groups", options);
      const record =
        payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      const items = Array.isArray(record.items) ? record.items : [];
      return items
        .map((entry) => {
          if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
          const item = entry as Record<string, unknown>;
          const name = typeof item.name === "string" ? item.name.trim() : "";
          if (!name) return null;
          return {
            name,
            channels: Array.isArray(item.channels)
              ? item.channels.map((channel) => String(channel ?? "").trim()).filter(Boolean)
              : [],
            "follow-upstream-models": item["follow-upstream-models"] === true,
            "discovered-models": Array.isArray(item["discovered-models"])
              ? item["discovered-models"]
              : [],
            channelDetails: Array.isArray(item["channel-details"])
              ? item["channel-details"]
                  .map((detail) => {
                    if (!detail || typeof detail !== "object" || Array.isArray(detail)) {
                      return null;
                    }
                    const row = detail as Record<string, unknown>;
                    const detailName = typeof row.name === "string" ? row.name.trim() : "";
                    if (!detailName) return null;
                    return {
                      name: detailName,
                      source: typeof row.source === "string" ? row.source : undefined,
                      default_tags: Array.isArray(row.default_tags) ? row.default_tags : [],
                      custom_tags: Array.isArray(row.custom_tags) ? row.custom_tags : [],
                      hidden_default_tags: Array.isArray(row.hidden_default_tags)
                        ? row.hidden_default_tags
                        : [],
                      display_tags: Array.isArray(row.display_tags) ? row.display_tags : [],
                    };
                  })
                  .filter(Boolean)
              : [],
          };
        })
        .filter(Boolean);
    },
  },
}));

const mockedApiGet = vi.mocked(apiClient.get);
const mockedApiPut = vi.mocked(apiClient.put);

function renderPage() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <ChannelGroupsPage />
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe("ChannelGroupsPage", () => {
  test("a failed first load offers a retry, never an empty editor that could overwrite the config", async () => {
    const user = userEvent.setup();
    const answer = mockedApiGet.getMockImplementation();
    mockedApiGet.mockImplementation((path: string, options?: unknown) =>
      path === "/routing-config"
        ? Promise.reject(new Error("upstream timed out"))
        : (answer?.(path, options as never) ?? Promise.resolve({})),
    );
    renderPage();

    const add = screen.getByRole("button", { name: i18n.t("channel_groups_page.add_group") });
    expect(await screen.findByText("upstream timed out")).toBeInTheDocument();
    expect(add).toBeDisabled();
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(mockedApiPut).not.toHaveBeenCalled();

    mockedApiGet.mockImplementation(answer!);
    await user.click(screen.getByRole("button", { name: i18n.t("common.retry") }));
    await waitFor(() => expect(add).toBeEnabled());
    expect(screen.queryByText("upstream timed out")).toBeNull();
  });

  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
    window.localStorage.clear();
    toastMocks.info.mockReset();
    toastMocks.success.mockReset();
    toastMocks.warning.mockReset();
    toastMocks.error.mockReset();
    mockedApiGet.mockReset();
    mockedApiPut.mockReset();
    mockedApiPut.mockResolvedValue({ status: "ok" });
    invalidateConfiguredModelAvailability();
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [
            {
              id: "claude-3-7-sonnet-latest",
              owned_by: "anthropic",
              description: "Mapped Claude model",
              pricing: {
                mode: "token",
                input_price_per_million: 3,
                output_price_per_million: 15,
                cached_price_per_million: 0.3,
              },
            },
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unmapped OpenAI model",
            },
          ],
        });
      }
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "Claude Pool",
              channels: ["Team A Claude"],
              "channel-details": [{ name: "Team A Claude", source: "claude" }],
            },
          ],
        });
      }
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({ items: [] });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({
          data: [{ id: "claude-3-7-sonnet-latest" }, { id: "gpt-should-not-leak" }],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "claude-account.json", type: "claude", disabled: false }],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            {
              id: "claude-3-7-sonnet-latest",
              owned_by: "anthropic",
              description: "Mapped Claude model",
              pricing: {
                mode: "token",
                input_price_per_million: 3,
                output_price_per_million: 15,
                cached_price_per_million: 0.3,
              },
            },
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unmapped OpenAI model",
            },
          ],
        });
      }
      if (
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      return Promise.resolve({});
    });
  });

  test("aborts the initial channel-group load when the page unmounts", async () => {
    const routing = deferred<{
      strategy: string;
      "include-default-group": boolean;
      "channel-groups": unknown[];
      "path-routes": unknown[];
    }>();
    let routingSignal: AbortSignal | undefined;

    mockedApiGet.mockImplementation((path: string, options?: { signal?: AbortSignal }) => {
      if (path === "/routing-config") {
        routingSignal = options?.signal;
        return routing.promise;
      }
      if (path === "/channel-groups") {
        return Promise.resolve({ items: [] });
      }
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({ items: [] });
      }
      return Promise.resolve({});
    });

    const { unmount } = renderPage();

    await waitFor(() => expect(routingSignal).toBeInstanceOf(AbortSignal));

    unmount();
    expect(routingSignal?.aborted).toBe(true);

    routing.resolve({
      strategy: "round-robin",
      "include-default-group": true,
      "channel-groups": [],
      "path-routes": [],
    });
  });

  test("filters group editor models by the auth-file model owner group mapping", async () => {
    const user = userEvent.setup();

    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({
          items: [{ auth_group: "claude", owner: "anthropic" }],
        });
      }
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [
            {
              id: "claude-3-7-sonnet-latest",
              owned_by: "anthropic",
              description: "Mapped Claude model",
              pricing: {
                mode: "token",
                input_price_per_million: 3,
                output_price_per_million: 15,
                cached_price_per_million: 0.3,
              },
            },
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unmapped OpenAI model",
            },
          ],
        });
      }
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "Claude Pool",
              channels: ["Team A Claude"],
              "channel-details": [{ name: "Team A Claude", source: "claude" }],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({
          data: [{ id: "claude-3-7-sonnet-latest" }, { id: "gpt-should-not-leak" }],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "claude-account.json", type: "claude", disabled: false }],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            {
              id: "claude-3-7-sonnet-latest",
              owned_by: "anthropic",
              description: "Mapped Claude model",
              pricing: {
                mode: "token",
                input_price_per_million: 3,
                output_price_per_million: 15,
                cached_price_per_million: 0.3,
              },
            },
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unmapped OpenAI model",
            },
          ],
        });
      }
      if (
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      return Promise.resolve({});
    });

    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.type(screen.getByPlaceholderText("pro"), "team-claude");
    await user.type(screen.getByPlaceholderText("/pro"), "/team-claude");
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(await screen.findByRole("option", { name: "Team A Claude" }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));

    await user.click(screen.getByRole("tab", { name: "模型列表" }));

    expect(await screen.findByRole("table", { name: "允许模型" })).toBeInTheDocument();
    expect(await screen.findByLabelText("claude-3-7-sonnet-latest")).toBeInTheDocument();
    expect(screen.getByText("Mapped Claude model")).toBeInTheDocument();
    expect(screen.getByText("$3 / $15 / $0.3")).toBeInTheDocument();
    expect(screen.queryByLabelText("gpt-should-not-leak")).not.toBeInTheDocument();
  });

  test("loads existing group editor models from group-scoped configured availability", async () => {
    const groupName = "deepseekv4flash+chatgpt";
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({
          items: [{ auth_group: "codex", owner: "codex" }],
        });
      }
      if (
        path ===
        "/models/configured-availability?allowed_channel_groups=deepseekv4flash%2Bchatgpt&ignore_group_allowed_models=1"
      ) {
        return Promise.resolve({
          scoped: true,
          data: [
            { id: "gpt-5.6", owned_by: "codex", description: "Codex GPT 5.6" },
            { id: "gpt-5.6-ultra", owned_by: "codex", description: "Codex GPT 5.6 Ultra" },
          ],
        });
      }
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [{ id: "gpt-5.5", owned_by: "codex", description: "Default Codex model" }],
        });
      }
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [
            {
              name: groupName,
              strategy: "round-robin",
              match: { channels: ["Main Codex"] },
            },
          ],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: groupName,
              channels: ["Main Codex"],
              "channel-details": [{ name: "Main Codex", source: "codex" }],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({
          data: [{ id: "gpt-5.6" }, { id: "gpt-5.6-ultra" }],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "codex.json", type: "codex", disabled: false }],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            { id: "gpt-5.6", owned_by: "codex", description: "Codex GPT 5.6" },
            { id: "gpt-5.6-ultra", owned_by: "codex", description: "Codex GPT 5.6 Ultra" },
          ],
        });
      }
      if (
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      return Promise.resolve({});
    });
    const user = userEvent.setup();

    renderPage();

    const row = await screen.findByRole("row", { name: /deepseekv4flash\+chatgpt/ });
    await user.click(within(row).getByRole("button", { name: "编辑分组" }));
    await user.click(screen.getByRole("tab", { name: "模型列表" }));

    const table = await screen.findByRole("table", { name: "允许模型" });
    expect(await within(table).findByLabelText("gpt-5.6")).toBeInTheDocument();
    expect(within(table).getByLabelText("gpt-5.6-ultra")).toBeInTheDocument();
    expect(within(table).queryByLabelText("gpt-5.5")).not.toBeInTheDocument();
    expect(mockedApiGet).toHaveBeenCalledWith(
      "/models/configured-availability?allowed_channel_groups=deepseekv4flash%2Bchatgpt&ignore_group_allowed_models=1",
    );
  });

  test("uses the configured auth-file model owner group as the authoritative model scope", async () => {
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({
          items: [{ auth_group: "kimi", owner: "kimi-code" }],
        });
      }
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [
            {
              id: "kimi-k2.5",
              owned_by: "kimi-code",
              description: "Kimi K2.5",
            },
            {
              id: "kimi-k2.6",
              owned_by: "kimi-code",
              description: "Kimi K2.6",
            },
          ],
        });
      }
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "Kimi Pool",
              channels: ["kimi"],
              "channel-details": [{ name: "kimi", source: "kimi", display_tags: ["kimi"] }],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({
          data: [
            { id: "kimi-k2" },
            { id: "kimi-k2-thinking" },
            { id: "kimi-k2.5" },
            { id: "kimi-k2.6" },
          ],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "kimi-account.json", type: "kimi", disabled: false }],
        });
      }
      if (path === "/auth-files/models") {
        return Promise.resolve({
          models: [
            { id: "kimi-k2", display_name: "Kimi K2", owned_by: "moonshot" },
            { id: "kimi-k2-thinking", display_name: "Kimi K2 Thinking", owned_by: "moonshot" },
            { id: "kimi-k2.5", display_name: "Kimi K2.5", owned_by: "moonshot" },
            { id: "kimi-k2.6", display_name: "Kimi K2.6", owned_by: "moonshot" },
          ],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            {
              id: "kimi-k2.5",
              owned_by: "kimi-code",
              description: "Kimi K2.5",
            },
            {
              id: "kimi-k2.6",
              owned_by: "kimi-code",
              description: "Kimi K2.6",
            },
          ],
        });
      }
      if (
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      return Promise.resolve({});
    });
    const user = userEvent.setup();

    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.type(screen.getByPlaceholderText("pro"), "kimi");
    await user.type(screen.getByPlaceholderText("/pro"), "/kimi");
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(await screen.findByRole("option", { name: "kimi" }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(screen.getByRole("tab", { name: "模型列表" }));

    const table = await screen.findByRole("table", { name: "允许模型" });
    expect(await within(table).findByLabelText("kimi-k2.5")).toBeInTheDocument();
    expect(within(table).getByLabelText("kimi-k2.6")).toBeInTheDocument();
    expect(within(table).queryByLabelText("kimi-k2")).not.toBeInTheDocument();
    expect(within(table).queryByLabelText("kimi-k2-thinking")).not.toBeInTheDocument();
  });

  test("merges mapped owner models with OpenCode Go live models for mixed channel groups", async () => {
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({
          items: [{ auth_group: "codex", owner: "codex" }],
        });
      }
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "opencodego+gpt",
              channels: ["A_GptPro", "opencode go"],
              "channel-details": [
                {
                  name: "A_GptPro",
                  source: "codex",
                  display_tags: ["codex", "pro", "20x"],
                },
                {
                  name: "opencode go",
                  source: "opencode-go",
                  display_tags: ["opencode-go"],
                },
              ],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({
          data: [
            { id: "gpt-5.5" },
            { id: "gpt-5.3-codex" },
            { id: "minimax-m2.7" },
            { id: "kimi-k2.6" },
          ],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "codex.json", type: "codex", disabled: false }],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            { id: "gpt-5.5", owned_by: "codex", description: "GPT Pro" },
            { id: "gpt-5.3-codex", owned_by: "codex", description: "Codex" },
          ],
        });
      }
      if (path === "/opencode-go-api-key") {
        return Promise.resolve({
          "opencode-go-api-key": [{ name: "opencode go", "api-key": "sk-opencode-go" }],
        });
      }
      if (path === "/model-definitions/opencode-go") {
        return Promise.resolve({
          models: [
            { id: "minimax-m2.7", display_name: "MiniMax M2.7", owned_by: "opencode" },
            { id: "kimi-k2.6", display_name: "Kimi K2.6", owned_by: "opencode" },
          ],
        });
      }
      if (
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      return Promise.resolve({});
    });
    const user = userEvent.setup();

    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.type(screen.getByPlaceholderText("pro"), "opencodego+gpt");
    await user.type(screen.getByPlaceholderText("/pro"), "/codexdeepseek");
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(await screen.findByRole("option", { name: /A_GptPro/ }));
    await user.click(await screen.findByRole("option", { name: /opencode go/ }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(screen.getByRole("tab", { name: "模型列表" }));

    const table = await screen.findByRole("table", { name: "允许模型" });
    expect(await within(table).findByLabelText("gpt-5.5")).toBeInTheDocument();
    expect(within(table).getByLabelText("gpt-5.3-codex")).toBeInTheDocument();
    expect(within(table).getByLabelText("minimax-m2.7")).toBeInTheDocument();
    expect(within(table).getByLabelText("kimi-k2.6")).toBeInTheDocument();
  });

  test("keeps live model owner metadata when no auth-file model owner group is configured", async () => {
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [{ id: "kimi-k2", owned_by: "moonshot", description: "Kimi K2" }],
        });
      }
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "Kimi Pool",
              channels: ["kimi"],
              "channel-details": [{ name: "kimi", source: "kimi", display_tags: ["kimi"] }],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({
          data: [{ id: "kimi-k2" }],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "kimi-account.json", type: "kimi", disabled: false }],
        });
      }
      if (path === "/auth-files/models") {
        return Promise.resolve({
          models: [{ id: "kimi-k2", display_name: "Kimi K2", owned_by: "moonshot" }],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({ data: [] });
      }
      if (
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      return Promise.resolve({});
    });
    const user = userEvent.setup();

    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.type(screen.getByPlaceholderText("pro"), "kimi");
    await user.type(screen.getByPlaceholderText("/pro"), "/kimi");
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(await screen.findByRole("option", { name: "kimi" }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(screen.getByRole("tab", { name: "模型列表" }));

    const table = await screen.findByRole("table", { name: "允许模型" });
    expect(await within(table).findByLabelText("kimi-k2")).toBeInTheDocument();
    expect(within(table).getByText("moonshot")).toBeInTheDocument();
  });

  test("shows channel tags in the selector options and selected rows", async () => {
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "Codex Pool",
              channels: ["A_GptPro"],
              "channel-details": [
                {
                  name: "A_GptPro",
                  source: "auth-file",
                  default_tags: ["codex", "pro"],
                  custom_tags: ["vip"],
                  hidden_default_tags: [],
                  display_tags: ["codex", "pro", "vip"],
                },
              ],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({ data: [] });
      }
      if (
        path === "/auth-files" ||
        path === "/model-configs?scope=library" ||
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve({ files: [], data: [] });
      }
      return Promise.resolve({});
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));

    const option = await screen.findByRole("option", { name: "A_GptPro" });
    expect(option).toHaveTextContent("codex");
    expect(option).toHaveTextContent("pro");
    expect(option).toHaveTextContent("vip");

    await user.click(option);

    const selectedChannelsTable = screen.getByRole("table", { name: "选择渠道" });
    const rowText = within(selectedChannelsTable).getByText("A_GptPro");
    const row = rowText.closest("tr");
    expect(row).not.toBeNull();
    expect(within(row as HTMLTableRowElement).getByText("codex")).toBeInTheDocument();
    expect(within(row as HTMLTableRowElement).getByText("pro")).toBeInTheDocument();
    expect(within(row as HTMLTableRowElement).getByText("vip")).toBeInTheDocument();
  });

  test("hydrates session-sticky routing strategy from routing config", async () => {
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "session-sticky",
          "include-default-group": true,
          "channel-groups": [
            {
              name: "Sticky Pool",
              strategy: "session-sticky",
              match: { channels: ["Team A Claude"] },
            },
          ],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "Sticky Pool",
              channels: ["Team A Claude"],
              "channel-details": [{ name: "Team A Claude", source: "claude" }],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({ data: [] });
      }
      if (
        path === "/auth-files" ||
        path === "/model-configs?scope=library" ||
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve({ files: [], data: [] });
      }
      return Promise.resolve({});
    });

    renderPage();

    const row = await screen.findByRole("row", { name: /Sticky Pool/i });
    expect(row).toHaveTextContent("会话粘性");
  });

  test("saves the system default route scheduling strategy", async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByRole("row", { name: /系统默认/ });
    await user.click(within(row).getByRole("button", { name: "编辑分组" }));
    await user.click(screen.getByRole("checkbox", { name: "启用会话粘性" }));
    await user.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(mockedApiPut).toHaveBeenCalled());
    expect(mockedApiPut).toHaveBeenCalledWith(
      "/routing-config",
      expect.objectContaining({
        "channel-groups": [
          expect.objectContaining({
            name: "default",
            // Legacy mirror kept for older backends...
            strategy: "session-sticky",
            // ...alongside the authoritative block.
            scheduling: expect.objectContaining({
              distribution: "weighted",
              sticky: expect.objectContaining({ enabled: true }),
            }),
          }),
        ],
      }),
    );
  });



  test("shows save button loading while routing-config update is in flight", async () => {
    const user = userEvent.setup();
    const putDeferred = deferred<Record<string, unknown>>();
    mockedApiPut.mockImplementationOnce(() => putDeferred.promise);

    renderPage();

    const row = await screen.findByRole("row", { name: /系统默认/ });
    await user.click(within(row).getByRole("button", { name: "编辑分组" }));
    await user.click(screen.getByRole("checkbox", { name: "启用会话粘性" }));
    await user.click(screen.getByTestId("group-editor-save-button"));

    const saveButton = screen.getByTestId("group-editor-save-button");
    expect(saveButton).toBeDisabled();
    expect(saveButton).toHaveAttribute("aria-busy", "true");
    expect(saveButton).toHaveTextContent("保存");
    expect(screen.getByTestId("group-editor-modal-body")).toBeInTheDocument();

    putDeferred.resolve({});
    await waitFor(() => {
      expect(screen.queryByTestId("group-editor-modal-body")).not.toBeInTheDocument();
    });
    expect(mockedApiPut).toHaveBeenCalled();
  });

  test("refreshes channel options when opening the new group editor", async () => {
    let channelGroupsCalls = 0;
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        channelGroupsCalls += 1;
        return Promise.resolve({
          items:
            channelGroupsCalls === 1 ? [] : [{ name: "Claude Pool", channels: ["Fresh Claude"] }],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({ data: [] });
      }
      if (
        path === "/auth-files" ||
        path === "/model-configs?scope=library" ||
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve({ files: [], data: [] });
      }
      return Promise.resolve({});
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));

    expect(await screen.findByRole("option", { name: "Fresh Claude" })).toBeInTheDocument();
    expect(channelGroupsCalls).toBeGreaterThanOrEqual(2);
  });

  test("saves tag-match strategy and previews channels matching any selected tag", async () => {
    mockedApiGet.mockImplementation((path: string) => {
      if (path === "/routing-config") {
        return Promise.resolve({
          strategy: "round-robin",
          "include-default-group": true,
          "channel-groups": [],
          "path-routes": [],
        });
      }
      if (path === "/channel-groups") {
        return Promise.resolve({
          items: [
            {
              name: "default",
              channels: ["Team A Codex", "Pro Codex", "Free Codex"],
              "channel-details": [
                {
                  name: "Team A Codex",
                  source: "codex",
                  display_tags: ["codex", "team-a"],
                },
                {
                  name: "Pro Codex",
                  source: "codex",
                  display_tags: ["codex", "pro"],
                },
                {
                  name: "Free Codex",
                  source: "codex",
                  display_tags: ["codex", "free"],
                },
              ],
            },
          ],
        });
      }
      if (path.startsWith("/models?")) {
        return Promise.resolve({ data: [] });
      }
      if (
        path === "/auth-files" ||
        path === "/model-configs?scope=library" ||
        path === "/gemini-api-key" ||
        path === "/claude-api-key" ||
        path === "/codex-api-key" ||
        path === "/opencode-go-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve({ files: [], data: [] });
      }
      return Promise.resolve({});
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.type(screen.getByPlaceholderText("pro"), "tag-pool");
    await user.type(screen.getByPlaceholderText("/pro"), "/tag-pool");
    await user.click(screen.getByRole("combobox", { name: "匹配策略" }));
    await user.click(await screen.findByRole("option", { name: "标签匹配" }));
    await user.click(screen.getByRole("combobox", { name: "选择标签" }));
    await user.click(await screen.findByRole("option", { name: "team-a" }));
    await user.click(await screen.findByRole("option", { name: "pro" }));
    await user.click(screen.getByRole("combobox", { name: "选择标签" }));

    const matchedChannelsTable = screen.getByRole("table", { name: "匹配渠道" });
    expect(within(matchedChannelsTable).getByText("Team A Codex")).toBeInTheDocument();
    expect(within(matchedChannelsTable).getByText("Pro Codex")).toBeInTheDocument();
    expect(within(matchedChannelsTable).queryByText("Free Codex")).not.toBeInTheDocument();
    expect(
      within(matchedChannelsTable).queryByRole("columnheader", { name: "操作" }),
    ).not.toBeInTheDocument();
    expect(within(matchedChannelsTable).queryByText("标签匹配")).not.toBeInTheDocument();

    const teamCodexRow = within(matchedChannelsTable).getByRole("row", { name: /Team A Codex/ });
    const priorityInput = within(teamCodexRow).getByPlaceholderText("1");
    await user.type(priorityInput, "80");

    await user.click(screen.getByRole("button", { name: "新建" }));

    await waitFor(() => expect(mockedApiPut).toHaveBeenCalled());
    expect(mockedApiPut).toHaveBeenCalledWith(
      "/routing-config",
      expect.objectContaining({
        "channel-groups": [
          expect.objectContaining({
            name: "tag-pool",
            match: { tags: ["team-a", "pro"] },
            "channel-priorities": {
              "Team A Codex": 80,
            },
          }),
        ],
      }),
    );
  });

  test("saves the default-route isolation flag for a channel group", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "新建分组" }));
    await user.click(screen.getByRole("checkbox", { name: "从系统默认路径隔离" }));
    await user.type(screen.getByPlaceholderText("pro"), "kimi-code");
    await user.type(screen.getByPlaceholderText("/pro"), "/kimicode");
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(await screen.findByRole("option", { name: "Team A Claude" }));
    await user.click(screen.getByRole("combobox", { name: "选择渠道" }));
    await user.click(screen.getByRole("button", { name: "新建" }));

    await waitFor(() => expect(mockedApiPut).toHaveBeenCalled());
    expect(mockedApiPut).toHaveBeenCalledWith(
      "/routing-config",
      expect.objectContaining({
        "channel-groups": [
          expect.objectContaining({
            name: "kimi-code",
            "exclude-from-default": true,
          }),
        ],
      }),
    );
  });

  describe("channel-group exclusions capability", () => {
    const MODELS = [
      { id: "claude-3-7-sonnet-latest", owned_by: "anthropic" },
      { id: "claude-opus-4-5", owned_by: "anthropic" },
    ];

    // Serves routing-config (plus `extra`) with one group over "Team A Claude",
    // whose Models tab lists the two MODELS.
    const serveRoutingConfig = (extra: Record<string, unknown>) => {
      const fallback = mockedApiGet.getMockImplementation();
      mockedApiGet.mockImplementation((...args: Parameters<typeof apiClient.get>) => {
        const [path] = args;
        if (path === "/routing-config") {
          return Promise.resolve({
            strategy: "round-robin",
            "include-default-group": true,
            "channel-groups": [
              {
                name: "claude-pool",
                strategy: "round-robin",
                match: { channels: ["Team A Claude"] },
              },
            ],
            "path-routes": [{ path: "/claude-pool", group: "claude-pool" }],
            ...extra,
          });
        }
        if (path.startsWith("/models/configured-availability?allowed_channel_groups=claude-pool")) {
          return Promise.resolve({ scoped: true, data: MODELS });
        }
        if (path.startsWith("/models?")) {
          return Promise.resolve({ data: MODELS.map(({ id }) => ({ id })) });
        }
        return fallback!(...args);
      });
    };

    const openGroupModels = async (user: ReturnType<typeof userEvent.setup>) => {
      const row = await screen.findByRole("row", { name: /claude-pool/ });
      await user.click(within(row).getByRole("button", { name: "编辑分组" }));
      await user.click(screen.getByRole("tab", { name: "模型列表" }));
      expect(await screen.findByLabelText("claude-opus-4-5")).toBeChecked();
    };

    const uncheckOneModelAndSave = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByLabelText("claude-opus-4-5"));
      await user.click(screen.getByRole("button", { name: "保存" }));
      await waitFor(() => expect(mockedApiPut).toHaveBeenCalled());
      const payload = mockedApiPut.mock.calls[0]?.[1] as Record<string, unknown>;
      const groups = payload["channel-groups"] as Array<Record<string, unknown>>;
      return { payload, group: groups.find((group) => group.name === "claude-pool") };
    };

    test("offers auto-allow and writes exclusions when routing-config advertises them", async () => {
      serveRoutingConfig({ capabilities: { "channel-group-excluded-models": true } });
      const user = userEvent.setup();
      renderPage();

      await openGroupModels(user);
      expect(screen.getByRole("switch", { name: "自动允许新模型" })).toBeChecked();
      const { payload, group } = await uncheckOneModelAndSave(user);

      expect(group).toMatchObject({ "excluded-models": ["claude-opus-4-5"] });
      expect(group).not.toHaveProperty("allowed-models");
      // The capability is read-only; it is never echoed back on save.
      expect(payload).not.toHaveProperty("capabilities");
    });

    // The page saves the whole routing config, so follow-upstream-models has to
    // survive for a group nobody opened, and the preview of what following
    // would open is display-only: it must never be sent back as config.
    test("saves follow-upstream-models and never sends the preview back", async () => {
      const fallback = mockedApiGet.getMockImplementation();
      mockedApiGet.mockImplementation((...args: Parameters<typeof apiClient.get>) => {
        const [path] = args;
        if (path === "/routing-config") {
          return Promise.resolve({
            strategy: "round-robin",
            "include-default-group": true,
            "channel-groups": [
              {
                name: "claude-pool",
                strategy: "round-robin",
                match: { channels: ["Team A Claude"] },
                "allowed-models": ["claude-3-7-sonnet-latest", "claude-opus-4-5"],
              },
              {
                name: "codex-pool",
                strategy: "round-robin",
                match: { channels: ["Main Codex"] },
                "allowed-models": ["gpt-6.1-sol"],
                "follow-upstream-models": true,
              },
            ],
            "path-routes": [{ path: "/claude-pool", group: "claude-pool" }],
            capabilities: {
              "channel-group-excluded-models": true,
              "channel-group-follow-upstream-models": true,
            },
          });
        }
        if (path === "/channel-groups") {
          return Promise.resolve({
            items: [
              { name: "claude-pool", channels: ["Team A Claude"], "discovered-models": ["claude-sonnet-5"] },
              {
                name: "codex-pool",
                channels: ["Main Codex"],
                "follow-upstream-models": true,
                "discovered-models": ["gpt-6.1-terra"],
              },
            ],
          });
        }
        if (path.startsWith("/models/configured-availability?allowed_channel_groups=claude-pool")) {
          return Promise.resolve({ scoped: true, data: MODELS });
        }
        if (path.startsWith("/models?")) {
          return Promise.resolve({ data: MODELS.map(({ id }) => ({ id })) });
        }
        return fallback!(...args);
      });
      const user = userEvent.setup();
      renderPage();

      await openGroupModels(user);
      const toggle = screen.getByRole("switch", { name: "跟随上游新模型" });
      expect(toggle).not.toBeChecked();
      expect(screen.getByTestId("follow-upstream-models-preview")).toHaveTextContent(
        "开启后还会放行：claude-sonnet-5",
      );
      await user.click(toggle);
      await user.click(screen.getByRole("button", { name: "保存" }));
      await waitFor(() => expect(mockedApiPut).toHaveBeenCalled());

      const payload = mockedApiPut.mock.calls[0]?.[1] as Record<string, unknown>;
      const groups = payload["channel-groups"] as Array<Record<string, unknown>>;
      const byName = Object.fromEntries(groups.map((group) => [group.name, group]));
      expect(byName["claude-pool"]).toMatchObject({
        "allowed-models": ["claude-3-7-sonnet-latest", "claude-opus-4-5"],
        "follow-upstream-models": true,
      });
      expect(byName["codex-pool"]).toMatchObject({ "follow-upstream-models": true });
      for (const group of groups) {
        expect(group).not.toHaveProperty("discovered-models");
        expect(group).not.toHaveProperty("discoveredModels");
      }
    });

    // An older backend drops excluded-models silently: saving "all but one" as
    // exclusions there would store a group that serves every model.
    test("saves a fixed allow list for a backend that does not advertise exclusions", async () => {
      serveRoutingConfig({});
      const user = userEvent.setup();
      renderPage();

      await openGroupModels(user);
      expect(screen.queryByRole("switch", { name: "自动允许新模型" })).not.toBeInTheDocument();
      const { group } = await uncheckOneModelAndSave(user);

      expect(group).toMatchObject({ "allowed-models": ["claude-3-7-sonnet-latest"] });
      expect(group).not.toHaveProperty("excluded-models");
    });
  });

  describe("stream guards capability", () => {
    // Serves routing-config with the default group and one group over
    // "Team A Claude", plus whatever a test adds.
    const serveRoutingConfig = (
      groups: { default?: Record<string, unknown>; pool?: Record<string, unknown> },
      extra: Record<string, unknown>,
    ) => {
      const fallback = mockedApiGet.getMockImplementation();
      mockedApiGet.mockImplementation((...args: Parameters<typeof apiClient.get>) => {
        const [path] = args;
        if (path === "/routing-config") {
          return Promise.resolve({
            strategy: "round-robin",
            "include-default-group": true,
            "channel-groups": [
              { name: "default", strategy: "round-robin", ...groups.default },
              {
                name: "claude-pool",
                strategy: "round-robin",
                match: { channels: ["Team A Claude"] },
                ...groups.pool,
              },
            ],
            "path-routes": [{ path: "/claude-pool", group: "claude-pool" }],
            ...extra,
          });
        }
        return fallback!(...args);
      });
    };

    const saveClaudePool = async (
      user: ReturnType<typeof userEvent.setup>,
      edit?: () => Promise<void>,
    ) => {
      const row = await screen.findByRole("row", { name: /claude-pool/ });
      await user.click(within(row).getByRole("button", { name: "编辑分组" }));
      await edit?.();
      await user.click(screen.getByRole("button", { name: "保存" }));
      await waitFor(() => expect(mockedApiPut).toHaveBeenCalled());
      const payload = mockedApiPut.mock.calls[0]?.[1] as Record<string, unknown>;
      const groups = payload["channel-groups"] as Array<Record<string, unknown>>;
      return Object.fromEntries(groups.map((group) => [group.name, group]));
    };

    // The page saves the whole routing config: a group nobody opened keeps its
    // guards, and an explicit busy-wait 0 is not turned into unset.
    test("edits the guards and keeps them on groups nobody opened", async () => {
      serveRoutingConfig(
        { default: { "busy-wait-max-seconds": 0 }, pool: { "first-token-timeout-seconds": 20 } },
        {
          capabilities: {
            "channel-group-first-token-timeout": true,
            "channel-group-busy-wait": true,
          },
        },
      );
      const user = userEvent.setup();
      renderPage();

      const byName = await saveClaudePool(user, async () => {
        expect(screen.getByRole("textbox", { name: "首 token 超时（秒）" })).toHaveValue("20");
        await user.type(screen.getByRole("textbox", { name: "全员繁忙等待上限（秒）" }), "120");
      });

      expect(byName["claude-pool"]).toMatchObject({
        "first-token-timeout-seconds": 20,
        "busy-wait-max-seconds": 120,
      });
      expect(byName.default).toMatchObject({ "busy-wait-max-seconds": 0 });
      expect(byName.default).not.toHaveProperty("first-token-timeout-seconds");
    });

    // The panel updates on its own; against an older backend the editor and
    // what it saves must stay exactly as before.
    test("shows and writes nothing new for a backend without the capability", async () => {
      serveRoutingConfig({}, {});
      const user = userEvent.setup();
      renderPage();

      const byName = await saveClaudePool(user, async () => {
        expect(screen.queryByRole("textbox", { name: "首 token 超时（秒）" })).not.toBeInTheDocument();
        expect(
          screen.queryByRole("textbox", { name: "全员繁忙等待上限（秒）" }),
        ).not.toBeInTheDocument();
      });

      for (const group of Object.values(byName)) {
        expect(group).not.toHaveProperty("first-token-timeout-seconds");
        expect(group).not.toHaveProperty("busy-wait-max-seconds");
      }
    });
  });

  describe("routing simulator", () => {
    const serveRoutingConfig = (capabilities?: Record<string, boolean>) => {
      const fallback = mockedApiGet.getMockImplementation();
      mockedApiGet.mockImplementation((...args: Parameters<typeof apiClient.get>) => {
        const [path] = args;
        if (path === "/routing-config") {
          return Promise.resolve({
            strategy: "round-robin",
            "include-default-group": true,
            "channel-groups": [],
            "path-routes": [],
            ...(capabilities ? { capabilities } : {}),
          });
        }
        return fallback!(...args);
      });
    };

    const waitForLoad = () =>
      waitFor(() => expect(screen.getByRole("button", { name: "新建分组" })).toBeEnabled());

    afterEach(() => {
      authMocks.current = null;
    });

    test("opens the simulator when the backend can run it", async () => {
      serveRoutingConfig({ "routing-simulation": true });
      const user = userEvent.setup();
      renderPage();

      await waitForLoad();
      await user.click(screen.getByRole("button", { name: "模拟请求" }));
      expect(await screen.findByRole("dialog", { name: "模拟一次请求" })).toBeInTheDocument();
    });

    test("leaves it out for a backend that does not offer it", async () => {
      serveRoutingConfig();
      renderPage();

      await waitForLoad();
      expect(screen.queryByRole("button", { name: "模拟请求" })).not.toBeInTheDocument();
    });

    // The simulation shows the key's scope and the accounts with their cooldowns; the backend
    // refuses an admin who could not read those pages, so the panel does not offer it either.
    test.each(["api_keys.read", "auth_files.read"])(
      "leaves it out for an admin without %s",
      async (missing) => {
        authMocks.current = { can: (permission) => permission !== missing };
        serveRoutingConfig({ "routing-simulation": true });
        renderPage();

        await waitForLoad();
        expect(screen.queryByRole("button", { name: "模拟请求" })).not.toBeInTheDocument();
      },
    );

    test("offers it to an admin who can read both", async () => {
      authMocks.current = { can: () => true };
      serveRoutingConfig({ "routing-simulation": true });
      renderPage();

      await waitForLoad();
      expect(screen.getByRole("button", { name: "模拟请求" })).toBeEnabled();
    });
  });
});
