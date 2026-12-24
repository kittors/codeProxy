import { apiClient } from "../client/client";
import {
  readDisableCooling,
  rememberChannelCoolingSupport,
  withDisableCoolingPatch,
} from "./channel-cooling";
import {
  readCodexToolBridge,
  rememberCodexToolBridgeSupport,
  withCodexToolBridgePatch,
} from "./codex-tool-bridge";
import type {
  BedrockAuthMode,
  BedrockProviderConfig,
  OpenAIProvider,
  OpenCodeGoUsageResponse,
  ProviderSimpleConfig,
} from "../dto/types";
import {
  extractArrayPayload,
  isRecord,
  normalizeApiKeyEntries,
  normalizeExcludedModels,
  normalizeHeaders,
  normalizeModels,
  normalizeString,
  serializeGeminiKey,
  serializeBedrockKey,
  serializeClineKey,
  serializeCommandCodeKey,
  serializeOllamaCloudKey,
  serializeOpenCodeGoKey,
  serializeOpenAIProvider,
  serializeProviderKey,
} from "./helpers";
import { withRawRecord } from "./provider-raw";

const isOauthBackedProviderRow = (item: Record<string, unknown>): boolean => {
  const accountType = normalizeString(
    item.account_type ?? item.accountType,
  )?.toLowerCase();
  if (accountType === "oauth") return true;

  const runtimeOnly = item.runtime_only ?? item.runtimeOnly;
  return (
    runtimeOnly === true ||
    (typeof runtimeOnly === "string" &&
      runtimeOnly.trim().toLowerCase() === "true")
  );
};

const normalizeClineBaseUrl = (value: unknown): string | undefined =>
  normalizeString(value)?.replace(/\/+$/g, "") || undefined;

const normalizeOllamaCloudBaseUrl = (value: unknown): string =>
  normalizeString(value)?.replace(/\/+$/g, "") || "https://ollama.com";

const normalizeCommandCodeBaseUrl = (value: unknown): string =>
  normalizeString(value)?.replace(/\/+$/g, "") ||
  "https://api.commandcode.ai/provider/v1";

const normalizeModelAccessExcludedModels = (
  value: unknown,
): string[] | undefined =>
  normalizeExcludedModels(value)?.some((model) => model.trim() === "*")
    ? ["*"]
    : undefined;

// 每个 get* 都用 withRawRecord 把后端返回的原始记录挂到读出的对象上：整表 PUT 不合并旧值，
// serializer 要靠它把面板没建模的字段（priority、cloak……）原样写回，见 provider-raw.ts。
// patch* 的 body 只写建模字段（keepUnmodeled: false）：PATCH 由后端保留没写的键。
export const providersApi = {
  async getGeminiKeys(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/gemini-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "gemini-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveGeminiKeys: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/gemini-api-key",
      configs.map((item) => serializeGeminiKey(item)),
    ),

  deleteGeminiKey: (apiKey: string) =>
    apiClient.delete("/gemini-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getCodexConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/codex-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "codex-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl) ?? undefined;
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveCodexConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/codex-api-key",
      configs.map((item) => serializeProviderKey(item)),
    ),

  deleteCodexConfig: (apiKey: string) =>
    apiClient.delete("/codex-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getOpenCodeGoConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/opencode-go-api-key");
    rememberChannelCoolingSupport(data);
    rememberCodexToolBridgeSupport("opencode-go-api-key", data);
    const list = extractArrayPayload(data, "opencode-go-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeModelAccessExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        const visionFallbackModel =
          normalizeString(
            item["vision-fallback-model"] ?? item.visionFallbackModel,
          ) ?? undefined;
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(item.disabled === true ? { disabled: true } : {}),
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...(visionFallbackModel ? { visionFallbackModel } : {}),
          ...readDisableCooling(item),
          ...readCodexToolBridge(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveOpenCodeGoConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/opencode-go-api-key",
      configs.map((item) => serializeOpenCodeGoKey(item)),
    ),

  patchOpenCodeGoConfig: (
    index: number,
    config: ProviderSimpleConfig,
    options?: { codexToolBridge?: boolean },
  ) =>
    apiClient.patch("/opencode-go-api-key", {
      index,
      value: withCodexToolBridgePatch(
        withDisableCoolingPatch(
          serializeOpenCodeGoKey(config, {
            includeApiKey: Boolean(config.apiKey.trim()),
            keepUnmodeled: false,
          }),
          config.disableCooling,
        ),
        options?.codexToolBridge,
      ),
    }),

  patchOpenCodeGoExcludedModels: (index: number, excludedModels: string[]) =>
    apiClient.patch("/opencode-go-api-key", {
      index,
      value: { "excluded-models": excludedModels },
    }),

  deleteOpenCodeGoConfig: (apiKey: string) =>
    apiClient.delete("/opencode-go-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getClineConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/cline-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "cline-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl =
          normalizeClineBaseUrl(item["base-url"] ?? item.baseUrl) ??
          "https://api.cline.bot/api/v1";
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeModelAccessExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        const visionFallbackModel =
          normalizeString(
            item["vision-fallback-model"] ?? item.visionFallbackModel,
          ) ?? undefined;
        const authCookie =
          normalizeString(item["auth-cookie"] ?? item.authCookie) ?? undefined;
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(item.disabled === true ? { disabled: true } : {}),
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          baseUrl,
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...(visionFallbackModel ? { visionFallbackModel } : {}),
          ...(authCookie ? { authCookie } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveClineConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/cline-api-key",
      configs.map((item) => serializeClineKey(item)),
    ),

  patchClineConfig: (index: number, config: ProviderSimpleConfig) =>
    apiClient.patch("/cline-api-key", {
      index,
      value: withDisableCoolingPatch(
        serializeClineKey(config, {
          includeApiKey: Boolean(config.apiKey.trim()),
          keepUnmodeled: false,
        }),
        config.disableCooling,
      ),
    }),

  patchClineExcludedModels: (index: number, excludedModels: string[]) =>
    apiClient.patch("/cline-api-key", {
      index,
      value: { "excluded-models": excludedModels },
    }),

  deleteClineConfig: (apiKey: string) =>
    apiClient.delete("/cline-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getOllamaCloudConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/ollama-cloud-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "ollama-cloud-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl = normalizeOllamaCloudBaseUrl(
          item["base-url"] ?? item.baseUrl,
        );
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeModelAccessExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        const visionFallbackModel =
          normalizeString(
            item["vision-fallback-model"] ?? item.visionFallbackModel,
          ) ?? undefined;
        const authCookie =
          normalizeString(item["auth-cookie"] ?? item.authCookie) ?? undefined;
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(item.disabled === true ? { disabled: true } : {}),
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          baseUrl,
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...(visionFallbackModel ? { visionFallbackModel } : {}),
          ...(authCookie ? { authCookie } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveOllamaCloudConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/ollama-cloud-api-key",
      configs.map((item) => serializeOllamaCloudKey(item)),
    ),

  patchOllamaCloudConfig: (index: number, config: ProviderSimpleConfig) =>
    apiClient.patch("/ollama-cloud-api-key", {
      index,
      value: withDisableCoolingPatch(
        serializeOllamaCloudKey(config, {
          includeApiKey: Boolean(config.apiKey.trim()),
          keepUnmodeled: false,
        }),
        config.disableCooling,
      ),
    }),

  patchOllamaCloudExcludedModels: (index: number, excludedModels: string[]) =>
    apiClient.patch("/ollama-cloud-api-key", {
      index,
      value: { "excluded-models": excludedModels },
    }),

  deleteOllamaCloudConfig: (apiKey: string) =>
    apiClient.delete("/ollama-cloud-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getCommandCodeConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/commandcode-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "commandcode-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl = normalizeCommandCodeBaseUrl(
          item["base-url"] ?? item.baseUrl,
        );
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeModelAccessExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        const visionFallbackModel =
          normalizeString(
            item["vision-fallback-model"] ?? item.visionFallbackModel,
          ) ?? undefined;
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(item.disabled === true ? { disabled: true } : {}),
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          baseUrl,
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...(visionFallbackModel ? { visionFallbackModel } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveCommandCodeConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/commandcode-api-key",
      configs.map((item) => serializeCommandCodeKey(item)),
    ),

  patchCommandCodeConfig: (index: number, config: ProviderSimpleConfig) =>
    apiClient.patch("/commandcode-api-key", {
      index,
      value: withDisableCoolingPatch(
        serializeCommandCodeKey(config, {
          includeApiKey: Boolean(config.apiKey.trim()),
          keepUnmodeled: false,
        }),
        config.disableCooling,
      ),
    }),

  patchCommandCodeExcludedModels: (index: number, excludedModels: string[]) =>
    apiClient.patch("/commandcode-api-key", {
      index,
      value: { "excluded-models": excludedModels },
    }),

  deleteCommandCodeConfig: (apiKey: string) =>
    apiClient.delete("/commandcode-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  // No auth-cookie: OpenCode Go reports rolling windows from the same API key
  // that serves inference, so usage never needs a browser session.
  queryOpenCodeGoUsage: (payload: {
    "proxy-id"?: string;
    "proxy-url"?: string;
    name?: string;
    "api-key"?: string;
    index?: number;
  }) =>
    apiClient.post<OpenCodeGoUsageResponse>(
      "/opencode-go-api-key/usage",
      payload,
    ),

  queryClineUsage: (payload: {
    "auth-cookie"?: string;
    "proxy-id"?: string;
    "proxy-url"?: string;
    name?: string;
    "api-key"?: string;
    index?: number;
  }) => apiClient.post<OpenCodeGoUsageResponse>("/cline-api-key/usage", payload),

  queryOllamaCloudUsage: (payload: {
    "auth-cookie"?: string;
    "proxy-id"?: string;
    "proxy-url"?: string;
    name?: string;
    "api-key"?: string;
    index?: number;
  }) =>
    apiClient.post<OpenCodeGoUsageResponse>(
      "/ollama-cloud-api-key/usage",
      payload,
    ),

  // No auth-cookie: Command Code reports plan windows from the same API key that
  // serves inference, so usage never needs a browser session.
  queryCommandCodeUsage: (payload: {
    "proxy-id"?: string;
    "proxy-url"?: string;
    name?: string;
    "api-key"?: string;
    index?: number;
  }) =>
    apiClient.post<OpenCodeGoUsageResponse>(
      "/commandcode-api-key/usage",
      payload,
    ),

  async getClaudeConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/claude-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "claude-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl) ?? undefined;
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        const skipAnthropicProcessing =
          item["skip-anthropic-processing"] === true ||
          item.skipAnthropicProcessing === true;
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...(skipAnthropicProcessing ? { skipAnthropicProcessing } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveClaudeConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/claude-api-key",
      configs.map((item) => serializeProviderKey(item)),
    ),

  deleteClaudeConfig: (apiKey: string) =>
    apiClient.delete("/claude-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getBedrockConfigs(): Promise<BedrockProviderConfig[]> {
    const data = await apiClient.get("/bedrock-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "bedrock-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const rawMode =
          normalizeString(item["auth-mode"] ?? item.authMode) ?? "sigv4";
        const authMode: BedrockAuthMode =
          rawMode === "apikey" || rawMode === "api_key" || rawMode === "api-key"
            ? "api-key"
            : "sigv4";
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        const accessKeyId =
          normalizeString(item["access-key-id"] ?? item.accessKeyId) ??
          undefined;
        const secretAccessKey =
          normalizeString(item["secret-access-key"] ?? item.secretAccessKey) ??
          undefined;
        const sessionToken =
          normalizeString(item["session-token"] ?? item.sessionToken) ??
          undefined;
        const credential =
          authMode === "api-key" ? apiKey : (accessKeyId ?? "");
        if (!credential) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const region = normalizeString(item.region) ?? undefined;
        const forceGlobal =
          item["force-global"] === true || item.forceGlobal === true;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl) ?? undefined;
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const excludedModels = normalizeExcludedModels(
          item["excluded-models"] ?? item.excludedModels,
        );
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey: credential,
          authMode,
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          ...(authMode === "sigv4" && accessKeyId ? { accessKeyId } : {}),
          ...(authMode === "sigv4" && secretAccessKey
            ? { secretAccessKey }
            : {}),
          ...(authMode === "sigv4" && sessionToken ? { sessionToken } : {}),
          ...(region ? { region } : {}),
          ...(forceGlobal ? { forceGlobal } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(excludedModels ? { excludedModels } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as BedrockProviderConfig[];
  },

  saveBedrockConfigs: (configs: BedrockProviderConfig[]) =>
    apiClient.put(
      "/bedrock-api-key",
      configs.map((item) => serializeBedrockKey(item)),
    ),

  deleteBedrockConfig: (index: number) =>
    apiClient.delete("/bedrock-api-key", undefined, { params: { index } }),

  async getVertexConfigs(): Promise<ProviderSimpleConfig[]> {
    const data = await apiClient.get("/vertex-api-key");
    rememberChannelCoolingSupport(data);
    const list = extractArrayPayload(data, "vertex-api-key");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const apiKey = normalizeString(item["api-key"] ?? item.apiKey) ?? "";
        if (!apiKey) return null;
        const name = normalizeString(item.name) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl) ?? undefined;
        const proxyUrl =
          normalizeString(item["proxy-url"] ?? item.proxyUrl) ?? undefined;
        const proxyId =
          normalizeString(item["proxy-id"] ?? item.proxyId) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          apiKey,
          ...(name ? { name } : {}),
          ...(prefix ? { prefix } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...readDisableCooling(item),
        });
      })
      .filter(Boolean) as ProviderSimpleConfig[];
  },

  saveVertexConfigs: (configs: ProviderSimpleConfig[]) =>
    apiClient.put(
      "/vertex-api-key",
      configs.map((item) => serializeProviderKey(item)),
    ),

  deleteVertexConfig: (apiKey: string) =>
    apiClient.delete("/vertex-api-key", undefined, {
      params: { "api-key": apiKey },
    }),

  async getOpenAIProviders(): Promise<OpenAIProvider[]> {
    const data = await apiClient.get("/openai-compatibility");
    rememberChannelCoolingSupport(data);
    rememberCodexToolBridgeSupport("openai-compatibility", data);
    const list = extractArrayPayload(data, "openai-compatibility");
    return list
      .map((item) => {
        if (!isRecord(item)) return null;
        if (isOauthBackedProviderRow(item)) return null;
        const id = normalizeString(item.id) ?? undefined;
        const name = normalizeString(item.name) ?? "";
        if (!name) return null;
        const disabled = item.disabled === true;
        const baseUrl =
          normalizeString(item["base-url"] ?? item.baseUrl) ?? undefined;
        const prefix = normalizeString(item.prefix) ?? undefined;
        const headers = normalizeHeaders(item.headers);
        const models = normalizeModels(item.models);
        const apiKeyEntries = normalizeApiKeyEntries(
          item["api-key-entries"] ?? item.apiKeyEntries,
        );
        const priorityRaw = item.priority;
        const priority =
          typeof priorityRaw === "number" && Number.isFinite(priorityRaw)
            ? priorityRaw
            : undefined;
        const testModel =
          normalizeString(item["test-model"] ?? item.testModel) ?? undefined;
        return withRawRecord(item, {
          ...(id ? { id } : {}),
          name,
          ...(disabled ? { disabled } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(prefix ? { prefix } : {}),
          ...(headers ? { headers } : {}),
          ...(models ? { models } : {}),
          ...(apiKeyEntries ? { apiKeyEntries } : {}),
          ...(priority !== undefined ? { priority } : {}),
          ...(testModel ? { testModel } : {}),
          ...readDisableCooling(item),
          ...readCodexToolBridge(item),
        });
      })
      .filter(Boolean) as OpenAIProvider[];
  },

  saveOpenAIProviders: (providers: OpenAIProvider[]) =>
    apiClient.put(
      "/openai-compatibility",
      providers.map((item) => serializeOpenAIProvider(item)),
    ),

  deleteOpenAIProvider: (name: string) =>
    apiClient.delete("/openai-compatibility", undefined, { params: { name } }),

  patchOpenAIProviderDisabled: (index: number, disabled: boolean) =>
    apiClient.patch("/openai-compatibility", { index, value: { disabled } }),
};
