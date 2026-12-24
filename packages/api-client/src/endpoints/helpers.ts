import type {
  BedrockProviderConfig,
  OAuthModelAliasEntry,
  OpenAIProvider,
  ProviderApiKeyEntry,
  ProviderModel,
  ProviderSimpleConfig,
} from "../dto/types";
import { writeDisableCooling } from "./channel-cooling";
import { writeCodexToolBridge } from "./codex-tool-bridge";
import {
  BEDROCK_KEY_WIRE_KEYS,
  CLINE_KEY_WIRE_KEYS,
  COMMAND_CODE_KEY_WIRE_KEYS,
  GEMINI_KEY_WIRE_KEYS,
  OLLAMA_CLOUD_KEY_WIRE_KEYS,
  OPENAI_PROVIDER_WIRE_KEYS,
  OPENCODE_GO_KEY_WIRE_KEYS,
  PROVIDER_KEY_WIRE_KEYS,
  PROVIDER_NESTED_LISTS,
} from "./provider-fields";
import { mergeUnmodeledRecord } from "./provider-raw";

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const extractArrayPayload = (data: unknown, key: string): unknown[] => {
  if (Array.isArray(data)) return data;
  if (!isRecord(data)) return [];
  const candidate = data[key] ?? data.items ?? data.data ?? data;
  return Array.isArray(candidate) ? candidate : [];
};

export const normalizeString = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

export const normalizeHeaders = (
  value: unknown,
): Record<string, string> | undefined => {
  if (!isRecord(value)) return undefined;
  const result: Record<string, string> = {};
  Object.entries(value).forEach(([key, raw]) => {
    const k = key.trim();
    if (!k) return;
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed) result[k] = trimmed;
    } else if (typeof raw === "number" || typeof raw === "boolean") {
      result[k] = String(raw);
    }
  });
  return Object.keys(result).length ? result : undefined;
};

export const normalizeModels = (
  value: unknown,
): ProviderModel[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const models = value
    .map((item) => {
      if (!isRecord(item)) return null;
      const name = normalizeString(item.name ?? item.id);
      if (!name) return null;
      const alias = normalizeString(item.alias);
      const priorityRaw = item.priority;
      const priority =
        typeof priorityRaw === "number" && Number.isFinite(priorityRaw)
          ? priorityRaw
          : undefined;
      const testModel =
        normalizeString(item["test-model"] ?? item.testModel) ?? undefined;
      return {
        name,
        ...(alias ? { alias } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(testModel ? { testModel } : {}),
      };
    })
    .filter(Boolean) as ProviderModel[];
  return models.length ? models : undefined;
};

export const normalizeExcludedModels = (
  value: unknown,
): string[] | undefined => {
  if (!value) return undefined;
  const list = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\n,]+/)
      : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    const trimmed = String(item ?? "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result.length ? result : undefined;
};

export const serializeHeaders = (headers?: Record<string, string>) =>
  headers && Object.keys(headers).length ? headers : undefined;

export const serializeModels = (models?: ProviderModel[]) =>
  Array.isArray(models)
    ? models
        .map((model) => {
          const name = normalizeString(model?.name) ?? "";
          if (!name) return null;
          const payload: Record<string, unknown> = { name };
          const alias = normalizeString(model?.alias);
          if (alias && alias !== name) payload.alias = alias;
          if (
            typeof model?.priority === "number" &&
            Number.isFinite(model.priority)
          ) {
            payload.priority = model.priority;
          }
          const testModel = normalizeString(model?.testModel);
          if (testModel) payload["test-model"] = testModel;
          return payload;
        })
        .filter(Boolean)
    : undefined;

type SerializeProviderKeyOptions = {
  includeApiKey?: boolean;
  /**
   * 默认把 config 上挂的后端原始记录里没建模的字段一起写出（整表 PUT 不合并旧值，不写就丢）。
   * PATCH 由后端对没写的键保留原值，body 只能写要改的建模字段，传 false。
   */
  keepUnmodeled?: boolean;
  /** 是否写出 `codex-tool-bridge`；默认跟随整表 PUT（`keepUnmodeled !== false`）。 */
  includeCodexToolBridge?: boolean;
};

// 序列化的最后一步：没建模的字段原样带上。owned 是该 serializer 负责的键，见 provider-fields.ts。
const keepUnmodeled = (
  payload: Record<string, unknown>,
  config: unknown,
  owned: readonly string[],
  options?: SerializeProviderKeyOptions,
): Record<string, unknown> =>
  options?.keepUnmodeled === false
    ? payload
    : mergeUnmodeledRecord(payload, config, owned, PROVIDER_NESTED_LISTS);

const modelAccessExcludedModels = (models?: string[]) =>
  Array.isArray(models)
    ? models.some((model) => String(model ?? "").trim() === "*")
      ? ["*"]
      : []
    : undefined;

export const serializeProviderKey = (config: ProviderSimpleConfig) => {
  const payload: Record<string, unknown> = { "api-key": config.apiKey };
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models && models.length) payload.models = models;
  if (config.excludedModels && config.excludedModels.length) {
    payload["excluded-models"] = config.excludedModels;
  }
  const visionFallbackModel = normalizeString(config.visionFallbackModel);
  if (visionFallbackModel)
    payload["vision-fallback-model"] = visionFallbackModel;
  if (config.skipAnthropicProcessing) {
    payload["skip-anthropic-processing"] = true;
  }
  writeDisableCooling(payload, config.disableCooling);
  return keepUnmodeled(payload, config, PROVIDER_KEY_WIRE_KEYS);
};

export const serializeOpenCodeGoKey = (
  config: ProviderSimpleConfig,
  options: SerializeProviderKeyOptions = {},
) => {
  const payload: Record<string, unknown> = {};
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  if (options.includeApiKey !== false) payload["api-key"] = config.apiKey;
  if (config.disabled !== undefined) payload.disabled = config.disabled;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models) payload.models = models;
  const excludedModels = modelAccessExcludedModels(config.excludedModels);
  if (excludedModels !== undefined) {
    payload["excluded-models"] = excludedModels;
  }
  const visionFallbackModel = normalizeString(config.visionFallbackModel);
  if (visionFallbackModel)
    payload["vision-fallback-model"] = visionFallbackModel;
  writeDisableCooling(payload, config.disableCooling);
  if (options.includeCodexToolBridge ?? options.keepUnmodeled !== false) {
    writeCodexToolBridge(payload, config.codexToolBridge);
  }
  return keepUnmodeled(payload, config, OPENCODE_GO_KEY_WIRE_KEYS, options);
};

export const serializeClineKey = (
  config: ProviderSimpleConfig,
  options: SerializeProviderKeyOptions = {},
) => {
  const payload: Record<string, unknown> = {};
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  if (options.includeApiKey !== false) payload["api-key"] = config.apiKey;
  if (config.disabled !== undefined) payload.disabled = config.disabled;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models) payload.models = models;
  const excludedModels = modelAccessExcludedModels(config.excludedModels);
  if (excludedModels !== undefined) {
    payload["excluded-models"] = excludedModels;
  }
  const visionFallbackModel = normalizeString(config.visionFallbackModel);
  if (visionFallbackModel)
    payload["vision-fallback-model"] = visionFallbackModel;
  const authCookie = normalizeString(config.authCookie);
  if (authCookie) payload["auth-cookie"] = authCookie;
  writeDisableCooling(payload, config.disableCooling);
  return keepUnmodeled(payload, config, CLINE_KEY_WIRE_KEYS, options);
};

export const serializeOllamaCloudKey = (
  config: ProviderSimpleConfig,
  options: SerializeProviderKeyOptions = {},
) => {
  const payload: Record<string, unknown> = {};
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  if (options.includeApiKey !== false) payload["api-key"] = config.apiKey;
  if (config.disabled !== undefined) payload.disabled = config.disabled;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models) payload.models = models;
  const excludedModels = modelAccessExcludedModels(config.excludedModels);
  if (excludedModels !== undefined) {
    payload["excluded-models"] = excludedModels;
  }
  const visionFallbackModel = normalizeString(config.visionFallbackModel);
  if (visionFallbackModel)
    payload["vision-fallback-model"] = visionFallbackModel;
  const authCookie = normalizeString(config.authCookie);
  if (authCookie) payload["auth-cookie"] = authCookie;
  writeDisableCooling(payload, config.disableCooling);
  return keepUnmodeled(payload, config, OLLAMA_CLOUD_KEY_WIRE_KEYS, options);
};

// Command Code carries no auth-cookie: its plan usage authenticates with the
// same API key used for inference, so there is nothing for the operator to paste
// from a browser and nothing here that expires.
export const serializeCommandCodeKey = (
  config: ProviderSimpleConfig,
  options: SerializeProviderKeyOptions = {},
) => {
  const payload: Record<string, unknown> = {};
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  if (options.includeApiKey !== false) payload["api-key"] = config.apiKey;
  if (config.disabled !== undefined) payload.disabled = config.disabled;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models) payload.models = models;
  const excludedModels = modelAccessExcludedModels(config.excludedModels);
  if (excludedModels !== undefined) {
    payload["excluded-models"] = excludedModels;
  }
  const visionFallbackModel = normalizeString(config.visionFallbackModel);
  if (visionFallbackModel)
    payload["vision-fallback-model"] = visionFallbackModel;
  writeDisableCooling(payload, config.disableCooling);
  return keepUnmodeled(payload, config, COMMAND_CODE_KEY_WIRE_KEYS, options);
};

export const serializeGeminiKey = (config: ProviderSimpleConfig) => {
  const payload: Record<string, unknown> = { "api-key": config.apiKey };
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models && models.length) payload.models = models;
  if (config.excludedModels && config.excludedModels.length) {
    payload["excluded-models"] = config.excludedModels;
  }
  writeDisableCooling(payload, config.disableCooling);
  return keepUnmodeled(payload, config, GEMINI_KEY_WIRE_KEYS);
};

export const serializeBedrockKey = (config: BedrockProviderConfig) => {
  const authMode = config.authMode === "sigv4" ? "sigv4" : "api-key";
  const payload: Record<string, unknown> = { "auth-mode": authMode };
  const id = normalizeString(config.id);
  if (id) payload.id = id;
  const name = normalizeString(config.name);
  if (name) payload.name = name;
  const prefix = normalizeString(config.prefix);
  if (prefix) payload.prefix = prefix;
  const region = normalizeString(config.region);
  if (region) payload.region = region;
  if (config.forceGlobal) payload["force-global"] = true;
  const baseUrl = normalizeString(config.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const proxyUrl = normalizeString(config.proxyUrl);
  if (proxyUrl) payload["proxy-url"] = proxyUrl;
  const proxyId = normalizeString(config.proxyId);
  if (proxyId) payload["proxy-id"] = proxyId;
  const headers = serializeHeaders(config.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(config.models);
  if (models && models.length) payload.models = models;
  if (config.excludedModels && config.excludedModels.length) {
    payload["excluded-models"] = config.excludedModels;
  }

  if (authMode === "api-key") {
    payload["api-key"] = config.apiKey;
  } else {
    const accessKeyId =
      normalizeString(config.accessKeyId) ?? normalizeString(config.apiKey);
    if (accessKeyId) payload["access-key-id"] = accessKeyId;
    const secretAccessKey = normalizeString(config.secretAccessKey);
    if (secretAccessKey) payload["secret-access-key"] = secretAccessKey;
    const sessionToken = normalizeString(config.sessionToken);
    if (sessionToken) payload["session-token"] = sessionToken;
  }

  writeDisableCooling(payload, config.disableCooling);
  return keepUnmodeled(payload, config, BEDROCK_KEY_WIRE_KEYS);
};

export const serializeOpenAIProvider = (provider: OpenAIProvider) => {
  const payload: Record<string, unknown> = { name: provider.name };
  const id = normalizeString(provider.id);
  if (id) payload.id = id;
  if (provider.disabled === true) payload.disabled = true;
  const baseUrl = normalizeString(provider.baseUrl);
  if (baseUrl) payload["base-url"] = baseUrl;
  const prefix = normalizeString(provider.prefix);
  if (prefix) payload.prefix = prefix;
  if (provider.disabled === true) payload.disabled = true;
  const headers = serializeHeaders(provider.headers);
  if (headers) payload.headers = headers;
  const models = serializeModels(provider.models);
  if (models && models.length) payload.models = models;
  if (
    typeof provider.priority === "number" &&
    Number.isFinite(provider.priority)
  ) {
    payload.priority = provider.priority;
  }
  const testModel = normalizeString(provider.testModel);
  if (testModel) payload["test-model"] = testModel;

  if (Array.isArray(provider.apiKeyEntries) && provider.apiKeyEntries.length) {
    const entries = provider.apiKeyEntries
      .map((entry): Record<string, unknown> | null => {
        const apiKey = normalizeString(entry.apiKey) ?? "";
        if (!apiKey) return null;
        const entryPayload: Record<string, unknown> = { "api-key": apiKey };
        const entryID = normalizeString(entry.id);
        if (entryID) entryPayload.id = entryID;
        if (entry.disabled === true) entryPayload.disabled = true;
        const proxyUrl = normalizeString(entry.proxyUrl);
        if (proxyUrl) entryPayload["proxy-url"] = proxyUrl;
        const proxyId = normalizeString(entry.proxyId);
        if (proxyId) entryPayload["proxy-id"] = proxyId;
        const entryHeaders = serializeHeaders(entry.headers);
        if (entryHeaders) entryPayload.headers = entryHeaders;
        return entryPayload;
      })
      .filter(Boolean);
    if (entries.length) {
      payload["api-key-entries"] = entries;
    }
  }

  writeDisableCooling(payload, provider.disableCooling);
  writeCodexToolBridge(payload, provider.codexToolBridge);
  return keepUnmodeled(payload, provider, OPENAI_PROVIDER_WIRE_KEYS);
};

export const normalizeOauthExcludedModels = (
  payload: unknown,
): Record<string, string[]> => {
  if (!isRecord(payload)) return {};
  const source = payload["oauth-excluded-models"] ?? payload.items ?? payload;
  if (!isRecord(source)) return {};

  const result: Record<string, string[]> = {};

  Object.entries(source).forEach(([provider, models]) => {
    const key = String(provider ?? "")
      .trim()
      .toLowerCase();
    if (!key) return;
    const normalized = normalizeExcludedModels(models);
    if (!normalized) return;
    result[key] = normalized;
  });

  return result;
};

export const normalizeOauthModelAlias = (
  payload: unknown,
): Record<string, OAuthModelAliasEntry[]> => {
  if (!isRecord(payload)) return {};
  const source = payload["oauth-model-alias"] ?? payload.items ?? payload;
  if (!isRecord(source)) return {};

  const result: Record<string, OAuthModelAliasEntry[]> = {};

  Object.entries(source).forEach(([channel, mappings]) => {
    const key = String(channel ?? "")
      .trim()
      .toLowerCase();
    if (!key) return;
    if (!Array.isArray(mappings)) return;
    const seen = new Set<string>();
    const normalized = mappings
      .map((item) => {
        if (!isRecord(item)) return null;
        const name = normalizeString(item.name ?? item.id ?? item.model) ?? "";
        const alias = normalizeString(item.alias) ?? "";
        if (!name || !alias) return null;
        const fork = item.fork === true;
        return fork ? { name, alias, fork } : { name, alias };
      })
      .filter(Boolean)
      .filter((entry) => {
        const aliasEntry = entry as OAuthModelAliasEntry;
        const dedupeKey = `${aliasEntry.name.toLowerCase()}::${aliasEntry.alias.toLowerCase()}::${aliasEntry.fork ? "1" : "0"}`;
        if (seen.has(dedupeKey)) return false;
        seen.add(dedupeKey);
        return true;
      }) as OAuthModelAliasEntry[];
    if (normalized.length) {
      result[key] = normalized;
    }
  });

  return result;
};

export const normalizeApiKeyEntries = (
  raw: unknown,
): ProviderApiKeyEntry[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const entries = raw
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const apiKey = normalizeString(entry["api-key"] ?? entry.apiKey) ?? "";
      if (!apiKey) return null;
      const id = normalizeString(entry.id) ?? undefined;
      const disabled = entry.disabled === true;
      const proxyUrl =
        normalizeString(entry["proxy-url"] ?? entry.proxyUrl) ?? undefined;
      const proxyId =
        normalizeString(entry["proxy-id"] ?? entry.proxyId) ?? undefined;
      const entryHeaders = normalizeHeaders(entry.headers);
      return {
        ...(id ? { id } : {}),
        apiKey,
        ...(disabled ? { disabled } : {}),
        ...(proxyUrl ? { proxyUrl } : {}),
        ...(proxyId ? { proxyId } : {}),
        ...(entryHeaders ? { headers: entryHeaders } : {}),
      };
    })
    .filter(Boolean) as ProviderApiKeyEntry[];
  return entries.length ? entries : undefined;
};
