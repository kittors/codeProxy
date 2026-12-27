import { formatUsd } from "@code-proxy/domain";
import { mergeAvailabilityItemList } from "./modelAvailabilityMerge";

export type ModelAvailabilityItem = {
  id: string;
  owned_by?: string;
  description?: string;
  source?: string;
  sources?: ModelAvailabilitySource[];
  enabled?: boolean;
  pricing?: ModelPricing;
  inputModalities?: string[];
  outputModalities?: string[];
  supportsVision?: boolean;
};

export type ModelAvailabilitySource = {
  label: string;
  modelId?: string;
  upstreamModelId?: string;
  provider?: string;
  channel?: string;
  clientId?: string;
  source?: string;
};

export type ConfiguredModelAvailability = {
  scoped: boolean;
  items: ModelAvailabilityItem[];
  idSet: Set<string>;
  metadataItems?: ModelAvailabilityItem[];
  usesMappedOwners?: boolean;
};

export type ModelPricingMode = "token" | "call";

export interface ModelPricing {
  mode: ModelPricingMode;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  cachedPricePerMillion: number;
  cacheReadPricePerMillion: number;
  cacheWritePricePerMillion: number;
  pricePerCall: number;
}

export interface ModelConfigMetadataItem {
  id: string;
  owned_by: string;
  displayName?: string;
  description: string;
  enabled: boolean;
  source: string;
  pricing: ModelPricing;
  /** 手工定价：不跟随上架价自动更新。旧后端没有这个字段。 */
  priceLocked?: boolean;
  inputModalities: string[];
  outputModalities: string[];
  supportsVision: boolean;
  contextLength?: number;
  maxCompletionTokens?: number;
  supportedParameters?: string[];
  reasoning?: unknown;
  knowledgeCutoff?: string;
}

export interface ModelPathItem {
  scope: string;
  label: string;
  method: string;
  path: string;
  family: string;
}

export interface ModelPathAvailabilityItem {
  id: string;
  owned_by?: string;
  kind: string;
  alias: boolean;
  paths: ModelPathItem[];
}

export interface ModelPathRouteCapability {
  label: string;
  method: string;
  path: string;
  family: string;
}

export interface ModelPathRouteItem {
  label: string;
  path: string;
  group?: string;
  system: boolean;
  readOnly: boolean;
  capabilities: ModelPathRouteCapability[];
}

export interface ModelPathAvailability {
  items: ModelPathAvailabilityItem[];
  routes: ModelPathRouteItem[];
  idSet: Set<string>;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const asNumber = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
};

export const emptyModelPricing = (): ModelPricing => ({
  mode: "token",
  inputPricePerMillion: 0,
  outputPricePerMillion: 0,
  cachedPricePerMillion: 0,
  cacheReadPricePerMillion: 0,
  cacheWritePricePerMillion: 0,
  pricePerCall: 0,
});

export const normalizeModelPricing = (
  raw: Record<string, unknown>,
): ModelPricing => {
  const pricing = isRecord(raw.pricing) ? raw.pricing : {};
  const mode: ModelPricingMode =
    pricing.mode === "call" || raw.pricing_mode === "call" ? "call" : "token";

  return {
    mode,
    inputPricePerMillion: asNumber(
      pricing.input_price_per_million ?? pricing.prompt,
    ),
    outputPricePerMillion: asNumber(
      pricing.output_price_per_million ?? pricing.completion,
    ),
    cachedPricePerMillion: asNumber(
      pricing.cached_price_per_million ?? pricing.cache,
    ),
    cacheReadPricePerMillion: asNumber(
      pricing.cache_read_price_per_million ?? pricing.cacheRead,
    ),
    cacheWritePricePerMillion: asNumber(
      pricing.cache_write_price_per_million ?? pricing.cacheWrite,
    ),
    pricePerCall: asNumber(pricing.price_per_call ?? pricing.perCall),
  };
};

export const normalizeModelModalities = (raw: unknown): string[] => {
  let values: unknown[] = [];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed);
        values = Array.isArray(parsed) ? parsed : [];
      } catch {
        values = [];
      }
    } else {
      values = trimmed.split(/[,+|/\s]+/);
    }
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const value of values) {
    const modality = String(value ?? "")
      .trim()
      .toLowerCase();
    if (!modality || seen.has(modality)) continue;
    seen.add(modality);
    normalized.push(modality);
  }
  return normalized;
};

const normalizeModelSupportsVision = (
  raw: Record<string, unknown>,
  inputModalities: string[],
): boolean => {
  const explicit = raw.supports_vision ?? raw.supportsVision;
  if (typeof explicit === "boolean") return explicit;
  if (typeof explicit === "string") {
    const value = explicit.trim().toLowerCase();
    if (["true", "1", "yes"].includes(value)) return true;
    if (["false", "0", "no"].includes(value)) return false;
  }
  return inputModalities.includes("image");
};

export const normalizeModelConfigMetadata = (
  item: unknown,
): ModelConfigMetadataItem | null => {
  if (!isRecord(item)) return null;
  const id = String(item.id ?? item.model_id ?? item.name ?? "").trim();
  if (!id) return null;
  const inputModalities = normalizeModelModalities(
    item.input_modalities ?? item.inputModalities,
  );
  const outputModalities = normalizeModelModalities(
    item.output_modalities ?? item.outputModalities,
  );
  const contextLength = Number(item.context_length ?? item.contextLength ?? 0);
  const maxCompletionTokens = Number(
    item.max_completion_tokens ?? item.maxCompletionTokens ?? 0,
  );
  const supportedParameters = normalizeModelModalities(
    item.supported_parameters ?? item.supportedParameters,
  );
  const displayName = String(item.display_name ?? item.displayName ?? "").trim();
  const knowledgeCutoff = String(
    item.knowledge_cutoff ?? item.knowledgeCutoff ?? "",
  ).trim();
  return {
    id,
    owned_by: String(item.owned_by ?? item.owner ?? ""),
    ...(displayName ? { displayName } : {}),
    description: String(item.description ?? item.display_name ?? item.displayName ?? ""),
    enabled: item.enabled === false ? false : true,
    source: String(item.source ?? ""),
    pricing: normalizeModelPricing(item),
    ...(typeof item.price_locked === "boolean" ? { priceLocked: item.price_locked } : {}),
    inputModalities,
    outputModalities,
    supportsVision: normalizeModelSupportsVision(item, inputModalities),
    ...(contextLength > 0 ? { contextLength } : {}),
    ...(maxCompletionTokens > 0 ? { maxCompletionTokens } : {}),
    ...(supportedParameters.length ? { supportedParameters } : {}),
    ...(item.reasoning !== undefined && item.reasoning !== null
      ? { reasoning: item.reasoning }
      : {}),
    ...(knowledgeCutoff ? { knowledgeCutoff } : {}),
  };
};

export const normalizeModelConfigMetadataRows = (
  payload: unknown,
): ModelConfigMetadataItem[] => {
  const record = isRecord(payload) ? payload : {};
  const rawList = Array.isArray(record.data)
    ? record.data
    : Array.isArray(record.models)
      ? record.models
      : Array.isArray(payload)
        ? payload
        : [];

  return rawList
    .map((item) => normalizeModelConfigMetadata(item))
    .filter((item): item is ModelConfigMetadataItem => Boolean(item))
    .sort((a, b) => a.id.localeCompare(b.id));
};

const normalizeModelPath = (item: unknown): ModelPathItem | null => {
  if (!isRecord(item)) return null;
  const method = String(item.method ?? "")
    .trim()
    .toUpperCase();
  const path = String(item.path ?? "").trim();
  if (!method || !path) return null;
  return {
    scope: String(item.scope ?? ""),
    label: String(item.label ?? ""),
    method,
    path,
    family: String(item.family ?? ""),
  };
};

const normalizeModelPathCapability = (
  item: unknown,
): ModelPathRouteCapability | null => {
  const normalized = normalizeModelPath(item);
  if (!normalized) return null;
  return {
    label: normalized.label,
    method: normalized.method,
    path: normalized.path,
    family: normalized.family,
  };
};

const normalizeModelPathAvailabilityItem = (
  item: unknown,
): ModelPathAvailabilityItem | null => {
  if (!isRecord(item)) return null;
  const id = String(item.id ?? "").trim();
  if (!id) return null;
  const paths = Array.isArray(item.paths)
    ? item.paths
        .map((path) => normalizeModelPath(path))
        .filter((path): path is ModelPathItem => Boolean(path))
    : [];
  return {
    id,
    owned_by: String(item.owned_by ?? ""),
    kind: String(item.kind ?? "canonical"),
    alias: item.alias === true,
    paths,
  };
};

const normalizeModelPathRouteItem = (
  route: unknown,
): ModelPathRouteItem | null => {
  if (!isRecord(route)) return null;
  const path = String(route.path ?? "").trim();
  if (!path) return null;
  const capabilities = Array.isArray(route.capabilities)
    ? route.capabilities
        .map((capability) => normalizeModelPathCapability(capability))
        .filter((capability): capability is ModelPathRouteCapability =>
          Boolean(capability),
        )
    : [];
  return {
    label: String(route.label ?? ""),
    path,
    group: String(route.group ?? ""),
    system: route.system === true,
    readOnly: route.read_only === true || route.readOnly === true,
    capabilities,
  };
};

export const normalizeModelPathAvailability = (
  payload: unknown,
): ModelPathAvailability => {
  const record = isRecord(payload) ? payload : {};
  const rawItems = Array.isArray(record.data)
    ? record.data
    : Array.isArray(payload)
      ? payload
      : [];
  const items = rawItems
    .map((item) => normalizeModelPathAvailabilityItem(item))
    .filter((item): item is ModelPathAvailabilityItem => Boolean(item))
    .sort((a, b) => a.id.localeCompare(b.id));

  const rawRoutes = Array.isArray(record.routes) ? record.routes : [];
  const routes = rawRoutes
    .map((route) => normalizeModelPathRouteItem(route))
    .filter((route): route is ModelPathRouteItem => Boolean(route));

  return {
    items,
    routes,
    idSet: new Set(items.map((item) => item.id.toLowerCase())),
  };
};

const normalizeAvailabilitySources = (
  value: unknown,
): ModelAvailabilitySource[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const sources: ModelAvailabilitySource[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const label = String(
      item.label ?? item.channel ?? item.provider ?? item.client_id ?? "",
    ).trim();
    if (!label) continue;
    const provider = String(item.provider ?? "").trim();
    const channel = String(item.channel ?? "").trim();
    const clientId = String(item.client_id ?? item.clientId ?? "").trim();
    const source = String(item.source ?? "").trim();
    const modelId = String(item.model_id ?? item.modelId ?? "").trim();
    const upstreamModelId = String(
      item.upstream_model_id ?? item.upstreamModelId ?? "",
    ).trim();
    const key = [
      label,
      provider,
      channel,
      clientId,
      source,
      modelId,
      upstreamModelId,
    ]
      .join("\x00")
      .toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({
      label,
      ...(modelId ? { modelId } : {}),
      ...(upstreamModelId ? { upstreamModelId } : {}),
      ...(provider ? { provider } : {}),
      ...(channel ? { channel } : {}),
      ...(clientId ? { clientId } : {}),
      ...(source ? { source } : {}),
    });
  }
  return sources.length ? sources : undefined;
};

const normalizeAvailabilityItem = (
  raw: unknown,
): ModelAvailabilityItem | null => {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = String(record.id ?? "").trim();
  if (!id) return null;

  const pricingRecord =
    record.pricing && typeof record.pricing === "object"
      ? (record.pricing as Record<string, unknown>)
      : {};
  const pricing: ModelPricing = {
    mode: String(pricingRecord.mode ?? "token") === "call" ? "call" : "token",
    inputPricePerMillion: asNumber(
      pricingRecord.input_price_per_million ??
        pricingRecord.inputPricePerMillion,
    ),
    outputPricePerMillion: asNumber(
      pricingRecord.output_price_per_million ??
        pricingRecord.outputPricePerMillion,
    ),
    cachedPricePerMillion: asNumber(
      pricingRecord.cached_price_per_million ??
        pricingRecord.cachedPricePerMillion,
    ),
    cacheReadPricePerMillion: asNumber(
      pricingRecord.cache_read_price_per_million ??
        pricingRecord.cacheReadPricePerMillion,
    ),
    cacheWritePricePerMillion: asNumber(
      pricingRecord.cache_write_price_per_million ??
        pricingRecord.cacheWritePricePerMillion,
    ),
    pricePerCall: asNumber(
      pricingRecord.price_per_call ?? pricingRecord.pricePerCall,
    ),
  };

  const inputModalities = Array.isArray(record.input_modalities)
    ? (record.input_modalities as string[])
    : [];
  const outputModalities = Array.isArray(record.output_modalities)
    ? (record.output_modalities as string[])
    : [];
  const supportsVision =
    record.supports_vision === true ||
    inputModalities.some((m: string) =>
      ["image", "vision"].includes(m.toLowerCase()),
    );

  return {
    id,
    owned_by: String(record.owned_by ?? ""),
    description: String(record.description ?? ""),
    source: String(record.source ?? record.metadata_source ?? ""),
    sources: normalizeAvailabilitySources(record.sources),
    enabled: record.enabled !== false,
    pricing,
    inputModalities,
    outputModalities,
    supportsVision,
  };
};

export const normalizeConfiguredModelAvailability = (
  payload: unknown,
): ConfiguredModelAvailability => {
  const record = isRecord(payload) ? payload : {};
  const rawItems = Array.isArray(record.data)
    ? record.data
    : Array.isArray(record.models)
      ? record.models
      : Array.isArray(record.items)
        ? record.items
        : Array.isArray(payload)
          ? payload
          : [];
  const items = mergeAvailabilityItemList(
    rawItems
      .map((item) => normalizeAvailabilityItem(item))
      .filter((item): item is NonNullable<typeof item> => item !== null),
  ).sort((a, b) => a.id.localeCompare(b.id));

  const rawMetadata = Array.isArray(record.active_metadata)
    ? record.active_metadata
    : [];
  const metadataItems = rawMetadata
    .map((item) => normalizeAvailabilityItem(item))
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a!.id.localeCompare(b!.id));

  return {
    scoped:
      typeof record.scoped === "boolean" ? record.scoped : items.length > 0,
    items,
    metadataItems,
    idSet: new Set(items.map((item) => item.id.toLowerCase())),
    usesMappedOwners:
      record.uses_mapped_owners === true || record.usesMappedOwners === true,
  };
};

export const hasConfiguredAvailabilityPayloadShape = (
  payload: unknown,
): boolean => {
  if (Array.isArray(payload)) return true;
  if (!isRecord(payload)) return false;
  return (
    Array.isArray(payload.data) ||
    Array.isArray(payload.models) ||
    Array.isArray(payload.items) ||
    Array.isArray(payload.active_metadata) ||
    typeof payload.scoped === "boolean"
  );
};

export const filterByConfiguredModelAvailability = <T extends { id: string }>(
  models: T[],
  availability: ConfiguredModelAvailability,
): T[] => {
  if (!availability.scoped) return models;
  return models.filter((model) =>
    availability.idSet.has(model.id.toLowerCase()),
  );
};

export const hasModelPricing = (pricing: ModelPricing): boolean => {
  if (pricing.mode === "call") return pricing.pricePerCall > 0;
  return (
    pricing.inputPricePerMillion > 0 ||
    pricing.outputPricePerMillion > 0 ||
    pricing.cachedPricePerMillion > 0 ||
    pricing.cacheReadPricePerMillion > 0 ||
    pricing.cacheWritePricePerMillion > 0
  );
};

export const formatModelPriceAmount = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const rounded = Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
  return formatUsd(rounded, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
    useGrouping: false,
    symbol: false,
  });
};

export const formatModelPrice = (
  pricing: ModelPricing,
  notPricedLabel: string,
): string => {
  if (pricing.mode === "call") {
    return pricing.pricePerCall > 0
      ? `$${formatModelPriceAmount(pricing.pricePerCall)} / call`
      : notPricedLabel;
  }

  if (!hasModelPricing(pricing)) return notPricedLabel;
  const parts = [
    `$${formatModelPriceAmount(pricing.inputPricePerMillion)}`,
    `$${formatModelPriceAmount(pricing.outputPricePerMillion)}`,
  ];
  if (pricing.cacheReadPricePerMillion > 0) {
    parts.push(
      `Read $${formatModelPriceAmount(pricing.cacheReadPricePerMillion)}`,
    );
  } else if (pricing.cachedPricePerMillion > 0) {
    parts.push(`$${formatModelPriceAmount(pricing.cachedPricePerMillion)}`);
  }
  if (pricing.cacheWritePricePerMillion > 0) {
    parts.push(
      `Write $${formatModelPriceAmount(pricing.cacheWritePricePerMillion)}`,
    );
  }
  return parts.join(" / ");
};
