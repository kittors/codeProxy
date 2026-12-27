import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { invalidateConfiguredModelAvailability } from "@features/model-availability";
import { ModelsPage } from "@pages/models/ModelsPage";
import { clearModelsPageSnapshots } from "@pages/models/modelsUtils";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
  apiKeyEntriesList: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@code-proxy/api-client", () => ({
  apiClient: {
    get: mocks.apiGet,
    post: mocks.apiPost,
    put: mocks.apiPut,
    delete: mocks.apiDelete,
  },
  apiKeyEntriesApi: {
    list: () => mocks.apiKeyEntriesList(),
  },
  // Old backends answer 404 for the pricing resync jobs: the page then says nothing more.
  modelsApi: { getPricingResyncJobs: async () => null },
  modelTestApi: {
    // Mirrors the real endpoints: the modal asks which probe shapes the model
    // supports, then runs one with management authority and no API key.
    getOptions: (model: string) => mocks.apiGet("/models/test/options", { params: { model } }),
    run: (input: Record<string, unknown>) => mocks.apiPost("/models/test", input),
    getTask: (taskId: string) => mocks.apiGet(`/models/test/${taskId}`),
  },
  detectApiBaseFromLocation: () => "http://localhost:8317",
  normalizeApiBase: (base: string) => String(base || "http://localhost:8317").replace(/\/+$/, ""),
  authFilesApi: {
    list: () => mocks.apiGet("/auth-files"),
    getModelsForAuthFile: async (name: string) => {
      const payload = await mocks.apiGet("/auth-files/models", { params: { name } });
      const record =
        payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      return {
        models: Array.isArray(record.models) ? record.models : [],
        source: typeof record.source === "string" ? String(record.source) : "registry",
      };
    },
    getModelDefinitions: async (channel: string) => {
      const normalizedChannel = String(channel ?? "")
        .trim()
        .toLowerCase();
      const payload = await mocks.apiGet(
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
      const payload = await mocks.apiGet("/openai-compatibility");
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
}));

function extractList(payload: unknown, key: string): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const value = record[key] ?? record.items ?? record.data;
  return Array.isArray(value) ? value : [];
}

async function normalizeProviderConfigs(path: string, key: string) {
  const payload = await mocks.apiGet(path);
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

function renderPage() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <ModelsPage />
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe("ModelsPage", () => {
  let ownerPresetItems: Array<{
    value: string;
    label: string;
    description: string;
    enabled?: boolean;
  }>;

  beforeEach(async () => {
    await i18n.changeLanguage("en");
    window.localStorage.clear();
    ownerPresetItems = [
      { value: "openai", label: "OpenAI", description: "OpenAI official models" },
      { value: "anthropic", label: "Anthropic", description: "Claude models" },
      { value: "acme-ai", label: "Acme AI", description: "Private preset owner" },
    ];
    mocks.apiGet.mockReset();
    mocks.apiPost.mockReset();
    mocks.apiPut.mockReset();
    mocks.apiDelete.mockReset();
    mocks.apiKeyEntriesList.mockReset();
    mocks.fetch.mockReset();
    mocks.apiKeyEntriesList.mockResolvedValue([
      {
        key: "sk-test-unrestricted",
        name: "test-key",
        disabled: false,
        "allowed-channels": [],
      },
    ]);
    mocks.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          choices: [{ message: { content: "Sunny in Los Angeles." } }],
        }),
    });
    vi.stubGlobal("fetch", mocks.fetch);
    invalidateConfiguredModelAvailability();
    clearModelsPageSnapshots();
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [
            {
              id: "gpt-image-2",
              owned_by: "openai",
              description: "Image generation model billed per invocation",
              enabled: true,
              input_modalities: ["text"],
              output_modalities: ["image"],
              supports_vision: false,
              sources: [
                {
                  label: "openai · Primary OpenAI",
                  provider: "openai",
                  channel: "Primary OpenAI",
                  client_id: "openai-primary",
                },
              ],
              pricing: {
                mode: "call",
                price_per_call: 0.04,
              },
            },
            {
              id: "qwen3.5-plus",
              owned_by: "qwen",
              description: "Vision capable model",
              enabled: true,
              input_modalities: ["text", "image"],
              output_modalities: ["text"],
              supports_vision: true,
              sources: [
                {
                  label: "qwen · Qwen Cloud",
                  provider: "qwen",
                  channel: "Qwen Cloud",
                  client_id: "qwen-cloud",
                },
              ],
              pricing: {
                mode: "token",
                input_price_per_million: 1,
                output_price_per_million: 3,
              },
            },
          ],
          active_metadata: [
            {
              id: "gpt-image-2",
              owned_by: "openai",
              description: "Image generation model billed per invocation",
              enabled: true,
              input_modalities: ["text"],
              output_modalities: ["image"],
              supports_vision: false,
              pricing: {
                mode: "call",
                price_per_call: 0.04,
              },
            },
            {
              id: "qwen3.5-plus",
              owned_by: "qwen",
              description: "Vision capable model",
              enabled: true,
              input_modalities: ["text", "image"],
              output_modalities: ["text"],
              supports_vision: true,
              pricing: {
                mode: "token",
                input_price_per_million: 1,
                output_price_per_million: 3,
              },
            },
          ],
        });
      }
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({
          data: [
            {
              id: "gpt-image-2",
              owned_by: "openai",
              description: "Image generation model billed per invocation",
              enabled: true,
              input_modalities: ["text"],
              output_modalities: ["image"],
              supports_vision: false,
              pricing: {
                mode: "call",
                price_per_call: 0.04,
              },
            },
            {
              id: "qwen3.5-plus",
              owned_by: "qwen",
              description: "Vision capable model",
              enabled: true,
              input_modalities: ["text", "image"],
              output_modalities: ["text"],
              supports_vision: true,
              pricing: {
                mode: "token",
                input_price_per_million: 1,
                output_price_per_million: 3,
              },
            },
          ],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            {
              id: "seed-only-model",
              owned_by: "openai",
              description: "Seeded model library entry",
              enabled: true,
              source: "seed",
              input_modalities: ["text"],
              output_modalities: ["text"],
              supports_vision: false,
              pricing: {
                mode: "token",
                input_price_per_million: 1,
                output_price_per_million: 3,
              },
            },
          ],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({ files: [] });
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
      if (path === "/model-owner-presets") {
        return Promise.resolve({
          data: ownerPresetItems,
        });
      }
      if (path === "/model-openrouter-sync") {
        return Promise.resolve({
          enabled: false,
          interval_minutes: 1440,
          last_sync_at: "2026-04-29T04:30:00Z",
          last_success_at: "2026-04-29T04:30:00Z",
          last_seen: 20,
          last_added: 2,
          last_skipped: 18,
          running: false,
        });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 12.34 } });
      }
      return Promise.resolve({});
    });
    mocks.apiPost.mockResolvedValue({ status: "ok" });
    mocks.apiPut.mockImplementation(
      (path: string, payload: { items?: typeof ownerPresetItems }) => {
        if (path === "/model-owner-presets" && Array.isArray(payload.items)) {
          ownerPresetItems = payload.items;
        }
        return Promise.resolve({ status: "ok" });
      },
    );
    mocks.apiDelete.mockResolvedValue({ status: "ok" });
  });

  test("loads database-backed model configs and renders per-call pricing", async () => {
    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    expect(screen.getByText("Image generation model billed per invocation")).toBeInTheDocument();
    expect(screen.getByText("$0.04 / call")).toBeInTheDocument();
    expect(mocks.apiGet).toHaveBeenCalledWith("/model-configs?scope=active");
    expect(screen.queryByText("seed-only-model")).not.toBeInTheDocument();
  });

  test("does not render the model request paths column", async () => {
    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Paths" })).not.toBeInTheDocument();
  });

  test("renders model capability badges from modality metadata", async () => {
    renderPage();

    const imageModelCell = await screen.findByText("gpt-image-2");
    const imageModelRow = imageModelCell.closest("tr");
    expect(imageModelRow).not.toBeNull();
    expect(within(imageModelRow!).getByText("Image")).toBeInTheDocument();
    expect(within(imageModelRow!).queryByText("Text")).not.toBeInTheDocument();

    expect(await screen.findByText("qwen3.5-plus")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Capabilities" })).toBeInTheDocument();
    expect(screen.getByText("Vision")).toBeInTheDocument();
    expect(screen.getByText("Image")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    expect(await screen.findByText("seed-only-model")).toBeInTheDocument();
    expect(screen.getByText("Text")).toBeInTheDocument();
  });

  test("renders active models as an availability list without deletion selection controls", async () => {
    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    expect(screen.queryByLabelText("Select all visible models")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Select gpt-image-2")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete gpt-image-2" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete selected/ })).not.toBeInTheDocument();
  });

  test("shows enabled/disabled status badges and sticky action icons", async () => {
    renderPage();

    const modelCell = await screen.findByText("gpt-image-2");
    const row = modelCell.closest("tr");
    expect(row).not.toBeNull();
    expect(within(row!).getByText(/^Enabled$/i)).toBeInTheDocument();
    expect(within(row!).queryByText(/^Priced$/i)).not.toBeInTheDocument();
    expect(within(row!).getByRole("button", { name: "Click to disable" })).toBeInTheDocument();
    expect(within(row!).getByRole("button", { name: "Test gpt-image-2" })).toBeInTheDocument();
    expect(within(row!).getByRole("button", { name: "Edit gpt-image-2" })).toBeInTheDocument();
  });

  test("toggles model enabled state from the power action", async () => {
    renderPage();
    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();

    const disableButtons = screen.getAllByRole("button", { name: "Click to disable" });
    await userEvent.click(disableButtons[0]!);

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        "/model-configs/gpt-image-2",
        expect.objectContaining({
          id: "gpt-image-2",
          enabled: false,
        }),
      );
    });
  });

  test("opens the model test modal with default prompt and channel options", async () => {
    renderPage();
    expect(await screen.findByText("qwen3.5-plus")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Test qwen3.5-plus" }));

    const dialog = await screen.findByRole("dialog", { name: /test model/i });
    expect(within(dialog).getByLabelText(/test prompt/i)).toHaveValue(
      "How is the weather in Los Angeles today?",
    );
    expect(within(dialog).getByText(/Qwen Cloud/i)).toBeInTheDocument();

    // The probe runs server-side with management authority. It used to pick one of
    // the tenant's API keys in the browser and call /v1 with it, which answered
    // whether that business identity may use the model rather than whether the
    // model is reachable — a key bound to a scope-restricted end user reported a
    // healthy model as unavailable.
    mocks.apiPost.mockResolvedValueOnce({
      ok: true,
      content: "Sunny in Los Angeles.",
      duration_ms: 42,
    });

    await userEvent.click(within(dialog).getByRole("button", { name: /^run /i }));

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        "/models/test",
        expect.objectContaining({ model: "qwen3.5-plus" }),
      );
    });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.apiKeyEntriesList).not.toHaveBeenCalled();
    expect(await within(dialog).findByText("Sunny in Los Angeles.")).toBeInTheDocument();
  });

  test("filters current models by auth-file model owner group mapping", async () => {
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/auth-group-model-owner-mappings") {
        return Promise.resolve({
          items: [{ auth_group: "claude", owner: "anthropic" }],
        });
      }
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({
          data: [
            {
              id: "claude-3-7-sonnet-latest",
              owned_by: "anthropic",
              description: "Mapped Claude model",
              enabled: true,
              source: "seed",
              pricing: { mode: "token" },
            },
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unmapped OpenAI model",
              enabled: true,
              source: "seed",
              pricing: { mode: "token" },
            },
          ],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            {
              id: "claude-3-7-sonnet-latest",
              owned_by: "anthropic",
              description: "Mapped Claude model",
              enabled: true,
              source: "seed",
              pricing: { mode: "token" },
            },
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unmapped OpenAI model",
              enabled: true,
              source: "seed",
              pricing: { mode: "token" },
            },
          ],
        });
      }
      if (path === "/auth-files") {
        return Promise.resolve({
          files: [{ name: "claude-account.json", type: "claude", disabled: false }],
        });
      }
      if (path === "/models/configured-availability") {
        return Promise.reject(new Error("configured availability unavailable"));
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
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });

    renderPage();

    expect(await screen.findByText("claude-3-7-sonnet-latest")).toBeInTheDocument();
    expect(screen.queryByText("gpt-should-not-leak")).not.toBeInTheDocument();
  });

  test("adds configured ai-provider models missing from active model configs", async () => {
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/models/configured-availability") {
        return Promise.reject(new Error("configured availability unavailable"));
      }
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({
          data: [
            {
              id: "gpt-should-not-leak",
              owned_by: "openai",
              description: "Unconfigured registry model",
              enabled: true,
              source: "seed",
              pricing: { mode: "token" },
            },
          ],
        });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({ data: [] });
      }
      if (path === "/auth-files") {
        return Promise.resolve({ files: [] });
      }
      if (path === "/claude-api-key") {
        return Promise.resolve([
          {
            "api-key": "sk-claude",
            name: "Claude Team",
            models: [{ name: "claude-raw-upstream", alias: "claude-main" }],
          },
        ]);
      }
      if (
        path === "/gemini-api-key" ||
        path === "/codex-api-key" ||
        path === "/vertex-api-key" ||
        path === "/openai-compatibility"
      ) {
        return Promise.resolve<unknown[]>([]);
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });

    renderPage();

    expect(await screen.findByText("claude-main")).toBeInTheDocument();
    expect(screen.queryByText("gpt-should-not-leak")).not.toBeInTheDocument();
  });

  test("loads the full model library only after switching to the library tab", async () => {
    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    expect(screen.queryByText("seed-only-model")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /owner management/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    expect(await screen.findByText("seed-only-model")).toBeInTheDocument();
    expect(screen.getByText("Seeded model library entry")).toBeInTheDocument();
    expect(await screen.findByTestId("owner-library-layout")).toBeInTheDocument();
    expect(screen.getByTestId("owner-sidebar-card")).toHaveTextContent(/model owners/i);
    expect(screen.getByTestId("model-library-card")).toHaveTextContent(/seed-only-model/i);
    expect(
      screen.queryByText(/pick an owner to filter the library, or maintain owner presets/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/browse seeded database model definitions/i)).not.toBeInTheDocument();
    expect(mocks.apiGet).toHaveBeenCalledWith("/model-configs?scope=library");
  });

  test("filters owner presets from the owner sidebar search", async () => {
    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    const ownerSidebar = await screen.findByTestId("owner-sidebar-card");
    await userEvent.type(within(ownerSidebar).getByPlaceholderText(/search owners/i), "acme");

    expect(within(ownerSidebar).getByText("Acme AI")).toBeInTheDocument();
    expect(within(ownerSidebar).queryByText("OpenAI")).not.toBeInTheDocument();
    expect(within(ownerSidebar).queryByText("Anthropic")).not.toBeInTheDocument();
  });

  test("formats synced OpenRouter prices without floating point noise or provider prefixes", async () => {
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({ data: [] });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({
          data: [
            {
              id: "kimi-latest",
              owned_by: "moonshotai",
              description: "OpenRouter alias model",
              enabled: true,
              source: "openrouter",
              pricing: {
                mode: "token",
                input_price_per_million: 0.19999999999999998,
                output_price_per_million: 4.655,
                cached_price_per_million: 0.1463,
              },
            },
          ],
        });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({
          data: [{ value: "moonshotai", label: "Moonshot AI", description: "" }],
        });
      }
      if (path === "/model-openrouter-sync") {
        return Promise.resolve({
          enabled: false,
          interval_minutes: 1440,
          last_seen: 1,
          last_added: 1,
          last_updated: 0,
          last_skipped: 0,
          running: false,
        });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });

    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));

    expect(await screen.findByText("kimi-latest")).toBeInTheDocument();
    expect(screen.getByText("$0.2 / $4.655")).toBeInTheDocument();
    expect(screen.getByText("Cache $0.1463")).toBeInTheDocument();
    expect(screen.getAllByText("moonshotai").length).toBeGreaterThan(0);
    expect(screen.queryByText("~moonshotai")).not.toBeInTheDocument();
    expect(screen.queryByText("~moonshotai/kimi-latest")).not.toBeInTheDocument();
    expect(screen.queryByText(/\$0\.19999999999999998/)).not.toBeInTheDocument();
  });

  test("keeps the owner sidebar constrained while the owner list scrolls internally", async () => {
    ownerPresetItems = Array.from({ length: 32 }, (_, index) => ({
      value: `owner-${index + 1}`,
      label: `Owner ${index + 1}`,
      description: `Owner preset ${index + 1}`,
    }));

    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    const layout = await screen.findByTestId("owner-library-layout");
    const ownerSidebar = screen.getByTestId("owner-sidebar-card");
    const modelLibrary = screen.getByTestId("model-library-card");
    const ownerList = screen.getByTestId("owner-sidebar-list");

    expect(layout).toHaveClass("h-[calc(100dvh-300px)]", "min-h-[28rem]");
    expect(ownerSidebar).toHaveClass("h-full", "min-h-0");
    expect(modelLibrary).toHaveClass("h-full", "min-h-0");
    expect(ownerList).toHaveClass("min-h-0", "flex-1", "overflow-y-auto");
    expect(ownerList).toHaveClass("-mx-1", "px-1", "py-1", "overflow-x-hidden");
    expect(within(ownerList).getByText("Owner 32")).toBeInTheDocument();
  });

  test("reveals owner row actions with a smooth hover treatment", async () => {
    renderPage();

    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    const ownerSidebar = await screen.findByTestId("owner-sidebar-card");
    const editButton = within(ownerSidebar).getByRole("button", { name: /edit anthropic/i });
    const deleteButton = within(ownerSidebar).getByRole("button", { name: /delete anthropic/i });
    const ownerRow = editButton.parentElement?.parentElement as HTMLElement | null;

    expect(ownerRow).not.toBeNull();
    expect(ownerRow).toHaveClass("group/owner", "relative", "overflow-hidden");

    const countBadge = ownerRow!.querySelector('[data-flow-text="0 models"]')?.parentElement as HTMLElement;
    expect(countBadge).not.toBeNull();
    expect(countBadge).toHaveClass(
      "transition-transform",
      "group-hover/owner:-translate-x-16",
      "group-focus-within/owner:-translate-x-16",
    );

    const actionRail = editButton.parentElement as HTMLElement;
    expect(actionRail).toHaveClass(
      "absolute",
      "right-2",
      "opacity-0",
      "translate-x-3",
      "group-hover/owner:opacity-100",
      "group-hover/owner:translate-x-0",
      "group-focus-within/owner:opacity-100",
      "group-focus-within/owner:translate-x-0",
    );
    expect(editButton).toHaveClass("transition-[background-color,color,transform]");
    expect(deleteButton).toHaveClass("transition-[background-color,color,transform]");
  });

  test("deletes a model only after confirmation", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    expect(await screen.findByText("seed-only-model")).toBeInTheDocument();
    const modelRow = screen.getByText("seed-only-model").closest("tr");
    expect(modelRow).not.toBeNull();
    await userEvent.click(
      within(modelRow as HTMLElement).getByRole("button", { name: "More actions" }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: /delete seed-only-model/i }));

    const confirmDialog = await screen.findByRole("dialog", {
      name: /delete model configuration/i,
    });
    expect(within(confirmDialog).getByText(/seed-only-model/)).toBeInTheDocument();

    await userEvent.click(within(confirmDialog).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(mocks.apiDelete).toHaveBeenCalledWith("/model-configs/seed-only-model");
      expect(screen.queryByText("seed-only-model")).not.toBeInTheDocument();
    });
  });

  test("deletes selected model rows after checkbox selection and confirmation", async () => {
    const libraryModels = [
      {
        id: "seed-only-model",
        owned_by: "openai",
        description: "Seeded model library entry",
        enabled: true,
        source: "seed",
        pricing: {
          mode: "token",
          input_price_per_million: 1,
          output_price_per_million: 3,
        },
      },
      {
        id: "openrouter-model",
        owned_by: "anthropic",
        description: "OpenRouter synced entry",
        enabled: true,
        source: "openrouter",
        pricing: {
          mode: "token",
          input_price_per_million: 2,
          output_price_per_million: 8,
        },
      },
    ];
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({ data: [] });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({ data: libraryModels });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path === "/model-openrouter-sync") {
        return Promise.resolve({
          enabled: false,
          interval_minutes: 1440,
          last_seen: 2,
          last_added: 2,
          last_updated: 0,
          last_skipped: 0,
          running: false,
        });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });

    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    const libraryCard = await screen.findByTestId("model-library-card");

    // 勾选列是表格自己的（每行一个「Select row」）：按模型所在的行找它的勾选框。
    const seedRow = within(libraryCard).getByText("seed-only-model").closest("tr") as HTMLElement;
    await userEvent.click(within(seedRow).getByRole("checkbox", { name: "Select row" }));

    expect(
      libraryCard.querySelector('[data-grid-selection-bar] [data-flow-text="1 selected"]'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(libraryCard).getByRole("button", { name: /delete selected \(1\)/i }),
    );

    const confirmDialog = await screen.findByRole("dialog", { name: /delete selected models/i });
    expect(within(confirmDialog).getByText(/1 selected model/)).toBeInTheDocument();

    await userEvent.click(within(confirmDialog).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(mocks.apiDelete).toHaveBeenCalledWith("/model-configs/seed-only-model");
      expect(screen.queryByText("seed-only-model")).not.toBeInTheDocument();
    });
    expect(screen.getByText("openrouter-model")).toBeInTheDocument();
  });

  test("selects all filtered model rows from the table header checkbox", async () => {
    const libraryModels = [
      {
        id: "gpt-5.5",
        owned_by: "openai",
        description: "OpenAI model",
        enabled: true,
        source: "openrouter",
        pricing: { mode: "token", input_price_per_million: 1, output_price_per_million: 3 },
      },
      {
        id: "claude-sonnet-4-6",
        owned_by: "anthropic",
        description: "Claude model",
        enabled: true,
        source: "openrouter",
        pricing: { mode: "token", input_price_per_million: 3, output_price_per_million: 15 },
      },
    ];
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({ data: [] });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({ data: libraryModels });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path === "/model-openrouter-sync") {
        return Promise.resolve({
          enabled: false,
          interval_minutes: 1440,
          last_seen: 2,
          last_added: 2,
          last_updated: 0,
          last_skipped: 0,
          running: false,
        });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });

    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    const libraryCard = await screen.findByTestId("model-library-card");

    // 表头勾选框只管当前可见（筛选后）的行。
    await userEvent.click(
      within(libraryCard).getByRole("checkbox", { name: "Select all rows on this page" }),
    );

    expect(
      libraryCard.querySelector('[data-grid-selection-bar] [data-flow-text="2 selected"]'),
    ).toBeInTheDocument();
    const rowBox = (model: string) =>
      within(within(libraryCard).getByText(model).closest("tr") as HTMLElement).getByRole(
        "checkbox",
        { name: "Select row" },
      );
    expect(rowBox("gpt-5.5")).toBeChecked();
    expect(rowBox("claude-sonnet-4-6")).toBeChecked();
  });

  test("saves model id, description, enabled state, pricing mode, and per-call price", async () => {
    renderPage();

    await screen.findByText("gpt-image-2");
    await userEvent.click(screen.getByRole("button", { name: /edit gpt-image-2/i }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText(/model id/i));
    await userEvent.type(within(dialog).getByLabelText(/model id/i), "gpt-image-2-hd");
    await userEvent.clear(within(dialog).getByLabelText(/description/i));
    await userEvent.type(within(dialog).getByLabelText(/description/i), "Updated image model");
    // 计费方式是分段控件（单选），不再是下拉框。
    await userEvent.click(
      within(within(dialog).getByRole("radiogroup", { name: /pricing mode/i })).getByRole("radio", {
        name: /per call/i,
      }),
    );
    await userEvent.clear(within(dialog).getByLabelText(/price per call/i));
    await userEvent.type(within(dialog).getByLabelText(/price per call/i), "0.08");
    await userEvent.click(within(dialog).getByRole("switch", { name: /enabled/i }));
    await userEvent.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith("/model-configs/gpt-image-2", {
        id: "gpt-image-2-hd",
        owned_by: "openai",
        description: "Updated image model",
        enabled: false,
        pricing: {
          mode: "call",
          price_per_call: 0.08,
        },
      });
    });
  });

  test("asks whether to recompute logged costs only when the price changes, and sends the choice", async () => {
    renderPage();

    await screen.findByText("qwen3.5-plus");
    await userEvent.click(screen.getByRole("button", { name: /edit qwen3.5-plus/i }));
    const dialog = await screen.findByRole("dialog");
    const recompute = () => within(dialog).queryByRole("checkbox", { name: /recompute the costs of the last 7 days/i });
    expect(recompute()).not.toBeInTheDocument();

    const input = within(dialog).getByLabelText(/input price/i);
    await userEvent.clear(input);
    await userEvent.type(input, "2");
    expect(recompute()).toBeInTheDocument();
    expect(recompute()).not.toBeChecked();

    // Back to the old price: nothing to recompute.
    await userEvent.clear(input);
    await userEvent.type(input, "1");
    expect(recompute()).not.toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, "2");
    await userEvent.click(recompute()!);
    await userEvent.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        "/model-configs/qwen3.5-plus",
        expect.objectContaining({ resync_history: "reprice_7d" }),
      );
    });
  });

  test("lets users choose preset owners or add a new owner from the owner dropdown", async () => {
    renderPage();

    await screen.findByText("gpt-image-2");
    await userEvent.click(screen.getByRole("button", { name: /edit gpt-image-2/i }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox", { name: /owner/i }));

    expect(await screen.findByRole("option", { name: "OpenAI" })).toBeInTheDocument();
    expect(await screen.findByRole("option", { name: "Anthropic" })).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText(/search or create owner/i), "new-owner");
    await userEvent.click(await screen.findByRole("option", { name: /create "new-owner"/i }));
    await userEvent.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        "/model-configs/gpt-image-2",
        expect.objectContaining({
          owned_by: "new-owner",
        }),
      );
    });
  });

  test("lets users choose a preset owner when adding a model", async () => {
    renderPage();

    await screen.findByText("gpt-image-2");
    await userEvent.click(screen.getByRole("button", { name: /new model/i }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/model id/i), "claude-sonnet-4.5");
    await userEvent.click(within(dialog).getByRole("combobox", { name: /owner/i }));
    await userEvent.click(await screen.findByRole("option", { name: "Anthropic" }));
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        "/model-configs",
        expect.objectContaining({
          id: "claude-sonnet-4.5",
          owned_by: "anthropic",
        }),
      );
    });
  });

  test("searches all library models by model id while adding from a selected owner", async () => {
    const libraryModels = [
      {
        id: "gpt-5.5",
        owned_by: "openai",
        description: "Reusable OpenAI model",
        enabled: true,
        source: "openrouter",
        pricing: {
          mode: "token",
          input_price_per_million: 1.25,
          output_price_per_million: 10.5,
          cached_price_per_million: 0.25,
        },
      },
      {
        id: "claude-sonnet-4-6",
        owned_by: "anthropic",
        description: "Reusable Claude model",
        enabled: true,
        source: "openrouter",
        pricing: {
          mode: "token",
          input_price_per_million: 3,
          output_price_per_million: 15,
          cached_price_per_million: 0.3,
        },
      },
    ];
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({ data: [] });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({ data: libraryModels });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path === "/model-openrouter-sync") {
        return Promise.resolve({
          enabled: false,
          interval_minutes: 1440,
          last_seen: 2,
          last_added: 2,
          last_updated: 0,
          last_skipped: 0,
          running: false,
        });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });

    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    const ownerSidebar = await screen.findByTestId("owner-sidebar-card");
    await userEvent.click(within(ownerSidebar).getByRole("button", { name: /^openai/i }));
    const libraryCard = await screen.findByTestId("model-library-card");
    await userEvent.click(within(libraryCard).getByRole("button", { name: /new model/i }));

    const dialog = await screen.findByRole("dialog", { name: /new model/i });
    const modelIdInput = within(dialog).getByRole("combobox", { name: /model id/i });
    await userEvent.click(modelIdInput);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await userEvent.type(modelIdInput, "claude");
    await userEvent.click(await screen.findByRole("option", { name: /claude-sonnet-4-6/i }));

    expect(within(dialog).getByRole("combobox", { name: /owner/i })).toHaveTextContent("OpenAI");
    expect(within(dialog).getByLabelText(/description/i)).toHaveValue("Reusable Claude model");
    // 价格框改成带小数键盘的文本框（滚轮不会误改数值），值是字符串。
    expect(within(dialog).getByLabelText(/input price/i)).toHaveValue("3");
    expect(within(dialog).getByLabelText(/output price/i)).toHaveValue("15");
    expect(within(dialog).getByLabelText(/cache read price/i)).toHaveValue("0.3");
  });

  test("keeps a model added from the model library after refreshing that tab", async () => {
    const libraryModels = [
      {
        id: "seed-only-model",
        owned_by: "openai",
        description: "Seeded model library entry",
        enabled: true,
        source: "seed",
        pricing: {
          mode: "token",
          input_price_per_million: 1,
          output_price_per_million: 3,
        },
      },
    ];
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return Promise.resolve({ data: [] });
      }
      if (path === "/model-configs?scope=library") {
        return Promise.resolve({ data: libraryModels });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 0 } });
      }
      return Promise.resolve({});
    });
    mocks.apiPost.mockImplementation((path: string, payload: Record<string, unknown>) => {
      if (path === "/model-configs?scope=library") {
        libraryModels.push({
          ...(payload as (typeof libraryModels)[number]),
          source: "seed",
        });
      }
      return Promise.resolve({ status: "ok" });
    });

    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    const libraryCard = await screen.findByTestId("model-library-card");

    await userEvent.click(within(libraryCard).getByRole("button", { name: /new model/i }));
    const dialog = await screen.findByRole("dialog", { name: /new model/i });
    await userEvent.type(within(dialog).getByLabelText(/model id/i), "custom-library-model");
    await userEvent.click(within(dialog).getByRole("combobox", { name: /owner/i }));
    await userEvent.click(await screen.findByRole("option", { name: "Anthropic" }));
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        "/model-configs?scope=library",
        expect.objectContaining({
          id: "custom-library-model",
          owned_by: "anthropic",
        }),
      );
    });

    const refreshButton = within(libraryCard).getByRole("button", { name: /refresh/i });
    const libraryFetchesBeforeRefresh = mocks.apiGet.mock.calls.filter(
      ([path]) => path === "/model-configs?scope=library",
    ).length;
    await userEvent.click(refreshButton);
    await waitFor(() => {
      expect(
        mocks.apiGet.mock.calls.filter(([path]) => path === "/model-configs?scope=library").length,
      ).toBeGreaterThan(libraryFetchesBeforeRefresh);
    });
    await waitFor(() => expect(refreshButton).not.toBeDisabled());

    expect(screen.getByText("custom-library-model")).toBeInTheDocument();
  });

  test("syncs OpenRouter models from the library tab and refreshes the library list", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    const libraryCard = await screen.findByTestId("model-library-card");

    expect(mocks.apiGet).toHaveBeenCalledWith("/model-openrouter-sync");
    expect(within(libraryCard).getByText(/seen 20/i)).toBeInTheDocument();

    const libraryFetchesBeforeSync = mocks.apiGet.mock.calls.filter(
      ([path]) => path === "/model-configs?scope=library",
    ).length;

    mocks.apiPost.mockResolvedValueOnce({
      status: "ok",
      result: { seen: 21, added: 1, skipped: 20 },
      state: {
        enabled: false,
        interval_minutes: 1440,
        last_sync_at: "2026-04-29T05:00:00Z",
        last_success_at: "2026-04-29T05:00:00Z",
        last_seen: 21,
        last_added: 1,
        last_skipped: 20,
        running: false,
      },
    });

    await userEvent.click(within(libraryCard).getByRole("button", { name: /sync openrouter/i }));

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith("/model-openrouter-sync/run");
    });
    await waitFor(() => {
      expect(
        mocks.apiGet.mock.calls.filter(([path]) => path === "/model-configs?scope=library").length,
      ).toBeGreaterThan(libraryFetchesBeforeSync);
    });
    expect(within(libraryCard).getByText(/added 1/i)).toBeInTheDocument();
  });

  test("updates OpenRouter automatic sync settings from the library tab", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("tab", { name: /model library/i }));
    const libraryCard = await screen.findByTestId("model-library-card");

    const intervalInput = await within(libraryCard).findByLabelText(/sync interval/i);
    await userEvent.clear(intervalInput);
    await userEvent.type(intervalInput, "12");

    mocks.apiPut.mockResolvedValueOnce({
      enabled: true,
      interval_minutes: 720,
      last_sync_at: "2026-04-29T04:30:00Z",
      last_success_at: "2026-04-29T04:30:00Z",
      last_seen: 20,
      last_added: 2,
      last_skipped: 18,
      running: false,
    });

    await userEvent.click(within(libraryCard).getByRole("switch", { name: /automatic sync/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith("/model-openrouter-sync", {
        enabled: true,
        interval_minutes: 720,
      });
    });
    expect(intervalInput).toHaveValue(12);
  });

  test("maintains owner presets from the model library with an add-owner dialog", async () => {
    renderPage();

    await screen.findByText("gpt-image-2");
    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    const ownerSidebar = await screen.findByTestId("owner-sidebar-card");
    expect(within(ownerSidebar).getByText("Acme AI")).toBeInTheDocument();

    await userEvent.click(within(ownerSidebar).getByRole("button", { name: /new owner/i }));
    const ownerDialog = await screen.findByRole("dialog", { name: /new owner/i });
    await userEvent.type(within(ownerDialog).getByLabelText(/owner value/i), "new-lab");
    await userEvent.type(within(ownerDialog).getByLabelText(/owner label/i), "New Lab");
    await userEvent.click(within(ownerDialog).getByRole("button", { name: /^create$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        "/model-owner-presets",
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({ value: "new-lab", label: "New Lab" }),
          ]),
        }),
      );
    });

    await userEvent.click(screen.getByRole("tab", { name: /active models/i }));
    await userEvent.click(screen.getByRole("button", { name: /new model/i }));
    const modelDialog = await screen.findByRole("dialog", { name: /new model/i });
    await userEvent.click(within(modelDialog).getByRole("combobox", { name: /owner/i }));

    expect(await screen.findByRole("option", { name: "Acme AI" })).toBeInTheDocument();
    expect(await screen.findByRole("option", { name: "New Lab" })).toBeInTheDocument();
  });

  test("deletes an owner preset only after confirmation", async () => {
    renderPage();

    await screen.findByText("gpt-image-2");
    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));

    const ownerSidebar = await screen.findByTestId("owner-sidebar-card");
    await userEvent.click(within(ownerSidebar).getByRole("button", { name: /delete acme ai/i }));

    const confirmDialog = await screen.findByRole("dialog", {
      name: /delete owner preset/i,
    });
    expect(within(confirmDialog).getByText(/Acme AI/)).toBeInTheDocument();

    await userEvent.click(within(confirmDialog).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        "/model-owner-presets",
        expect.objectContaining({
          items: expect.not.arrayContaining([expect.objectContaining({ value: "acme-ai" })]),
        }),
      );
    });
  });

  test("soft-refreshes the active table without clearing rows or blocking the UI", async () => {
    // Hold the release callback on an object so TS does not narrow the outer binding to never.
    const deferred: { release: (() => void) | null } = { release: null };
    let activeConfigCalls = 0;
    const sampleConfig = {
      data: [
        {
          id: "gpt-image-2",
          owned_by: "openai",
          description: "Image generation model billed per invocation",
          enabled: true,
          pricing: { mode: "call" as const, price_per_call: 0.04 },
        },
      ],
    };

    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [
            {
              id: "gpt-image-2",
              owned_by: "openai",
              description: "Image generation model billed per invocation",
              enabled: true,
              pricing: { mode: "call", price_per_call: 0.04 },
            },
          ],
        });
      }
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        activeConfigCalls += 1;
        if (activeConfigCalls === 1) {
          return Promise.resolve(sampleConfig);
        }
        return new Promise<typeof sampleConfig>((resolve) => {
          deferred.release = () => resolve(sampleConfig);
        });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 12.34 } });
      }
      return Promise.resolve({});
    });

    renderPage();
    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();

    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    await userEvent.click(refreshButton);

    // Soft refresh must keep existing rows painted (no skeleton wipe).
    expect(screen.getByText("gpt-image-2")).toBeInTheDocument();
    expect(refreshButton).toBeDisabled();

    deferred.release?.();
    await waitFor(() => expect(refreshButton).not.toBeDisabled());
    expect(screen.getByText("gpt-image-2")).toBeInTheDocument();
  });

  test("repaints the active tab from session cache without a blocking skeleton", async () => {
    const { unmount } = renderPage();
    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();
    unmount();

    const deferred: { release: (() => void) | null } = { release: null };
    const sampleConfig = {
      data: [
        {
          id: "gpt-image-2",
          owned_by: "openai",
          description: "Image generation model billed per invocation",
          enabled: true,
          pricing: { mode: "call" as const, price_per_call: 0.04 },
        },
      ],
    };
    mocks.apiGet.mockImplementation((path: string) => {
      if (path === "/models/configured-availability") {
        return Promise.resolve({
          scoped: true,
          data: [
            {
              id: "gpt-image-2",
              owned_by: "openai",
              description: "Image generation model billed per invocation",
              enabled: true,
              pricing: { mode: "call", price_per_call: 0.04 },
            },
          ],
        });
      }
      if (path === "/model-configs?scope=active" || path === "/model-configs") {
        return new Promise<typeof sampleConfig>((resolve) => {
          deferred.release = () => resolve(sampleConfig);
        });
      }
      if (path === "/model-owner-presets") {
        return Promise.resolve({ data: ownerPresetItems });
      }
      if (path.startsWith("/usage/logs")) {
        return Promise.resolve({ stats: { total_cost: 12.34 } });
      }
      return Promise.resolve({});
    });

    renderPage();
    // Session snapshot should paint immediately on remount.
    expect(screen.getByText("gpt-image-2")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: /loading/i })).not.toBeInTheDocument();

    deferred.release?.();
    await waitFor(() => expect(screen.getByText("gpt-image-2")).toBeInTheDocument());
  });

  test("does not re-fetch usage totals on every tab switch after the first load", async () => {
    renderPage();
    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();

    await waitFor(() => {
      expect(mocks.apiGet.mock.calls.some(([path]) => String(path).startsWith("/usage/logs"))).toBe(
        true,
      );
    });
    const usageCallsAfterActive = mocks.apiGet.mock.calls.filter(([path]) =>
      String(path).startsWith("/usage/logs"),
    ).length;

    await userEvent.click(screen.getByRole("tab", { name: /model library/i }));
    await screen.findByTestId("model-library-card");
    await userEvent.click(screen.getByRole("tab", { name: /active models/i }));
    expect(await screen.findByText("gpt-image-2")).toBeInTheDocument();

    const usageCallsAfterTabSwitch = mocks.apiGet.mock.calls.filter(([path]) =>
      String(path).startsWith("/usage/logs"),
    ).length;
    expect(usageCallsAfterTabSwitch).toBe(usageCallsAfterActive);
  });
});
