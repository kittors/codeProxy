import { apiClient, authFilesApi, providersApi } from "@code-proxy/api-client";
import type {
  AuthFileItem,
  OpenAIProvider,
  ProviderModel,
  ProviderSimpleConfig,
} from "@code-proxy/api-client";
import {
  matchesModelPattern,
  normalizeProviderKey,
  resolveFileType,
} from "@code-proxy/domain";
import { addAvailabilityModel } from "./modelAvailabilityMerge";
import {
  normalizeModelConfigMetadataRows,
  type ConfiguredModelAvailability,
  type ModelAvailabilityItem,
  type ModelPathAvailability,
  type ModelPathAvailabilityItem,
  type ModelPathItem,
} from "./modelMetadataNormalizers";

type ModelDefinition = {
  id: string;
  display_name?: string;
  owned_by?: string;
};

export type AuthGroupOwnerMappingMap = Record<string, string>;

const PROVIDER_CHANNELS = [
  { key: "gemini", load: () => providersApi.getGeminiKeys() },
  { key: "claude", load: () => providersApi.getClaudeConfigs() },
  { key: "codex", load: () => providersApi.getCodexConfigs() },
  { key: "cline", load: () => providersApi.getClineConfigs() },
  { key: "opencode-go", load: () => providersApi.getOpenCodeGoConfigs() },
  { key: "ollama-cloud", load: () => providersApi.getOllamaCloudConfigs() },
  { key: "commandcode", load: () => providersApi.getCommandCodeConfigs() },
  { key: "vertex", load: () => providersApi.getVertexConfigs() },
] as const;

const MODEL_ACCESS_PROVIDER_KEYS = new Set([
  "cline",
  "opencode-go",
  "ollama-cloud",
  "commandcode",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const emptyAvailability = (
  usesMappedOwners = false,
): ConfiguredModelAvailability => ({
  scoped: false,
  items: [],
  idSet: new Set(),
  usesMappedOwners,
});

const normalizeOwnerValue = (value: string): string =>
  value.trim().replace(/\s+/g, "-").toLowerCase();

const normalizeAuthGroupOwnerMappings = (
  payload: unknown,
): AuthGroupOwnerMappingMap => {
  const record = isRecord(payload) ? payload : {};
  const rawList = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.data)
      ? record.data
      : Array.isArray(payload)
        ? payload
        : [];

  const output: AuthGroupOwnerMappingMap = {};
  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const authGroup = normalizeProviderKey(
      String(item.auth_group ?? item.authGroup ?? ""),
    );
    const owner = normalizeOwnerValue(
      String(item.owner ?? item.owner_value ?? ""),
    );
    if (!authGroup || authGroup === "all" || !owner) continue;
    output[authGroup] = owner;
  }
  return output;
};

export const loadAuthGroupOwnerMappingMap =
  async (): Promise<AuthGroupOwnerMappingMap> => {
    try {
      return normalizeAuthGroupOwnerMappings(
        await apiClient.get("/auth-group-model-owner-mappings"),
      );
    } catch {
      return {};
    }
  };

const normalizeModelConfigRows = (payload: unknown): ModelAvailabilityItem[] =>
  normalizeModelConfigMetadataRows(payload);

const buildLibraryModelIndex = (
  models: ModelAvailabilityItem[],
): Map<string, ModelAvailabilityItem> =>
  new Map(models.map((model) => [model.id.toLowerCase(), model]));

const withLibraryModelMetadata = (
  item: ModelAvailabilityItem,
  libraryIndex: Map<string, ModelAvailabilityItem>,
): ModelAvailabilityItem => {
  const libraryModel = libraryIndex.get(item.id.toLowerCase());
  if (!libraryModel) return item;
  return {
    ...libraryModel,
    ...item,
    owned_by: item.owned_by || libraryModel.owned_by,
    description: item.description || libraryModel.description,
    pricing: item.pricing ?? libraryModel.pricing,
    inputModalities: item.inputModalities ?? libraryModel.inputModalities,
    outputModalities: item.outputModalities ?? libraryModel.outputModalities,
    supportsVision: item.supportsVision ?? libraryModel.supportsVision,
  };
};

const withOptionalPrefix = (id: string, prefix?: string): string[] => {
  const trimmedId = id.trim();
  const trimmedPrefix = String(prefix ?? "").trim();
  if (!trimmedId) return [];
  if (!trimmedPrefix) return [trimmedId];
  return [trimmedId, `${trimmedPrefix}/${trimmedId}`];
};

const providerModelId = (model: ProviderModel): string => {
  const alias = String(model.alias ?? "").trim();
  if (alias) return alias;
  return String(model.name ?? "").trim();
};

const isExcluded = (modelId: string, excludedModels?: string[]) => {
  if (!Array.isArray(excludedModels) || excludedModels.length === 0)
    return false;
  return excludedModels.some((pattern) =>
    matchesModelPattern(modelId, pattern),
  );
};

const addExplicitProviderModels = (
  map: Map<string, ModelAvailabilityItem>,
  models: ProviderModel[] | undefined,
  provider: string,
  prefix?: string,
  excludedModels?: string[],
) => {
  if (!Array.isArray(models) || models.length === 0) return;
  for (const model of models) {
    const id = providerModelId(model);
    if (!id || isExcluded(id, excludedModels)) continue;
    for (const candidate of withOptionalPrefix(id, prefix)) {
      addAvailabilityModel(map, {
        id: candidate,
        owned_by: provider,
        source: "provider",
      });
    }
  }
};

const addStaticProviderModels = (
  map: Map<string, ModelAvailabilityItem>,
  models: ModelDefinition[],
  provider: string,
  prefix?: string,
  excludedModels?: string[],
) => {
  for (const model of models) {
    const id = String(model.id ?? "").trim();
    if (!id || isExcluded(id, excludedModels)) continue;
    for (const candidate of withOptionalPrefix(id, prefix)) {
      addAvailabilityModel(map, {
        id: candidate,
        owned_by: model.owned_by || provider,
        description: model.display_name,
        source: "provider",
      });
    }
  }
};

const hasCredential = (config: ProviderSimpleConfig): boolean =>
  String(config.apiKey ?? "").trim().length > 0;

const isOpenAIProviderServiceable = (provider: OpenAIProvider): boolean => {
  if (provider.disabled === true) return false;
  if (
    !Array.isArray(provider.apiKeyEntries) ||
    provider.apiKeyEntries.length === 0
  )
    return true;
  return provider.apiKeyEntries.some(
    (entry) =>
      entry.disabled !== true && Boolean(String(entry.apiKey ?? "").trim()),
  );
};

const hasDisableAllModelsRule = (excludedModels?: string[]) =>
  Array.isArray(excludedModels) &&
  excludedModels.some((model) => String(model ?? "").trim() === "*");

const loadStaticDefinitions = async (
  provider: string,
): Promise<ModelDefinition[]> => {
  try {
    return await authFilesApi.getModelDefinitions(provider);
  } catch {
    return [];
  }
};

const loadProviderModelItems = async (): Promise<ModelAvailabilityItem[]> => {
  const map = new Map<string, ModelAvailabilityItem>();

  await Promise.all(
    PROVIDER_CHANNELS.map(async ({ key, load }) => {
      let configs: ProviderSimpleConfig[] = [];
      try {
        configs = (await load()).filter(hasCredential);
      } catch {
        configs = [];
      }

      const isModelAccessProvider = MODEL_ACCESS_PROVIDER_KEYS.has(key);
      const needsStaticModels = configs.some((config) => {
        if (isModelAccessProvider && config.disabled === true) return false;
        if (
          isModelAccessProvider &&
          hasDisableAllModelsRule(config.excludedModels)
        )
          return false;
        return !Array.isArray(config.models) || config.models.length === 0;
      });
      const staticModels = needsStaticModels
        ? await loadStaticDefinitions(key)
        : [];

      for (const config of configs) {
        const disabled = isModelAccessProvider
          ? config.disabled === true
          : hasDisableAllModelsRule(config.excludedModels);
        const excludedModels = isModelAccessProvider
          ? hasDisableAllModelsRule(config.excludedModels)
            ? ["*"]
            : undefined
          : config.excludedModels;
        if (disabled) continue;
        if (Array.isArray(config.models) && config.models.length > 0) {
          addExplicitProviderModels(
            map,
            config.models,
            key,
            config.prefix,
            excludedModels,
          );
          continue;
        }
        addStaticProviderModels(
          map,
          staticModels,
          key,
          config.prefix,
          excludedModels,
        );
      }
    }),
  );

  let openAIProviders: OpenAIProvider[] = [];
  try {
    openAIProviders = (await providersApi.getOpenAIProviders()).filter(
      isOpenAIProviderServiceable,
    );
  } catch {
    openAIProviders = [];
  }

  for (const provider of openAIProviders) {
    addExplicitProviderModels(
      map,
      provider.models,
      provider.name,
      provider.prefix,
    );
  }

  return Array.from(map.values());
};

const loadAuthFiles = async (): Promise<AuthFileItem[]> => {
  try {
    const payload = await authFilesApi.list();
    return Array.isArray(payload.files) ? payload.files : [];
  } catch {
    return [];
  }
};

const authFileDisabled = (file: AuthFileItem): boolean => {
  const value = file.disabled;
  return value === true || String(value ?? "").toLowerCase() === "true";
};

const loadAuthFileModelItems = async (
  authFiles: AuthFileItem[],
  libraryModels: ModelAvailabilityItem[],
  ownerByAuthGroup: AuthGroupOwnerMappingMap,
): Promise<{ items: ModelAvailabilityItem[]; scoped: boolean }> => {
  const map = new Map<string, ModelAvailabilityItem>();
  const libraryIndex = buildLibraryModelIndex(libraryModels);
  const modelsByOwner = new Map<string, ModelAvailabilityItem[]>();
  const activeAuthFiles = authFiles.filter((file) => !authFileDisabled(file));
  let scoped = authFiles.length > 0 && activeAuthFiles.length === 0;

  for (const model of libraryModels) {
    const owner = normalizeOwnerValue(model.owned_by ?? "");
    if (!owner) continue;
    const list = modelsByOwner.get(owner) ?? [];
    list.push(model);
    modelsByOwner.set(owner, list);
  }

  await Promise.all(
    activeAuthFiles.map(async (file) => {
      const group = normalizeProviderKey(resolveFileType(file));
      const owner = normalizeOwnerValue(ownerByAuthGroup[group] ?? "");
      if (owner) {
        scoped = true;
        for (const model of modelsByOwner.get(owner) ?? []) {
          addAvailabilityModel(map, {
            ...model,
            source: model.source || "auth-file-owner",
          });
        }
        return;
      }

      try {
        const { models: liveModels } = await authFilesApi.getModelsForAuthFile(
          file.name,
        );
        scoped = true;
        for (const model of liveModels) {
          addAvailabilityModel(
            map,
            withLibraryModelMetadata(
              {
                id: model.id,
                owned_by: model.owned_by,
                description: model.display_name,
                source: "auth-file",
              },
              libraryIndex,
            ),
          );
        }
      } catch {
        // Older backends may not expose per-file model lookup. Keep the caller on its fallback path.
      }
    }),
  );

  return { items: Array.from(map.values()), scoped };
};

const rootModelPath: ModelPathItem = {
  scope: "root",
  label: "models",
  method: "GET",
  path: "/v1/models",
  family: "openai-v1-models",
};

export const augmentPathAvailabilityWithMappedOwners = async (
  availability: ModelPathAvailability,
): Promise<ModelPathAvailability> => {
  const ownerByAuthGroup = await loadAuthGroupOwnerMappingMap();
  if (Object.keys(ownerByAuthGroup).length === 0) return availability;

  const [authFiles, libraryPayload] = await Promise.all([
    loadAuthFiles(),
    apiClient.get("/model-configs?scope=library").catch(() => null),
  ]);
  const libraryModels = normalizeModelConfigRows(libraryPayload);
  const authFileAvailability = await loadAuthFileModelItems(
    authFiles,
    libraryModels,
    ownerByAuthGroup,
  );
  if (authFileAvailability.items.length === 0) return availability;

  const itemMap = new Map<string, ModelPathAvailabilityItem>(
    availability.items.map((item): [string, ModelPathAvailabilityItem] => [
      item.id.toLowerCase(),
      { ...item, paths: [...item.paths] },
    ]),
  );

  for (const model of authFileAvailability.items) {
    const key = model.id.toLowerCase();
    const existing = itemMap.get(key);
    if (existing) {
      if (
        !existing.paths.some(
          (path) =>
            path.method === rootModelPath.method &&
            path.path === rootModelPath.path,
        )
      ) {
        existing.paths = [...existing.paths, rootModelPath];
      }
      if (!existing.owned_by && model.owned_by) {
        existing.owned_by = model.owned_by;
      }
      continue;
    }
    itemMap.set(key, {
      id: model.id,
      owned_by: model.owned_by,
      kind: "mapped-owner",
      alias: false,
      paths: [rootModelPath],
    });
  }

  const items = Array.from(itemMap.values()).sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  return {
    ...availability,
    items,
    idSet: new Set(items.map((item) => item.id.toLowerCase())),
  };
};

export const loadConfiguredModelAvailabilityFallback = async (
  ownerByAuthGroup?: AuthGroupOwnerMappingMap,
): Promise<ConfiguredModelAvailability> => {
  const usesMappedOwners = Object.keys(ownerByAuthGroup ?? {}).length > 0;
  const [authFiles, libraryPayload, providerItems] = await Promise.all([
    loadAuthFiles(),
    apiClient.get("/model-configs?scope=library").catch(() => null),
    loadProviderModelItems(),
  ]);
  const libraryModels = normalizeModelConfigRows(libraryPayload);
  const authFileAvailability = await loadAuthFileModelItems(
    authFiles,
    libraryModels,
    ownerByAuthGroup ?? (await loadAuthGroupOwnerMappingMap()),
  );
  const libraryIndex = buildLibraryModelIndex(libraryModels);

  const map = new Map<string, ModelAvailabilityItem>();
  for (const item of authFileAvailability.items) addAvailabilityModel(map, item);
  for (const item of providerItems)
    addAvailabilityModel(map, withLibraryModelMetadata(item, libraryIndex));

  if (!authFileAvailability.scoped && providerItems.length === 0) {
    return emptyAvailability(usesMappedOwners);
  }

  const items = Array.from(map.values()).sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  return {
    scoped: true,
    items,
    idSet: new Set(items.map((item) => item.id.toLowerCase())),
    usesMappedOwners,
  };
};
