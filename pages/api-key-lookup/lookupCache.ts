import {
  clearTenantBucketMap,
  getActiveCacheTenantId,
  readTenantBucketMapEntry,
  updateTenantBucketMapEntry,
} from "@code-proxy/domain";
import type { ChartDataResponse } from "@features/portal-desk/data/types";

/**
 * 门户用量页的会话级缓存：图表数据按租户分桶存在 sessionStorage 里，
 * 切回来先显示上次的结果再刷新。从 ApiKeyLookupPage 拆出来的纯函数，页面只管什么时候读写。
 */

/** Tenant-scoped chart cache (v2). Legacy v1 migrates into the default tenant only. */
const LOOKUP_CHART_CACHE_STORAGE_KEY = "apiKeyLookup.chartCache.v2";
const LOOKUP_CHART_CACHE_STORAGE_KEY_V1 = "apiKeyLookup.chartCache.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isChartDataResponse(value: unknown): value is ChartDataResponse {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.daily_series) &&
    Array.isArray(value.model_distribution) &&
    isRecord(value.stats)
  );
}

export const readStoredChartCache = (cacheKey: string): ChartDataResponse | null => {
  return readTenantBucketMapEntry({
    key: LOOKUP_CHART_CACHE_STORAGE_KEY,
    kind: "session",
    tenantId: getActiveCacheTenantId(),
    entryKey: cacheKey,
    legacyKey: LOOKUP_CHART_CACHE_STORAGE_KEY_V1,
    isEntry: isChartDataResponse,
  });
};

export const writeStoredChartCache = (cacheKey: string, data: ChartDataResponse): void => {
  updateTenantBucketMapEntry({
    key: LOOKUP_CHART_CACHE_STORAGE_KEY,
    kind: "session",
    tenantId: getActiveCacheTenantId(),
    entryKey: cacheKey,
    entryValue: data,
    maxEntries: 8,
    legacyKey: LOOKUP_CHART_CACHE_STORAGE_KEY_V1,
    legacyKeysToRemove: [LOOKUP_CHART_CACHE_STORAGE_KEY_V1],
  });
};

export const clearStoredChartCache = (): void => {
  clearTenantBucketMap({
    key: LOOKUP_CHART_CACHE_STORAGE_KEY,
    kind: "session",
    tenantId: getActiveCacheTenantId(),
  });
  try {
    window.sessionStorage.removeItem(LOOKUP_CHART_CACHE_STORAGE_KEY_V1);
  } catch {
    // ignore storage failures
  }
};
