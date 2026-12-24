import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import {
  rememberCodexToolBridgeSupport,
  resetCodexToolBridgeSupport,
} from "@code-proxy/api-client";
import {
  DEFAULT_CACHE_TENANT_ID,
  setActiveCacheTenantId,
  setCacheTenantResolver,
} from "@code-proxy/domain";
import { ProvidersPage } from "@pages/providers/ProvidersPage";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";

const mocks = vi.hoisted(() => ({
  getGeminiKeys: vi.fn(async (): Promise<unknown[]> => []),
  getClaudeConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getCodexConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOpenCodeGoConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getClineConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOllamaCloudConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getCommandCodeConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getVertexConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getBedrockConfigs: vi.fn(async (): Promise<unknown[]> => []),
  getOpenAIProviders: vi.fn(async (): Promise<unknown[]> => []),
  saveOpenAIProviders: vi.fn(async (_configs: unknown[]) => ({})),
  patchOpenCodeGoConfig: vi.fn(
    async (_index: number, _config: unknown, _options?: unknown) => ({}),
  ),
  getEntityStats: vi.fn(async () => ({ source: [] })),
  apiKeyEntriesList: vi.fn(async (): Promise<unknown[]> => []),
  channelGroupsList: vi.fn(async (): Promise<unknown[]> => []),
  proxiesList: vi.fn(async (): Promise<unknown[]> => []),
  apiCallRequest: vi.fn(async () => ({ statusCode: 200, body: { data: [] } })),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    providersApi: {
      ...mod.providersApi,
      getGeminiKeys: mocks.getGeminiKeys,
      getClaudeConfigs: mocks.getClaudeConfigs,
      getCodexConfigs: mocks.getCodexConfigs,
      getOpenCodeGoConfigs: mocks.getOpenCodeGoConfigs,
      getClineConfigs: mocks.getClineConfigs,
      getOllamaCloudConfigs: mocks.getOllamaCloudConfigs,
      getCommandCodeConfigs: mocks.getCommandCodeConfigs,
      getVertexConfigs: mocks.getVertexConfigs,
      getBedrockConfigs: mocks.getBedrockConfigs,
      getOpenAIProviders: mocks.getOpenAIProviders,
      saveOpenAIProviders: mocks.saveOpenAIProviders,
      patchOpenCodeGoConfig: mocks.patchOpenCodeGoConfig,
    },
    apiCallApi: { ...mod.apiCallApi, request: mocks.apiCallRequest },
    usageApi: { ...mod.usageApi, getEntityStats: mocks.getEntityStats },
  };
});

vi.mock("@code-proxy/api-client/endpoints/api-keys", () => ({
  apiKeyEntriesApi: { list: mocks.apiKeyEntriesList },
}));

vi.mock("@code-proxy/api-client/endpoints/channel-groups", () => ({
  channelGroupsApi: { list: mocks.channelGroupsList },
}));

vi.mock("@code-proxy/api-client/endpoints/proxies", () => ({
  proxiesApi: { listSelectable: mocks.proxiesList },
}));

const renderPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <ToastProvider>
          <Routes>
            <Route path="/access/ai-providers/*" element={<ProvidersPage />} />
          </Routes>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

describe("ProvidersPage codex-tool-bridge switch", () => {
  beforeEach(async () => {
    localStorage.clear();
    setCacheTenantResolver(null);
    setActiveCacheTenantId(DEFAULT_CACHE_TENANT_ID);
    resetCodexToolBridgeSupport();
    await i18n.changeLanguage("zh-CN");
    for (const mock of Object.values(mocks)) mock.mockReset();
    for (const getter of [
      mocks.getGeminiKeys,
      mocks.getClaudeConfigs,
      mocks.getCodexConfigs,
      mocks.getOpenCodeGoConfigs,
      mocks.getClineConfigs,
      mocks.getOllamaCloudConfigs,
      mocks.getCommandCodeConfigs,
      mocks.getVertexConfigs,
      mocks.getBedrockConfigs,
      mocks.getOpenAIProviders,
      mocks.apiKeyEntriesList,
      mocks.channelGroupsList,
      mocks.proxiesList,
    ]) {
      getter.mockImplementation(async () => []);
    }
    mocks.getEntityStats.mockImplementation(async () => ({ source: [] }));
    mocks.saveOpenAIProviders.mockImplementation(async () => ({}));
    mocks.patchOpenCodeGoConfig.mockImplementation(async () => ({}));
    mocks.apiCallRequest.mockImplementation(async () => ({ statusCode: 200, body: { data: [] } }));
  });

  test("hides the switch on an older backend and omits the field on save for OpenAI-compatible", async () => {
    mocks.getOpenAIProviders.mockImplementation(async () => [
      {
        name: "Relay",
        baseUrl: "https://relay.example/v1",
        apiKeyEntries: [{ apiKey: "sk-relay-1234567890" }],
      },
    ]);
    const user = userEvent.setup();
    renderPage("/access/ai-providers/openai/0");

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: /^高级/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("switch", { name: /Codex 工具桥/ })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /保存/ }));
    await waitFor(() => expect(mocks.saveOpenAIProviders).toHaveBeenCalledTimes(1));
    expect(mocks.saveOpenAIProviders.mock.calls[0]?.[0]?.[0]).not.toHaveProperty("codexToolBridge");
  });

  test("opens the advanced section and enables codex-tool-bridge on OpenAI-compatible", async () => {
    rememberCodexToolBridgeSupport("openai-compatibility", {
      capabilities: { "codex-tool-bridge": true },
    });
    mocks.getOpenAIProviders.mockImplementation(async () => [
      {
        name: "Relay",
        baseUrl: "https://relay.example/v1",
        apiKeyEntries: [{ apiKey: "sk-relay-1234567890" }],
      },
    ]);
    const user = userEvent.setup();
    renderPage("/access/ai-providers/openai/0");

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^高级/ }));
    const toggle = within(dialog).getByRole("switch", { name: /Codex 工具桥/ });
    expect(toggle).not.toBeChecked();
    expect(dialog).toHaveTextContent(/1\.4k/);

    await user.click(toggle);
    expect(toggle).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: /保存/ }));

    await waitFor(() => expect(mocks.saveOpenAIProviders).toHaveBeenCalledTimes(1));
    expect(mocks.saveOpenAIProviders.mock.calls[0]?.[0]?.[0]).toMatchObject({
      name: "Relay",
      codexToolBridge: true,
    });
  });

  test("shows and turns off an existing codex-tool-bridge even without capability announcement", async () => {
    mocks.getOpenAIProviders.mockImplementation(async () => [
      {
        name: "Relay",
        baseUrl: "https://relay.example/v1",
        apiKeyEntries: [{ apiKey: "sk-relay-1234567890" }],
        codexToolBridge: true,
      },
    ]);
    const user = userEvent.setup();
    renderPage("/access/ai-providers/openai/0");

    const dialog = await screen.findByRole("dialog");
    const toggle = within(dialog).getByRole("switch", { name: /Codex 工具桥/ });
    expect(toggle).toBeChecked();

    await user.click(toggle);
    await user.click(within(dialog).getByRole("button", { name: /保存/ }));

    await waitFor(() => expect(mocks.saveOpenAIProviders).toHaveBeenCalledTimes(1));
    expect(mocks.saveOpenAIProviders.mock.calls[0]?.[0]?.[0]).not.toHaveProperty("codexToolBridge");
  });

  test("hides codex-tool-bridge on an older OpenCode Go backend and omits it from PATCH", async () => {
    mocks.getOpenCodeGoConfigs.mockImplementation(async () => [
      { name: "Go Main", apiKey: "go-key-1234567890" },
    ]);
    const user = userEvent.setup();
    renderPage("/access/ai-providers/opencode-go/0");

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("tab", { name: /请求/ }));
    expect(within(dialog).queryByRole("button", { name: /^高级/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /保存/ }));
    await waitFor(() => expect(mocks.patchOpenCodeGoConfig).toHaveBeenCalledTimes(1));
    expect(mocks.patchOpenCodeGoConfig.mock.calls[0]?.[2]).toBeUndefined();
  });

  test("enables codex-tool-bridge on OpenCode Go when backend advertises support", async () => {
    rememberCodexToolBridgeSupport("opencode-go-api-key", {
      capabilities: { "codex-tool-bridge": true },
    });
    mocks.getOpenCodeGoConfigs.mockImplementation(async () => [
      { name: "Go Main", apiKey: "go-key-1234567890" },
    ]);
    const user = userEvent.setup();
    renderPage("/access/ai-providers/opencode-go/0");

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("tab", { name: /请求/ }));
    await user.click(within(dialog).getByRole("button", { name: /^高级/ }));
    await user.click(within(dialog).getByRole("switch", { name: /Codex 工具桥/ }));
    await user.click(within(dialog).getByRole("button", { name: /保存/ }));
    await waitFor(() => expect(mocks.patchOpenCodeGoConfig).toHaveBeenCalledTimes(1));
    expect(mocks.patchOpenCodeGoConfig.mock.calls[0]?.[2]).toEqual({ codexToolBridge: true });
  });

  test("shows and disables an existing codex-tool-bridge on OpenCode Go without capability announcement", async () => {
    mocks.getOpenCodeGoConfigs.mockImplementation(async () => [
      { name: "Go Main", apiKey: "go-key-1234567890", codexToolBridge: true },
    ]);
    const user = userEvent.setup();
    renderPage("/access/ai-providers/opencode-go/0");

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("tab", { name: /请求/ }));
    const toggle = within(dialog).getByRole("switch", { name: /Codex 工具桥/ });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    await user.click(within(dialog).getByRole("button", { name: /保存/ }));
    await waitFor(() => expect(mocks.patchOpenCodeGoConfig).toHaveBeenCalledTimes(1));
    expect(mocks.patchOpenCodeGoConfig.mock.calls[0]?.[2]).toEqual({ codexToolBridge: false });
  });
});
