export {
  DEFAULT_CACHE_TENANT_ID,
  getActiveCacheScopePrefix,
  getActiveCacheTenantId,
  normalizeCacheTenantId,
  setActiveCacheScopePrefix,
  setActiveCacheTenantId,
  setCacheScopeResolver,
  setCacheTenantResolver,
} from "./activeTenant";

export {
  PAGE_SNAPSHOT_MAX_AGE_MS,
  clearPageSnapshots,
  preparePageSnapshot,
  readPageSnapshot,
  type PageSnapshot,
} from "./pageSnapshot";

export {
  clearTenantBucketMap,
  readTenantBucket,
  readTenantBucketMapEntry,
  readTenantBucketStore,
  readTenantTtlSlot,
  removeTenantTtlSlot,
  updateTenantBucketMapEntry,
  writeTenantBucket,
  writeTenantBucketStore,
  writeTenantTtlSlot,
  type TenantBucketStore,
  type TtlSlotEntry,
  type WebStorageKind,
} from "./tenantScopedStorage";
