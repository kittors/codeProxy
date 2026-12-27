import type {
  ConfiguredModelAvailability,
  ModelAvailabilityItem,
  ModelAvailabilitySource,
  ModelConfigMetadataItem,
  ModelPathAvailabilityItem,
  ModelPricing,
  ModelPricingMode,
} from "@features/model-availability";
export type {
  ConfiguredModelAvailability,
  ModelAvailabilityItem,
  ModelAvailabilitySource,
  ModelConfigMetadataItem,
  ModelPathAvailabilityItem,
  ModelPricing,
  ModelPricingMode,
} from "@features/model-availability";

export type ModelScope = "active" | "library";
/** The virtual tab edits virtual models and loads no model data of its own. */
export type ModelPageTab = ModelScope | "virtual";

export interface ModelItem {
  id: string;
  owned_by: string;
  description: string;
  enabled: boolean;
  source: string;
  /** Runtime channels/providers that can serve this model (from configured-availability). */
  sources?: ModelAvailabilitySource[];
  pricing: ModelPricing;
  /** 手工定价：不跟随上架价自动更新。旧后端没有这个字段。 */
  priceLocked?: boolean;
  inputModalities: string[];
  outputModalities: string[];
  supportsVision: boolean;
}

export interface ModelOwnerPreset {
  value: string;
  label: string;
  description: string;
  enabled: boolean;
  modelCount?: number;
}

export interface ModelFormState {
  originalId: string | null;
  id: string;
  ownedBy: string;
  description: string;
  enabled: boolean;
  mode: ModelPricingMode;
  inputPrice: string;
  outputPrice: string;
  /** 缓存读取价。 */
  cachedPrice: string;
  cacheWritePrice: string;
  pricePerCall: string;
  /** 价格跟随上架价自动更新；undefined 表示后端还不支持，界面不出现这个开关。 */
  priceAuto?: boolean;
  /**
   * 改价时是否把最近 7 天已记录的请求全部按新价重算。不勾时后端只给当时没有价格、费用为 0 的
   * 请求补上费用，已按旧价算过的不动。
   */
  resyncHistory?: boolean;
}

export interface OwnerFormState {
  originalValue: string | null;
  value: string;
  label: string;
  description: string;
  enabled: boolean;
}

export interface ModelPricePoint {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** 自动更新换掉的一个价格。 */
export interface ModelPriceChange {
  modelId: string;
  at: string;
  before: ModelPricePoint;
  after: ModelPricePoint;
}

export interface ModelPriceRefreshState {
  enabled: boolean;
  intervalMinutes: number;
  /** 上次成功核对的时间；从未核对过为空。 */
  checkedAt: string;
  error: string;
  /** 最近的变动，新的在前。 */
  changes: ModelPriceChange[];
}

export interface OpenRouterModelSyncState {
  enabled: boolean;
  intervalMinutes: number;
  lastSyncAt: string;
  lastSuccessAt: string;
  lastError: string;
  lastSeen: number;
  lastAdded: number;
  lastUpdated: number;
  lastSkipped: number;
  running: boolean;
  /** 价格自动更新；旧后端没有时为 null。 */
  priceRefresh: ModelPriceRefreshState | null;
}

export interface OpenRouterModelSyncResult {
  seen: number;
  added: number;
  updated: number;
  skipped: number;
}
