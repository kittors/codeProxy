import type { AuthFileItem } from "./types";
import type { QuotaState } from "../quota/types";
import { resolveCodexPlanType } from "../quota/resolvers";
import { normalizePlanType } from "../quota/parsers";

export const normalizeProviderKey = (value: string): string => value.trim().toLowerCase();

export const normalizeTagValue = (value: unknown): string => {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, "-").toLowerCase();
};

export const normalizeTagList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  value.forEach((entry) => {
    const normalized = normalizeTagValue(entry);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    tags.push(normalized);
  });
  return tags;
};

export const buildAuthFileDisplayTags = (
  defaultTags: string[],
  customTags: string[],
  hiddenDefaultTags: string[],
): string[] => {
  const hiddenSet = new Set(normalizeTagList(hiddenDefaultTags));
  return normalizeTagList([
    ...normalizeTagList(defaultTags).filter((tag) => !hiddenSet.has(tag)),
    ...normalizeTagList(customTags),
  ]);
};

export const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const matchesModelPattern = (modelId: string, pattern: string): boolean => {
  const rawModel = String(modelId ?? "").trim();
  const rawPattern = String(pattern ?? "").trim();
  if (!rawModel || !rawPattern) return false;

  if (!rawPattern.includes("*")) {
    return rawModel.toLowerCase() === rawPattern.toLowerCase();
  }

  const escaped = escapeRegExp(rawPattern).replace(/\\\*/g, ".*");
  try {
    const regex = new RegExp(`^${escaped}$`, "i");
    return regex.test(rawModel);
  } catch {
    return false;
  }
};

export const normalizeQuotaLabel = (label: string): string =>
  String(label ?? "")
    .trim()
    .toLowerCase();

/** Codex-only: weekly budget (USD) thresholds for Pro multiplier badges. */
export const CODEX_PRO_20X_WEEKLY_BUDGET_USD = 1000;
export const CODEX_PRO_5X_WEEKLY_BUDGET_USD = 200;
export const XAI_SUPERGROK_HEAVY_WEEKLY_BUDGET_USD = 400;

export type AuthFileCycleBudgetStats = {
  cycleCostTotal?: number | null;
  weeklyQuotaUsedPercent?: number | null;
};

/** cost / (used%/100) → estimated full-window budget; null when underdetermined. */
export const estimateQuotaBudgetUsd = (
  cost: number | null | undefined,
  usedPercent: number | null | undefined,
): number | null => {
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost <= 0) return null;
  if (typeof usedPercent !== "number" || !Number.isFinite(usedPercent)) return null;
  const normalizedUsed = Math.min(100, Math.max(0, usedPercent));
  if (normalizedUsed <= 0) return null;
  return cost / (normalizedUsed / 100);
};

/**
 * Codex Pro only: map estimated weekly USD budget → pro_20x / pro_5x / pro.
 * Non-pro base plans pass through unchanged; missing budget falls back to plain pro,
 * or keeps a previously resolved pro_Nx tier so partial refresh does not flash PRO.
 */
export const resolveCodexProMultiplierTier = (
  basePlan: string | null | undefined,
  estimatedWeeklyBudgetUsd: number | null | undefined,
  previousTier?: string | null,
): string | null => {
  const base = normalizeTagValue(basePlan);
  if (!base) return null;
  if (base === "pro_20x" || base === "pro-20x") return "pro_20x";
  if (base === "pro_5x" || base === "pro-5x") return "pro_5x";
  if (base !== "pro" && base !== "chatgptpro") return base;
  if (
    typeof estimatedWeeklyBudgetUsd !== "number" ||
    !Number.isFinite(estimatedWeeklyBudgetUsd) ||
    estimatedWeeklyBudgetUsd <= 0
  ) {
    const previous = normalizeTagValue(previousTier);
    if (previous === "pro_20x" || previous === "pro-20x") return "pro_20x";
    if (previous === "pro_5x" || previous === "pro-5x") return "pro_5x";
    return "pro";
  }
  if (estimatedWeeklyBudgetUsd >= CODEX_PRO_20X_WEEKLY_BUDGET_USD) return "pro_20x";
  if (estimatedWeeklyBudgetUsd >= CODEX_PRO_5X_WEEKLY_BUDGET_USD) return "pro_5x";
  return "pro";
};

export const resolveAuthFileDisplayPlanType = (
  file: AuthFileItem,
  quotaState?: QuotaState | null,
  cycleStats?: AuthFileCycleBudgetStats | null,
  previousDisplayPlan?: string | null,
): string | null => {
  const base = resolveAuthFilePlanType(file, quotaState);
  if (!base) return null;
  const provider = normalizeProviderKey(resolveFileType(file));
  if (provider === "codex") {
    const budget = estimateQuotaBudgetUsd(
      cycleStats?.cycleCostTotal,
      cycleStats?.weeklyQuotaUsedPercent,
    );
    return resolveCodexProMultiplierTier(base, budget, previousDisplayPlan);
  }
  if (provider === "xai" || provider === "grok") {
    const norm = normalizeTagValue(base);
    if (norm === "supergrok-heavy" || norm === "supergrok_heavy" || norm === "supergrokheavy") return "supergrok-heavy";
    const budget = estimateQuotaBudgetUsd(cycleStats?.cycleCostTotal, cycleStats?.weeklyQuotaUsedPercent);
    if (typeof budget === "number" && Number.isFinite(budget) && budget > 0) {
      return budget > XAI_SUPERGROK_HEAVY_WEEKLY_BUDGET_USD ? "supergrok-heavy" : base;
    }
    const prev = normalizeTagValue(previousDisplayPlan);
    if (prev === "supergrok-heavy" || prev === "supergrok_heavy" || prev === "supergrokheavy") return "supergrok-heavy";
    return base;
  }
  return base;
};

/**
 * 会员等级，五档，由低到高。徽章按档位决定「有多隆重」，颜色由厂商品牌色决定：
 * - free：免费（描边）；
 * - entry：入门付费（Plus 这类，品牌色淡底）；
 * - pro：专业 / 团队（Pro、Max、Team、SuperGrok……，品牌实色）；
 * - max：高阶倍数（Pro 5x、Max 5x，品牌渐变）；
 * - ultra：旗舰（Pro 20x、Max 20x、SuperGrok Heavy、Ultra、Enterprise，双色渐变 + 皇冠）。
 * 认不出的付费名称按入门档处理：宁可低调，也不把未知套餐渲染成旗舰。
 */
export type PlanTier = "free" | "entry" | "pro" | "max" | "ultra";

const PLAN_TIER_BY_KEY: Record<string, PlanTier> = {
  free: "free",
  plus: "entry",
  standard: "entry",
  basic: "entry",
  lite: "entry",
  starter: "entry",
  go: "entry",
  pro: "pro",
  chatgptpro: "pro",
  max: "pro",
  team: "pro",
  business: "pro",
  premium: "pro",
  supergrok: "pro",
  pro_5x: "max",
  "pro-5x": "max",
  max_5x: "max",
  "max-5x": "max",
  pro_20x: "ultra",
  "pro-20x": "ultra",
  max_20x: "ultra",
  "max-20x": "ultra",
  "supergrok-heavy": "ultra",
  supergrok_heavy: "ultra",
  supergrokheavy: "ultra",
  ultra: "ultra",
  enterprise: "ultra",
};

export const planTierOf = (planType: string | null | undefined): PlanTier => {
  const normalized = normalizeTagValue(planType);
  if (!normalized || normalized === "unknown") return "free";
  return PLAN_TIER_BY_KEY[normalized] ?? "entry";
};

/** Short membership chip copy (PRO / PLUS / PRO 20X), distinct from soft info tags. */
export const formatPlanBadgeLabel = (planType: string | null | undefined): string => {
  const normalized = normalizeTagValue(planType);
  if (!normalized) return "";
  if (
    normalized === "supergrok-heavy" ||
    normalized === "supergrok_heavy" ||
    normalized === "supergrokheavy"
  ) {
    return "SUPERGROK HEAVY";
  }
  if (normalized === "supergrok") return "SUPERGROK";
  if (normalized === "free") return "FREE";
  if (normalized === "plus") return "PLUS";
  if (normalized === "pro_20x" || normalized === "pro-20x") return "PRO 20X";
  if (normalized === "pro_5x" || normalized === "pro-5x") return "PRO 5X";
  if (normalized === "pro" || normalized === "chatgptpro") return "PRO";
  if (normalized === "max_20x" || normalized === "max-20x") return "MAX 20X";
  if (normalized === "max_5x" || normalized === "max-5x") return "MAX 5X";
  if (normalized === "max") return "MAX";
  if (normalized === "team") return "TEAM";
  if (normalized === "premium") return "PREMIUM";
  if (normalized === "business") return "BUSINESS";
  if (normalized === "enterprise") return "ENTERPRISE";
  return normalized.replace(/[-_]+/g, " ").toUpperCase();
};

/**
 * resolveFileType 认得的供应商类型（以前借用灰色供应商标签类表的键，标签改成品牌色后单独列出）。
 * 长的先匹配，"gemini-cli-xxx" 不会被 "gemini" 截走。
 */
// prettier-ignore
const KNOWN_AUTH_FILE_PROVIDER_KEYS = [
  "qwen", "kimi", "gemini", "gemini-cli", "aistudio", "claude", "codex", "antigravity", "iflow", "vertex",
].sort((left, right) => right.length - left.length);

const trimAuthFileExtension = (name: string): string =>
  String(name ?? "")
    .trim()
    .replace(/\.[^.]+$/u, "");

const matchKnownAuthFileProviderKey = (value: string): string => {
  const normalized = normalizeProviderKey(value);
  if (!normalized) return "";
  return (
    KNOWN_AUTH_FILE_PROVIDER_KEYS.find(
      (providerKey) => normalized === providerKey || normalized.startsWith(`${providerKey}-`),
    ) ?? ""
  );
};

export const resolveFileType = (file: AuthFileItem): string => {
  const type = typeof file.type === "string" ? file.type : "";
  const provider = typeof file.provider === "string" ? file.provider : "";
  const directMatch =
    matchKnownAuthFileProviderKey(type) || matchKnownAuthFileProviderKey(provider);
  if (directMatch) return directMatch;

  const explicitCandidate = normalizeProviderKey(type || provider);
  if (explicitCandidate) return explicitCandidate;

  const fromName = trimAuthFileExtension(String(file.name || ""));
  const nameMatch = matchKnownAuthFileProviderKey(fromName);
  if (nameMatch) return nameMatch;

  return normalizeProviderKey(fromName) || "unknown";
};

export const resolveProviderLabel = (providerKey: string): string => {
  const normalized = normalizeProviderKey(providerKey);
  if (!normalized || normalized === "all") return "All";
  return normalized.replace(
    /(^|-)([a-z])/g,
    (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`,
  );
};

const codexFilenamePlanSuffixes = new Set([
  "plus",
  "pro",
  "free",
  "team",
  "premium",
  "business",
  "enterprise",
]);

const readCodexFilenameChannelName = (fileName: string): string => {
  const normalized = String(fileName ?? "")
    .trim()
    .toLowerCase();
  const base = trimAuthFileExtension(normalized);
  if (!base.startsWith("codex-")) return "";
  const rest = base.slice("codex-".length);
  if (!rest) return "";
  const parts = rest.split("-").filter(Boolean);
  if (parts.length === 0) return "";

  const emailIndex = parts.findIndex((part) => part.includes("@"));
  if (emailIndex >= 0) {
    return parts[emailIndex] ?? "";
  }

  const lastPart = parts.at(-1) ?? "";
  if (codexFilenamePlanSuffixes.has(lastPart) && parts.length > 1) {
    return parts.slice(0, -1).join("-");
  }

  return "";
};

const readCodexFilenamePlanType = (fileName: string): string | null => {
  const normalized = String(fileName ?? "")
    .trim()
    .toLowerCase();
  const base = trimAuthFileExtension(normalized);
  if (!base.startsWith("codex-")) return null;
  const rest = base.slice("codex-".length);
  if (!rest) return null;
  const parts = rest.split("-").filter(Boolean);
  const lastPart = parts.at(-1) ?? "";
  return codexFilenamePlanSuffixes.has(lastPart) ? lastPart : null;
};

export const readAuthFileChannelName = (file: AuthFileItem): string => {
  const candidates = [file.label, file.email];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  if (normalizeProviderKey(resolveFileType(file)) === "codex") {
    const fromName = readCodexFilenameChannelName(String(file.name || ""));
    if (fromName) return fromName;
  }
  return "";
};

export const isOauthAuthFile = (file: AuthFileItem): boolean =>
  String(file.account_type || "")
    .trim()
    .toLowerCase() === "oauth";

export const canRenameAuthFileChannel = (file: AuthFileItem): boolean =>
  isOauthAuthFile(file) ||
  normalizeProviderKey(resolveFileType(file)) === "kimi" ||
  normalizeProviderKey(resolveFileType(file)) === "codex";

export const resolveAuthFileDisplayName = (file: AuthFileItem): string => {
  const channelName = readAuthFileChannelName(file);
  if (canRenameAuthFileChannel(file) && channelName) return channelName;
  return String(file.name || "");
};

export const resolveAuthFileSortKey = (file: AuthFileItem): string => {
  const channelName = readAuthFileChannelName(file);
  const fileName = String(file.name || "").trim();
  return `${channelName || fileName}\u0000${fileName}`;
};

export const authFilesSortCollator = new Intl.Collator("zh-Hans-CN", {
  numeric: true,
  sensitivity: "base",
});

export const readAuthFileDefaultTags = (file: AuthFileItem): string[] =>
  normalizeTagList(file.default_tags);

export const readAuthFileCustomTags = (file: AuthFileItem): string[] =>
  normalizeTagList(file.custom_tags);

export const readAuthFileHiddenDefaultTags = (file: AuthFileItem): string[] =>
  normalizeTagList(file.hidden_default_tags);

export const readAuthFileTagCandidates = (file: AuthFileItem): string[] =>
  normalizeTagList([
    ...readAuthFileDefaultTags(file),
    ...readAuthFileCustomTags(file),
    ...resolveAuthFileDisplayTags(file),
  ]);

export const resolveAuthFileDisplayTags = (file: AuthFileItem): string[] => {
  if (Array.isArray(file.display_tags)) {
    const displayTags = normalizeTagList(file.display_tags);
    const candidates = normalizeTagList([
      ...readAuthFileDefaultTags(file),
      ...readAuthFileCustomTags(file),
    ]);
    if (candidates.length === 0) return displayTags;
    const candidateSet = new Set(candidates);
    return displayTags.filter((tag) => candidateSet.has(normalizeTagValue(tag)));
  }
  return buildAuthFileDisplayTags(
    readAuthFileDefaultTags(file),
    readAuthFileCustomTags(file),
    readAuthFileHiddenDefaultTags(file),
  );
};

export const shouldShowAuthFileDisplayTag = (file: AuthFileItem, tag: unknown): boolean => {
  const normalizedTag = normalizeTagValue(tag);
  if (!normalizedTag) return false;

  if (Array.isArray(file.display_tags)) {
    return resolveAuthFileDisplayTags(file).includes(normalizedTag);
  }

  return !readAuthFileHiddenDefaultTags(file).includes(normalizedTag);
};

export const resolveAuthFilePlanType = (
  file: AuthFileItem,
  quotaState?: QuotaState | null,
): string | null =>
  resolveCodexPlanType(file) ??
  readCodexFilenamePlanType(String(file.name || "")) ??
  normalizePlanType(quotaState?.planType);

/**
 * Plan badges may come from auth-file tags (Codex plus/pro) or quota state (xAI SuperGrok).
 * Only enforce display_tags visibility when the plan is part of the file's default tags;
 * quota-derived plans are always shown when resolved.
 */
export const shouldShowAuthFilePlanBadge = (
  file: AuthFileItem,
  planType: string | null | undefined,
): boolean => {
  const normalized = normalizeTagValue(planType);
  if (!normalized) return false;
  const defaultTags = readAuthFileDefaultTags(file);
  if (defaultTags.includes(normalized)) {
    return shouldShowAuthFileDisplayTag(file, normalized);
  }
  return true;
};

export const resolveAuthFileSupplementalTags = (
  file: AuthFileItem,
  quotaState?: QuotaState | null,
): string[] => {
  const hiddenByPrimaryBadges = new Set<string>();
  const typeTag = normalizeTagValue(resolveFileType(file));
  if (typeTag) hiddenByPrimaryBadges.add(typeTag);
  const planTag = normalizeTagValue(resolveAuthFilePlanType(file, quotaState) ?? "");
  if (planTag) hiddenByPrimaryBadges.add(planTag);
  return resolveAuthFileDisplayTags(file).filter(
    (tag) => !hiddenByPrimaryBadges.has(normalizeTagValue(tag)),
  );
};
