import type { ApiKeyEntry } from "./api-keys";
import {
  EMPTY_PERIOD_SPENDING_LIMITS,
  isPeriodSpendingPeriod,
  normalizePeriodSpendingLimits,
  type CappedKey,
  type PeriodSpendingLimits,
} from "./period-spending";
import { apiClient } from "../client/client";
import { normalizePricing, type Pricing } from "./pricing";
import { isRecord } from "../client/response";
import type { PortalFeatureSwitch } from "./portal-access";
import {
  PROFILE_FORBIDDEN_CELLS,
  QUOTA_METRICS,
  QUOTA_WINDOWS,
  legacyQuotaMatrix,
  normalizeCappedCells,
  normalizeModelRoutes,
  normalizeModelRules,
  normalizeQuotaMatrix,
  periodLimitsFromQuotaMatrix,
  quotaCellKey,
  readAccessPolicyCapabilities,
  type AccessPolicyCapabilities,
  type CappedCell,
  type ModelRoute,
  type ModelRule,
  type QuotaMatrix,
} from "./access-policy";

export const CUSTOM_PERMISSION_PROFILE_ID = "__custom__";

export interface ApiKeyPermissionProfile {
  id: string;
  name: string;
  "daily-limit": number;
  "total-quota": number;
  "daily-spending-limit": number;
  "period-spending-limits": PeriodSpendingLimits;
  "concurrency-limit": number;
  "rpm-limit": number;
  "tpm-limit": number;
  "allowed-models": string[];
  "allowed-channels": string[];
  "allowed-channel-groups": string[];
  "system-prompt": string;
  /**
   * 模板的完整额度矩阵；旧后端时由扁平字段拼出。累计消费是给每个账号的一份，和账号自己的那份相加，
   * 只有声明 billing-rates 的后端认。
   */
  "quota-limits": QuotaMatrix;
  "model-rules": ModelRule[];
  "model-routes": ModelRoute[];
  /** 计费倍率，账号和 Key 可以各自改；没有设时是空对象。 */
  pricing?: Pricing;
  /** 这个模板单独设置的门户功能（功能 → 给不给），没列出的跟随门户设置；旧后端没有这个字段。 */
  "portal-features"?: Record<string, boolean>;
}

export interface ReplaceApiKeyPermissionProfilesOptions {
  syncAccounts?: boolean;
  /** 后端声明了 access-policy 时才提交矩阵、规则与路由。 */
  accessPolicy?: boolean;
  /** 后端声明了 billing-rates 时才提交累计消费与倍率。 */
  billingRates?: boolean;
  /**
   * 只提交这个模板的门户功能（后端声明了 portal-features 时才给）。整表保存会带上所有模板，别的模板
   * 手里这份可能是旧的，不带这个字段后端就保留原样。
   */
  portalFeaturesOf?: string;
}

export interface ReplaceApiKeyPermissionProfilesResult {
  appliedCount: number;
  cappedKeys: CappedKey[];
  cappedCells: CappedCell[];
}

export interface ApiKeyPermissionProfileList {
  items: ApiKeyPermissionProfile[];
  capabilities: AccessPolicyCapabilities;
  /** 门户功能对所有人的开关，编辑模板时对照用；旧后端是空的。 */
  portalFeatures: PortalFeatureSwitch[];
}

/** 清掉旧后端不让模板设的格子（累计消费）：它收到会整表拒绝。 */
const stripProfileForbiddenCells = (matrix: QuotaMatrix): QuotaMatrix => {
  const out = normalizeQuotaMatrix(matrix);
  for (const metric of QUOTA_METRICS) {
    for (const window of QUOTA_WINDOWS) {
      if (PROFILE_FORBIDDEN_CELLS.has(quotaCellKey(metric, window))) out[metric][window] = 0;
    }
  }
  return out;
};

const normalizePortalExceptions = (value: unknown): Record<string, boolean> =>
  isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
      )
    : {};

const normalizePortalSwitches = (value: unknown): PortalFeatureSwitch[] =>
  Array.isArray(value)
    ? value.filter(isRecord).flatMap((item) =>
        typeof item.id === "string"
          ? [
              {
                id: item.id,
                default: item.default === true,
                ...(typeof item.requires === "string" && item.requires ? { requires: item.requires } : {}),
              },
            ]
          : [],
      )
    : [];

const normalizeString = (value: unknown): string => String(value ?? "").trim();

const normalizeLimit = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const normalizeSpendingLimit = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const normalizeStringList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  value.forEach((item) => {
    const text = normalizeString(item);
    if (!text || seen.has(text)) return;
    seen.add(text);
    list.push(text);
  });
  return list;
};

export const makePermissionProfileId = (name = "profile") => {
  const slug = normalizeString(name)
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "profile"}-${Date.now().toString(36)}`;
};

export function normalizeApiKeyPermissionProfiles(raw: unknown): ApiKeyPermissionProfile[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item, index) => {
      if (!isRecord(item)) return null;
      const record = item;
      const name = normalizeString(record.name);
      const id = normalizeString(record.id) || `profile-${index + 1}`;
      if (!name) return null;

      return {
        id,
        name,
        "daily-limit": normalizeLimit(record["daily-limit"] ?? record.dailyLimit),
        "total-quota": normalizeLimit(record["total-quota"] ?? record.totalQuota),
        "daily-spending-limit": normalizePeriodSpendingLimits(
          record["period-spending-limits"] ?? record.periodSpendingLimits,
          record["daily-spending-limit"] ?? record.dailySpendingLimit,
        ).day,
        "period-spending-limits": normalizePeriodSpendingLimits(
          record["period-spending-limits"] ?? record.periodSpendingLimits,
          record["daily-spending-limit"] ?? record.dailySpendingLimit,
        ),
        "concurrency-limit": normalizeLimit(record["concurrency-limit"] ?? record.concurrencyLimit),
        "rpm-limit": normalizeLimit(record["rpm-limit"] ?? record.rpmLimit),
        "tpm-limit": normalizeLimit(record["tpm-limit"] ?? record.tpmLimit),
        "allowed-models": normalizeStringList(record["allowed-models"] ?? record.allowedModels),
        "allowed-channels": normalizeStringList(
          record["allowed-channels"] ?? record.allowedChannels,
        ),
        "allowed-channel-groups": normalizeStringList(
          record["allowed-channel-groups"] ?? record.allowedChannelGroups,
        ),
        "system-prompt": normalizeString(record["system-prompt"] ?? record.systemPrompt),
        "quota-limits": isRecord(record["quota-limits"])
          ? normalizeQuotaMatrix(record["quota-limits"])
          : legacyQuotaMatrix({
              periodSpendingLimits: record["period-spending-limits"] ?? record.periodSpendingLimits,
              dailySpendingLimit: record["daily-spending-limit"] ?? record.dailySpendingLimit,
              dailyLimit: record["daily-limit"] ?? record.dailyLimit,
              totalQuota: record["total-quota"] ?? record.totalQuota,
            }),
        "model-rules": normalizeModelRules(record["model-rules"]),
        "model-routes": normalizeModelRoutes(record["model-routes"]),
        pricing: normalizePricing(record.pricing),
        ...(isRecord(record["portal-features"])
          ? { "portal-features": normalizePortalExceptions(record["portal-features"]) }
          : {}),
      } satisfies ApiKeyPermissionProfile;
    })
    .filter((profile) => profile !== null);
}

/**
 * 序列化一个模板。扁平字段始终从矩阵同步写出，旧后端照样能保存它认识的格子；
 * accessPolicy 时再带上完整矩阵、规则与路由。
 */
export const serializeApiKeyPermissionProfile = (
  profile: ApiKeyPermissionProfile,
  options: { accessPolicy?: boolean; billingRates?: boolean; portalFeatures?: boolean } = {},
) => {
  const own =
    profile["quota-limits"] ??
    legacyQuotaMatrix({
      periodSpendingLimits: profile["period-spending-limits"],
      dailySpendingLimit: profile["daily-spending-limit"],
      dailyLimit: profile["daily-limit"],
      totalQuota: profile["total-quota"],
    });
  const matrix = options.billingRates ? normalizeQuotaMatrix(own) : stripProfileForbiddenCells(own);
  const period = periodLimitsFromQuotaMatrix(matrix);
  const base = {
    id: profile.id,
    name: profile.name,
    "daily-limit": normalizeLimit(matrix.requests.day),
    "total-quota": normalizeLimit(matrix.requests.lifetime),
    "daily-spending-limit": period.day,
    "period-spending-limits": normalizePeriodSpendingLimits(period),
    "concurrency-limit": normalizeLimit(profile["concurrency-limit"]),
    "rpm-limit": normalizeLimit(profile["rpm-limit"]),
    "tpm-limit": normalizeLimit(profile["tpm-limit"]),
    "allowed-channel-groups": normalizeStringList(profile["allowed-channel-groups"]),
    "allowed-channels": normalizeStringList(profile["allowed-channels"]),
    "allowed-models": normalizeStringList(profile["allowed-models"]),
    "system-prompt": normalizeString(profile["system-prompt"]),
    ...(options.portalFeatures ? { "portal-features": profile["portal-features"] ?? {} } : {}),
  };
  if (!options.accessPolicy) return base;
  return {
    ...base,
    "quota-limits": matrix,
    "model-rules": profile["model-rules"] ?? [],
    "model-routes": profile["model-routes"] ?? [],
    ...(options.billingRates ? { pricing: profile.pricing ?? {} } : {}),
  };
};

export function applyApiKeyPermissionProfile(
  entry: ApiKeyEntry,
  profile: ApiKeyPermissionProfile | null,
): ApiKeyEntry {
  if (!profile) {
    return {
      ...entry,
      "permission-profile-id": "",
      "daily-limit": 0,
      "total-quota": 0,
      "period-spending-limits": { ...EMPTY_PERIOD_SPENDING_LIMITS },
      "daily-spending-limit": 0,
      "concurrency-limit": 0,
      "rpm-limit": 0,
      "tpm-limit": 0,
      "allowed-channel-groups": [],
      "allowed-channels": [],
      "allowed-models": [],
      "system-prompt": "",
    };
  }

  return {
    ...entry,
    "permission-profile-id": profile.id,
    "daily-limit": profile["daily-limit"],
    "total-quota": profile["total-quota"],
    "daily-spending-limit": profile["period-spending-limits"].day,
    "period-spending-limits": { ...profile["period-spending-limits"] },
    "concurrency-limit": profile["concurrency-limit"],
    "rpm-limit": profile["rpm-limit"],
    "tpm-limit": profile["tpm-limit"],
    "allowed-channel-groups": [...profile["allowed-channel-groups"]],
    "allowed-channels": [...profile["allowed-channels"]],
    "allowed-models": [...profile["allowed-models"]],
    "system-prompt": profile["system-prompt"],
  };
}

export function hasApiKeyPermissionSettings(entry: ApiKeyEntry): boolean {
  return Boolean(
    (entry["daily-limit"] ?? 0) > 0 ||
    (entry["total-quota"] ?? 0) > 0 ||
    normalizeSpendingLimit(entry["spending-limit"]) > 0 ||
    Object.values(
      normalizePeriodSpendingLimits(entry["period-spending-limits"], entry["daily-spending-limit"]),
    ).some((limit) => limit > 0) ||
    (entry["concurrency-limit"] ?? 0) > 0 ||
    (entry["rpm-limit"] ?? 0) > 0 ||
    (entry["tpm-limit"] ?? 0) > 0 ||
    (entry["allowed-channel-groups"] ?? []).length > 0 ||
    (entry["allowed-channels"] ?? []).length > 0 ||
    (entry["allowed-models"] ?? []).length > 0 ||
    normalizeString(entry["system-prompt"]),
  );
}

const sameStringList = (a: string[] | undefined, b: string[]) => {
  const left = [...(a ?? [])].sort();
  const right = [...b].sort();
  return JSON.stringify(left) === JSON.stringify(right);
};

export function findMatchingPermissionProfile(
  entry: ApiKeyEntry,
  profiles: ApiKeyPermissionProfile[],
): ApiKeyPermissionProfile | null {
  return (
    profiles.find(
      (profile) =>
        normalizeLimit(entry["daily-limit"]) === profile["daily-limit"] &&
        normalizeLimit(entry["total-quota"]) === profile["total-quota"] &&
        JSON.stringify(
          normalizePeriodSpendingLimits(
            entry["period-spending-limits"],
            entry["daily-spending-limit"],
          ),
        ) === JSON.stringify(profile["period-spending-limits"]) &&
        normalizeLimit(entry["concurrency-limit"]) === profile["concurrency-limit"] &&
        normalizeLimit(entry["rpm-limit"]) === profile["rpm-limit"] &&
        normalizeLimit(entry["tpm-limit"]) === profile["tpm-limit"] &&
        sameStringList(entry["allowed-channel-groups"], profile["allowed-channel-groups"]) &&
        sameStringList(entry["allowed-channels"], profile["allowed-channels"]) &&
        sameStringList(entry["allowed-models"], profile["allowed-models"]) &&
        normalizeString(entry["system-prompt"]) === profile["system-prompt"],
    ) ?? null
  );
}

export function resolveEntryPermissionProfileId(
  entry: ApiKeyEntry,
  profiles: ApiKeyPermissionProfile[],
): string {
  const explicit = normalizeString(entry["permission-profile-id"]);
  if (explicit && profiles.some((profile) => profile.id === explicit)) return explicit;
  if (!hasApiKeyPermissionSettings(entry)) return "";
  const match = findMatchingPermissionProfile(entry, profiles);
  if (match) return match.id;
  return CUSTOM_PERMISSION_PROFILE_ID;
}

export const apiKeyPermissionProfilesApi = {
  async list(): Promise<ApiKeyPermissionProfile[]> {
    return (await this.listDetailed()).items;
  },

  async listDetailed(): Promise<ApiKeyPermissionProfileList> {
    const data = await apiClient.get<unknown>("/api-key-permission-profiles");
    const record = isRecord(data) ? data : {};
    return {
      items: normalizeApiKeyPermissionProfiles(
        record["api-key-permission-profiles"] ?? record.items ?? data,
      ),
      capabilities: readAccessPolicyCapabilities(record.capabilities),
      portalFeatures: normalizePortalSwitches(record["portal-features"]),
    };
  },

  async replace(
    profiles: ApiKeyPermissionProfile[],
    options: ReplaceApiKeyPermissionProfilesOptions = {},
  ): Promise<ReplaceApiKeyPermissionProfilesResult> {
    const items = profiles.map((profile) =>
      serializeApiKeyPermissionProfile(profile, {
        accessPolicy: options.accessPolicy,
        billingRates: options.billingRates,
        portalFeatures: profile.id === options.portalFeaturesOf,
      }),
    );
    const data = await apiClient.put<{
      applied_count?: unknown;
      "capped-keys"?: unknown;
      "capped-cells"?: unknown;
    }>(
      "/api-key-permission-profiles",
      options.syncAccounts ? { items, "sync-accounts": true } : items,
    );
    const appliedCount = Number(data?.applied_count ?? 0);
    const cappedKeys = Array.isArray(data?.["capped-keys"])
      ? data["capped-keys"].filter((item): item is CappedKey => {
          if (!isRecord(item)) return false;
          return (
            typeof item.id === "string" &&
            isPeriodSpendingPeriod(item.period) &&
            typeof item.from === "number" &&
            Number.isFinite(item.from) &&
            typeof item.to === "number" &&
            Number.isFinite(item.to)
          );
        })
      : [];
    return {
      appliedCount: Number.isFinite(appliedCount) ? appliedCount : 0,
      cappedKeys,
      cappedCells: normalizeCappedCells(data?.["capped-cells"]),
    };
  },
};
