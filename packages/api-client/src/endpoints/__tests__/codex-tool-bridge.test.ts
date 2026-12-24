import { beforeEach, describe, expect, test, vi } from "vitest";

const getMock = vi.fn();
const putMock = vi.fn();
const patchMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: { get: getMock, put: putMock, patch: patchMock, post: vi.fn(), delete: vi.fn() },
}));

describe("codex-tool-bridge capability and serialization", () => {
  beforeEach(async () => {
    getMock.mockReset();
    putMock.mockReset();
    patchMock.mockReset();
    putMock.mockResolvedValue({});
    patchMock.mockResolvedValue({});
    const { resetCodexToolBridgeSupport } = await import("../codex-tool-bridge");
    resetCodexToolBridgeSupport();
  });

  test("tracks capability independently for openai-compatibility and opencode-go-api-key", async () => {
    const { providersApi } = await import("../providers");
    const { isCodexToolBridgeSupported, subscribeCodexToolBridgeSupport } =
      await import("../codex-tool-bridge");

    const listener = vi.fn();
    const unsubscribe = subscribeCodexToolBridgeSupport(listener);

    getMock.mockResolvedValueOnce({
      "openai-compatibility": [],
      capabilities: { "codex-tool-bridge": true },
    });
    await providersApi.getOpenAIProviders();
    expect(isCodexToolBridgeSupported("openai-compatibility")).toBe(true);
    expect(isCodexToolBridgeSupported("opencode-go-api-key")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    // A different provider endpoint answering without the capability must not clear openai-compatibility.
    getMock.mockResolvedValueOnce({
      "opencode-go-api-key": [],
      capabilities: { "disable-cooling": true },
    });
    await providersApi.getOpenCodeGoConfigs();
    expect(isCodexToolBridgeSupported("openai-compatibility")).toBe(true);
    expect(isCodexToolBridgeSupported("opencode-go-api-key")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    getMock.mockResolvedValueOnce({
      "opencode-go-api-key": [],
      capabilities: { "codex-tool-bridge": true },
    });
    await providersApi.getOpenCodeGoConfigs();
    expect(isCodexToolBridgeSupported("opencode-go-api-key")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    getMock.mockResolvedValueOnce({ "openai-compatibility": [] });
    await providersApi.getOpenAIProviders();
    expect(isCodexToolBridgeSupported("openai-compatibility")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test("round-trips codex-tool-bridge on openai-compatibility and drops it when turned off", async () => {
    const { providersApi } = await import("../providers");
    const { carryRawRecord } = await import("../provider-raw");
    getMock.mockResolvedValue({
      "openai-compatibility": [
        { name: "Relay A", "base-url": "https://a.example/v1", "codex-tool-bridge": true },
        { name: "Relay B", "base-url": "https://b.example/v1" },
      ],
      capabilities: { "codex-tool-bridge": true },
    });

    const loaded = await providersApi.getOpenAIProviders();
    expect(loaded.map((item) => item.codexToolBridge)).toEqual([true, undefined]);

    await providersApi.saveOpenAIProviders([
      carryRawRecord({ ...loaded[0], codexToolBridge: undefined }, loaded[0]),
      carryRawRecord({ ...loaded[1], codexToolBridge: true }, loaded[1]),
    ]);
    const sent = putMock.mock.calls[0]?.[1] as Record<string, unknown>[];
    expect(sent[0]).not.toHaveProperty("codex-tool-bridge");
    expect(sent[1]["codex-tool-bridge"]).toBe(true);
  });

  test("patches codex-tool-bridge on opencode-go only when explicitly requested", async () => {
    const { providersApi } = await import("../providers");

    await providersApi.patchOpenCodeGoConfig(0, {
      apiKey: "",
      name: "Go Main",
      codexToolBridge: true,
    });
    expect(patchMock.mock.calls[0]?.[1].value).not.toHaveProperty("codex-tool-bridge");

    await providersApi.patchOpenCodeGoConfig(
      0,
      { apiKey: "", name: "Go Main", codexToolBridge: true },
      { codexToolBridge: true },
    );
    expect(patchMock.mock.calls[1]?.[1].value["codex-tool-bridge"]).toBe(true);

    await providersApi.patchOpenCodeGoConfig(
      0,
      { apiKey: "", name: "Go Main" },
      { codexToolBridge: false },
    );
    expect(patchMock.mock.calls[2]?.[1].value["codex-tool-bridge"]).toBe(false);
  });
});
