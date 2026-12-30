import {
  getActiveCacheTenantId,
  readTenantBucketMapEntry,
  updateTenantBucketMapEntry,
} from "@code-proxy/domain";
import type { PublicModelItem } from "@features/portal-desk/data/publicUsageApi";

/** 上次读到的模型清单，按租户分桶存在 sessionStorage 里：切回来先显示它再刷新。 */
const LOOKUP_MODELS_CACHE_STORAGE_KEY = "apiKeyLookup.modelsCache.v3";
const LOOKUP_MODELS_CACHE_STORAGE_KEY_V2 = "apiKeyLookup.modelsCache.v2";
const LOOKUP_MODELS_CACHE_STORAGE_KEY_V1 = "apiKeyLookup.modelsCache.v1";

const isPublicModelItem = (value: unknown): value is PublicModelItem => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as PublicModelItem;
  return (
    typeof item.id === "string" &&
    typeof item.description === "string" &&
    typeof item.ownedBy === "string" &&
    Boolean(item.pricing) &&
    typeof item.pricing === "object" &&
    Array.isArray(item.inputModalities) &&
    Array.isArray(item.outputModalities) &&
    typeof item.supportsVision === "boolean"
  );
};

const isPublicModelArray = (value: unknown): value is PublicModelItem[] =>
  Array.isArray(value) && value.every(isPublicModelItem);

export const samePublicModelArray = (left: PublicModelItem[], right: PublicModelItem[]): boolean => {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return (
      item.id === other.id &&
      item.description === other.description &&
      item.ownedBy === other.ownedBy &&
      item.supportsVision === other.supportsVision &&
      item.rate === other.rate &&
      item.rateNext?.at === other.rateNext?.at &&
      item.rateNext?.rate === other.rateNext?.rate &&
      item.pricing.mode === other.pricing.mode &&
      item.pricing.inputPricePerMillion === other.pricing.inputPricePerMillion &&
      item.pricing.outputPricePerMillion === other.pricing.outputPricePerMillion &&
      item.pricing.cachedPricePerMillion === other.pricing.cachedPricePerMillion &&
      item.pricing.cacheReadPricePerMillion === other.pricing.cacheReadPricePerMillion &&
      item.pricing.cacheWritePricePerMillion === other.pricing.cacheWritePricePerMillion &&
      item.pricing.pricePerCall === other.pricing.pricePerCall
    );
  });
};

export const readStoredModelsCache = (cacheKey: string): PublicModelItem[] | null => {
  return readTenantBucketMapEntry({
    key: LOOKUP_MODELS_CACHE_STORAGE_KEY,
    kind: "session",
    tenantId: getActiveCacheTenantId(),
    entryKey: cacheKey,
    isEntry: isPublicModelArray,
  });
};

export const writeStoredModelsCache = (cacheKey: string, models: PublicModelItem[]): void => {
  updateTenantBucketMapEntry({
    key: LOOKUP_MODELS_CACHE_STORAGE_KEY,
    kind: "session",
    tenantId: getActiveCacheTenantId(),
    entryKey: cacheKey,
    entryValue: models,
    maxEntries: 8,
    legacyKeysToRemove: [LOOKUP_MODELS_CACHE_STORAGE_KEY_V2, LOOKUP_MODELS_CACHE_STORAGE_KEY_V1],
  });
};
