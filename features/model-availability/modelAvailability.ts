import { apiClient } from "@code-proxy/api-client";
import { getActiveCacheTenantId } from "@code-proxy/domain";
import {
  getConfiguredAvailabilityCacheVersion,
  invalidateConfiguredModelAvailability,
} from "./configuredAvailabilityCache";
import {
  hasConfiguredAvailabilityPayloadShape,
  normalizeConfiguredModelAvailability,
  normalizeModelPathAvailability,
  type ConfiguredModelAvailability,
  type ModelPathAvailability,
} from "./modelMetadataNormalizers";
import {
  augmentPathAvailabilityWithMappedOwners,
  loadAuthGroupOwnerMappingMap,
  loadConfiguredModelAvailabilityFallback,
} from "./modelAvailabilityLoaders";

export * from "./modelMetadataNormalizers";
export { invalidateConfiguredModelAvailability };

/* ── Backend aggregation endpoint support ── */

const loadConfiguredAvailabilityEndpoint = async (
  requestPath: string,
): Promise<ConfiguredModelAvailability | null> => {
  const payload = await apiClient.get(requestPath);
  if (!hasConfiguredAvailabilityPayloadShape(payload)) return null;
  return normalizeConfiguredModelAvailability(payload);
};

/* ── In-flight/TTL cache (tenant-scoped) ── */

const CONFIGURED_AVAILABILITY_TTL_MS = 15_000;

type TenantConfiguredAvailabilityCache = {
  expiresAt: number;
  version: number;
  value: ConfiguredModelAvailability;
};

type TenantConfiguredAvailabilityInFlight = {
  version: number;
  promise: Promise<ConfiguredModelAvailability>;
};

interface GroupAvailabilityCacheEntry {
  expiresAt: number;
  cacheVersion: number;
  promise: Promise<ConfiguredModelAvailability>;
}

const GROUP_AVAILABILITY_TTL_MS = 15_000;

/** Per-tenant full-catalog cache (no channel-group filter). */
const configuredAvailabilityByTenant = new Map<string, TenantConfiguredAvailabilityCache>();
/** Per-tenant in-flight full-catalog request. */
const configuredAvailabilityInFlightByTenant = new Map<
  string,
  TenantConfiguredAvailabilityInFlight
>();
/**
 * Per-tenant channel-group availability cache.
 * Outer key = tenant id; inner key = sorted allowed groups.
 */
const groupAvailabilityByTenant = new Map<string, Map<string, GroupAvailabilityCacheEntry>>();

const tenantCacheKey = () => getActiveCacheTenantId();

export const loadConfiguredModelAvailability = async (options?: {
  allowedChannelGroups?: string[];
  /** Channel-group editor: list every channel-servable model, not only AllowedModels. */
  ignoreGroupAllowedModels?: boolean;
}): Promise<ConfiguredModelAvailability> => {
  const validGroups = (options?.allowedChannelGroups ?? [])
    .map((g) => String(g ?? "").trim())
    .filter(Boolean);
  const ignoreGroupAllowedModels = Boolean(options?.ignoreGroupAllowedModels);
  const loadFallback = async () =>
    loadConfiguredModelAvailabilityFallback(
      await loadAuthGroupOwnerMappingMap(),
    );
  const tenantId = tenantCacheKey();

  if (validGroups.length > 0) {
    // Separate cache keys so editor (ignore) and plaza (enforce) never share.
    const cacheKey = ignoreGroupAllowedModels
      ? `${validGroups.join(",")}|ignore_allowed`
      : validGroups.join(",");
    const now = Date.now();
    const cacheVersion = getConfiguredAvailabilityCacheVersion();
    let tenantGroupCache = groupAvailabilityByTenant.get(tenantId);
    if (!tenantGroupCache) {
      tenantGroupCache = new Map();
      groupAvailabilityByTenant.set(tenantId, tenantGroupCache);
    }
    const cached = tenantGroupCache.get(cacheKey);
    if (
      cached &&
      cached.cacheVersion === cacheVersion &&
      now < cached.expiresAt
    ) {
      return cached.promise;
    }
    const promise = (async (): Promise<ConfiguredModelAvailability> => {
      try {
        const params = new URLSearchParams();
        params.set("allowed_channel_groups", validGroups.join(","));
        if (ignoreGroupAllowedModels) {
          params.set("ignore_group_allowed_models", "1");
        }
        const result = await loadConfiguredAvailabilityEndpoint(
          `/models/configured-availability?${params.toString()}`,
        );
        if (!result) return loadFallback();
        const current = groupAvailabilityByTenant.get(tenantId) ?? new Map();
        current.set(cacheKey, {
          expiresAt: Date.now() + GROUP_AVAILABILITY_TTL_MS,
          cacheVersion,
          promise: Promise.resolve(result),
        });
        groupAvailabilityByTenant.set(tenantId, current);
        return result;
      } catch {
        return loadFallback();
      }
    })();
    tenantGroupCache.set(cacheKey, {
      expiresAt: now + GROUP_AVAILABILITY_TTL_MS,
      cacheVersion,
      promise,
    });
    return promise;
  }

  // Unscoped editor path (e.g. default group): still request full channel set.
  if (ignoreGroupAllowedModels) {
    const editorCacheKey = "__ignore_allowed__";
    const now = Date.now();
    const cacheVersion = getConfiguredAvailabilityCacheVersion();
    let tenantGroupCache = groupAvailabilityByTenant.get(tenantId);
    if (!tenantGroupCache) {
      tenantGroupCache = new Map();
      groupAvailabilityByTenant.set(tenantId, tenantGroupCache);
    }
    const cached = tenantGroupCache.get(editorCacheKey);
    if (
      cached &&
      cached.cacheVersion === cacheVersion &&
      now < cached.expiresAt
    ) {
      return cached.promise;
    }
    const promise = (async (): Promise<ConfiguredModelAvailability> => {
      try {
        const result = await loadConfiguredAvailabilityEndpoint(
          "/models/configured-availability?ignore_group_allowed_models=1",
        );
        if (!result) return loadFallback();
        const current = groupAvailabilityByTenant.get(tenantId) ?? new Map();
        current.set(editorCacheKey, {
          expiresAt: Date.now() + GROUP_AVAILABILITY_TTL_MS,
          cacheVersion,
          promise: Promise.resolve(result),
        });
        groupAvailabilityByTenant.set(tenantId, current);
        return result;
      } catch {
        return loadFallback();
      }
    })();
    tenantGroupCache.set(editorCacheKey, {
      expiresAt: now + GROUP_AVAILABILITY_TTL_MS,
      cacheVersion,
      promise,
    });
    return promise;
  }

  const now = Date.now();
  const cacheVersion = getConfiguredAvailabilityCacheVersion();
  const configuredAvailabilityCache = configuredAvailabilityByTenant.get(tenantId);
  if (
    configuredAvailabilityCache &&
    configuredAvailabilityCache.version === cacheVersion &&
    now < configuredAvailabilityCache.expiresAt
  ) {
    return configuredAvailabilityCache.value;
  }
  const configuredAvailabilityInFlight =
    configuredAvailabilityInFlightByTenant.get(tenantId);
  if (
    configuredAvailabilityInFlight &&
    configuredAvailabilityInFlight.version === cacheVersion
  ) {
    return configuredAvailabilityInFlight.promise;
  }

  const promise = (async (): Promise<ConfiguredModelAvailability> => {
    try {
      const result = await loadConfiguredAvailabilityEndpoint(
        "/models/configured-availability",
      );
      if (!result) return loadFallback();
      configuredAvailabilityByTenant.set(tenantId, {
        expiresAt: Date.now() + CONFIGURED_AVAILABILITY_TTL_MS,
        version: cacheVersion,
        value: result,
      });
      return result;
    } catch {
      // Fallback to old multi-API aggregation for backward compatibility.
      return loadFallback();
    }
  })();
  configuredAvailabilityInFlightByTenant.set(tenantId, {
    version: cacheVersion,
    promise,
  });

  try {
    return await promise;
  } finally {
    const current = configuredAvailabilityInFlightByTenant.get(tenantId);
    if (current?.promise === promise) {
      configuredAvailabilityInFlightByTenant.delete(tenantId);
    }
  }
};

export const loadModelPathAvailability =
  async (): Promise<ModelPathAvailability> =>
    augmentPathAvailabilityWithMappedOwners(
      normalizeModelPathAvailability(
        await apiClient.get("/model-path-availability"),
      ),
    );
