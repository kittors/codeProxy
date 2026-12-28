import { beforeEach, describe, expect, test, vi } from "vitest";

const getMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: {
    get: getMock,
  },
}));

describe("usage logs api", () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  test("normalizes null request log filter arrays at the API boundary", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      size: 50,
      filters: {
        api_keys: null,
        api_key_names: null,
        api_key_counts: null,
        models: null,
        channels: null,
      },
      stats: {
        total: 0,
        success_rate: 0,
        total_tokens: 0,
      },
    });

    await expect(usageApi.getUsageLogs({ page: 1, size: 50 })).resolves.toMatchObject({
      // A response that declares nothing is from a backend that predates the id filters
      // and loop protection.
      capabilities: { apiKeyIdFilters: false, loopGuard: false },
      filters: {
        api_key_ids: [],
        api_key_id_names: {},
        api_key_id_counts: {},
        api_keys: [],
        api_key_names: {},
        api_key_counts: {},
        models: [],
        channels: [],
        channel_options: [],
        guard_kinds: [],
      },
      stats: {
        total: 0,
        success_rate: 0,
        total_tokens: 0,
        total_cost: 0,
        cache_rate: 0,
      },
    });
    expect(getMock).toHaveBeenCalledWith("/usage/logs?page=1&size=50");
  });

  test("keeps whether the backend reports a cache hit rate", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    const base = { items: [], total: 0, page: 1, size: 50, filters: {} };

    // An older backend: cache_rate only, and no cache_hit_rate key at all.
    getMock.mockResolvedValueOnce({ ...base, stats: { total: 3, cache_rate: 91.2 } });
    const older = await usageApi.getUsageLogs({ page: 1, size: 50 });
    expect(older.stats.cache_rate).toBe(91.2);
    expect(Object.prototype.hasOwnProperty.call(older.stats, "cache_hit_rate")).toBe(false);

    // A newer backend over requests that reported nothing: null, not 0.
    getMock.mockResolvedValueOnce({
      ...base,
      stats: {
        total: 3,
        cache_rate: 0,
        cache_hit_rate: null,
        cache_read_tokens: 0,
        cache_write_tokens: 0,
      },
    });
    const unknown = await usageApi.getUsageLogs({ page: 1, size: 50 });
    expect(unknown.stats).toMatchObject({ cache_rate: 0, cache_hit_rate: null });

    getMock.mockResolvedValueOnce({
      ...base,
      stats: {
        total: 3,
        cache_rate: 45,
        cache_hit_rate: 45,
        cache_read_tokens: 900,
        cache_write_tokens: 1000,
      },
    });
    const known = await usageApi.getUsageLogs({ page: 1, size: 50 });
    expect(known.stats).toMatchObject({
      cache_hit_rate: 45,
      cache_read_tokens: 900,
      cache_write_tokens: 1000,
    });
  });

  test("preserves valid request counts and rejects malformed count maps", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock
      .mockResolvedValueOnce({
        filters: { api_key_counts: { "sk-primary": 42 } },
        stats: {},
      })
      .mockResolvedValueOnce({
        filters: { api_key_counts: { "sk-primary": "42" } },
        stats: {},
      });

    await expect(usageApi.getUsageLogs({})).resolves.toMatchObject({
      filters: { api_key_counts: { "sk-primary": 42 } },
    });
    await expect(usageApi.getUsageLogs({})).resolves.toMatchObject({
      filters: { api_key_counts: {} },
    });
  });

  test("reads the key facet by id from a backend that declares the id filters", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({
      items: [],
      total: 0,
      capabilities: { "api-key-id-filters": true },
      filters: {
        api_key_ids: ["key-primary", "__system__"],
        api_key_id_names: { "key-primary": "Primary" },
        api_key_id_counts: { "key-primary": 12, __system__: 3 },
        // Not something a current backend sends; ignored rather than trusted.
        api_keys: ["sk-should-not-be-here-0001"],
        api_key_names: { "sk-should-not-be-here-0001": "Leak" },
        api_key_counts: { "sk-should-not-be-here-0001": 1 },
      },
      stats: {},
    });

    const result = await usageApi.getUsageLogs({});

    expect(result.capabilities).toEqual({
      apiKeyIdFilters: true,
      loopGuard: false,
      requestLogClients: false,
    });
    expect(result.filters).toMatchObject({
      api_key_ids: ["key-primary", "__system__"],
      api_key_id_names: { "key-primary": "Primary" },
      api_key_id_counts: { "key-primary": 12, __system__: 3 },
      api_keys: [],
      api_key_names: {},
      api_key_counts: {},
    });
  });

  test("declares the id filters only on an explicit true", async () => {
    const { readUsageLogsCapabilities } = await import("@code-proxy/api-client/endpoints/usage");

    expect(readUsageLogsCapabilities({ "api-key-id-filters": true })).toEqual({
      apiKeyIdFilters: true,
      loopGuard: false,
      requestLogClients: false,
    });
    for (const value of [undefined, null, "yes", [], {}, { "api-key-id-filters": "true" }]) {
      expect(readUsageLogsCapabilities(value)).toEqual({
        apiKeyIdFilters: false,
        loopGuard: false,
        requestLogClients: false,
      });
    }
  });

  // An older backend ignores guard_kind and would answer every request, so the panel
  // only asks after a response declared the capability.
  test("declares loop protection only on an explicit true, independently of the id filters", async () => {
    const { readUsageLogsCapabilities } = await import("@code-proxy/api-client/endpoints/usage");

    expect(readUsageLogsCapabilities({ "loop-guard": true })).toEqual({
      apiKeyIdFilters: false,
      loopGuard: true,
      requestLogClients: false,
    });
    expect(
      readUsageLogsCapabilities({ "api-key-id-filters": true, "loop-guard": true }),
    ).toEqual({ apiKeyIdFilters: true, loopGuard: true, requestLogClients: false });
    for (const value of [undefined, null, "yes", [], {}, { "loop-guard": "true" }, { "loop-guard": 1 }]) {
      expect(readUsageLogsCapabilities(value).loopGuard).toBe(false);
    }
  });

  test("sends loop protection kinds as repeated guard_kind parameters", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({ filters: {}, stats: {} });

    await usageApi.getUsageLogs({ guard_kinds: ["reply_loop", " tool_loop ", "reply_loop", ""] });
    await usageApi.getUsageLogs({ guard_kinds: [] });
    await usageApi.getUsageLogs({ page: 2, guard_kinds: ["tool_loop"], statuses: ["failed"] });

    expect(getMock).toHaveBeenNthCalledWith(
      1,
      "/usage/logs?guard_kind=reply_loop&guard_kind=tool_loop",
    );
    expect(getMock).toHaveBeenNthCalledWith(2, "/usage/logs");
    expect(getMock).toHaveBeenNthCalledWith(
      3,
      "/usage/logs?page=2&status=failed&guard_kind=tool_loop",
    );
  });

  test("reads the loop protection facet and keeps each row's guard_kind", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({
      items: [
        { id: 1, failed: true, guard_kind: "tool_loop" },
        { id: 2, failed: false },
      ],
      capabilities: { "loop-guard": true },
      filters: { guard_kinds: ["reply_loop", "tool_loop", 7, null] },
      stats: {},
    });

    const result = await usageApi.getUsageLogs({});

    expect(result.capabilities.loopGuard).toBe(true);
    // Only strings are kinds; anything else a backend might send is dropped.
    expect(result.filters.guard_kinds).toEqual(["reply_loop", "tool_loop"]);
    expect(result.items.map((item) => item.guard_kind)).toEqual(["tool_loop", undefined]);
  });

  test("treats a malformed loop protection facet as empty", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");

    for (const guard_kinds of [null, "tool_loop", { tool_loop: 1 }, 3]) {
      getMock.mockResolvedValue({ filters: { guard_kinds }, stats: {} });
      const result = await usageApi.getUsageLogs({});
      expect(result.filters.guard_kinds).toEqual([]);
    }
  });

  test("sends key ids as repeated api_key_id parameters and an empty pick as api_key_ids_empty", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({ filters: {}, stats: {} });

    await usageApi.getUsageLogs({ api_key_ids: ["key-a", " key-b ", "key-a", ""] });
    await usageApi.getUsageLogs({ api_key_ids_empty: true });

    expect(getMock).toHaveBeenNthCalledWith(1, "/usage/logs?api_key_id=key-a&api_key_id=key-b");
    expect(getMock).toHaveBeenNthCalledWith(2, "/usage/logs?api_key_ids_empty=1");
  });

  test("keeps the selectors a caller already holds for the older backends", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({ filters: {}, stats: {} });

    await usageApi.getUsageLogs({
      api_keys: ["sk-held-secret-0001"],
      api_keys_empty: false,
      end_user_id: "user-1",
    });

    expect(getMock).toHaveBeenCalledWith(
      "/usage/logs?end_user_id=user-1&api_key=sk-held-secret-0001",
    );
  });

  test("normalizes channel_options and falls back to legacy channels", async () => {
    const { usageApi, normalizeChannelOptions } =
      await import("@code-proxy/api-client/endpoints/usage");

    expect(normalizeChannelOptions(undefined, ["Codex", "Relay", "codex"])).toEqual([
      { value: "Codex", label: "Codex" },
      { value: "Relay", label: "Relay" },
    ]);

    getMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      size: 50,
      filters: {
        channels: ["yuan@example.com"],
        channel_options: [
          {
            value: "auth-codex",
            label: "yuan@example.com",
            provider: "codex",
            auth_type: "oauth",
            auth_index: "auth-codex",
          },
          {
            value: "auth-xai",
            label: "yuan@example.com",
            provider: "xai",
            auth_type: "oauth",
            auth_index: "auth-xai",
          },
        ],
      },
      stats: {},
    });

    const result = await usageApi.getUsageLogs({ page: 1, size: 50 });
    expect(result.filters.channel_options).toEqual([
      {
        value: "auth-codex",
        label: "yuan@example.com",
        provider: "codex",
        auth_type: "oauth",
        auth_index: "auth-codex",
      },
      {
        value: "auth-xai",
        label: "yuan@example.com",
        provider: "xai",
        auth_type: "oauth",
        auth_index: "auth-xai",
      },
    ]);
  });

  test("passes abort signals through to the API client", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    const controller = new AbortController();
    getMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 2,
      size: 50,
      filters: {},
      stats: {},
    });

    await usageApi.getUsageLogs({ page: 2 }, { signal: controller.signal });

    expect(getMock).toHaveBeenCalledWith("/usage/logs?page=2", {
      signal: controller.signal,
    });
  });
  // request-log-clients：行上带调用方三个字段，筛选项里有 client_names（"__unknown__" 代表没有客户端名的请求），
  // Agent 筛选走重复的 client_name 参数，和 model 一样。
  test("reads the Agent facet and sends the Agent filter like the model filter", async () => {
    const { usageApi, readUsageLogsCapabilities } = await import(
      "@code-proxy/api-client/endpoints/usage"
    );
    expect(readUsageLogsCapabilities({ "request-log-clients": true }).requestLogClients).toBe(true);
    expect(readUsageLogsCapabilities({ "request-log-clients": "true" }).requestLogClients).toBe(false);
    getMock.mockResolvedValue({
      items: [
        {
          id: 1,
          client_name: "claude-code",
          client_version: "2.1.3",
          user_agent: "claude-cli/2.1.3 (external, cli)",
        },
      ],
      total: 1,
      capabilities: { "request-log-clients": true },
      filters: {
        client_names: ["claude-code", "__unknown__", 7],
        client_name_counts: { "claude-code": 9, __unknown__: 2 },
      },
      stats: {},
    });
    const result = await usageApi.getUsageLogs({
      client_names: ["claude-code", "__unknown__", "claude-code"],
      client_names_empty: true,
    });
    expect(result.capabilities.requestLogClients).toBe(true);
    expect(result.filters.client_names).toEqual(["claude-code", "__unknown__"]);
    expect(result.filters.client_name_counts).toEqual({ "claude-code": 9, __unknown__: 2 });
    expect(result.items[0]).toMatchObject({ client_name: "claude-code", client_version: "2.1.3" });
    const path = String(getMock.mock.calls.at(-1)?.[0]);
    const query = new URLSearchParams(path.slice(path.indexOf("?") + 1));
    expect(query.getAll("client_name")).toEqual(["claude-code", "__unknown__"]);
    expect(query.get("client_names_empty")).toBe("1");
  });

  test("reads what every filter value comes to, and tells a backend without totals apart", async () => {
    const { usageApi } = await import("@code-proxy/api-client/endpoints/usage");
    getMock.mockResolvedValue({
      filters: {
        totals: {
          models: { "gpt-5": { requests: 12, cost: 3.5 }, odd: 7, partial: { requests: "3" } },
          channels: null,
        },
      },
      stats: {},
    });
    expect((await usageApi.getUsageLogs({})).filters.totals).toEqual({
      api_key_ids: {},
      models: { "gpt-5": { requests: 12, cost: 3.5 }, partial: { requests: 3, cost: 0 } },
      channels: {},
      client_names: {},
    });

    getMock.mockResolvedValue({ filters: { models: ["gpt-5"] }, stats: {} });
    expect((await usageApi.getUsageLogs({})).filters.totals).toBeUndefined();
  });
});
