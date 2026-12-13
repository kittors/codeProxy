import type { AuthFileItem, OAuthModelAliasEntry } from "./types";
import { parseDateLikeMs } from "./dateLike";
import type { QuotaItem } from "../quota/types";
import { normalizeQuotaLabel } from "./authFilesTagsAndPlan";

export * from "./authFilesCache";
export * from "./authFilesRestrictions";
export * from "./authFilesTagsAndPlan";
export * from "./authFilesUsageIndex";

export type AuthFileModelItem = { id: string; display_name?: string; type?: string; owned_by?: string };
export type AuthFileModelOwnerGroup = { value: string; label: string; description: string; models: AuthFileModelItem[] };

export const AUTH_FILES_PAGE_SIZE = 9;
export const MAX_AUTH_FILE_SIZE = 50 * 1024;

export const AUTH_FILES_QUOTA_PREVIEW_KEY = "authFilesPage.quotaPreview.v1";
export const AUTH_FILES_QUOTA_AUTO_REFRESH_KEY = "authFilesPage.quotaAutoRefreshMs.v1";
export const AUTH_FILES_FILES_VIEW_MODE_KEY = "authFilesPage.filesViewMode.v1";
export const AUTH_FILES_CARD_COLUMNS_KEY = "authFilesPage.cardColumns.v1";
export const AUTH_FILES_PAGE_SIZE_KEY = "authFilesPage.pageSize.v1";

export const AUTH_FILES_CARD_COLUMN_OPTIONS = [2, 3, 4, 5, 6] as const;
export type AuthFilesCardColumns = (typeof AUTH_FILES_CARD_COLUMN_OPTIONS)[number];
export const DEFAULT_AUTH_FILES_CARD_COLUMNS: AuthFilesCardColumns = 3;
export const AUTH_FILES_PAGE_SIZE_OPTIONS = [6, 9, 12, 15, 18, 24, 30, 36] as const;

export type QuotaPreviewMode = "5h" | "week";
/** Off / 60s / 300s only. Legacy 5s/10s/30s migrate safely via normalizeQuotaAutoRefreshMs. */
export type QuotaAutoRefreshMs = 0 | 60000 | 300000;
export type FilesViewMode = "table" | "cards";

/** Keep optional projections from partial shells; runtime restriction absence means cleared. */
export const mergeAuthFileWithLastGoodStatus = (
  fresh: AuthFileItem,
  previous?: AuthFileItem,
): AuthFileItem => {
  if (!previous) return fresh;
  const planType = fresh.plan_type ?? fresh.planType ?? previous.plan_type ?? previous.planType;
  return {
    ...fresh,
    auth_index: fresh.auth_index ?? previous.auth_index,
    authIndex: fresh.authIndex ?? previous.authIndex,
    auth_subject_id: fresh.auth_subject_id ?? previous.auth_subject_id,
    authSubjectId: fresh.authSubjectId ?? previous.authSubjectId,
    shared_subscription: fresh.shared_subscription ?? previous.shared_subscription,
    account_status_scope: fresh.account_status_scope ?? previous.account_status_scope,
    subject_scope: fresh.subject_scope ?? previous.subject_scope,
    share_eligible: fresh.share_eligible ?? previous.share_eligible,
    usage_history_complete:
      fresh.usage_history_complete ?? previous.usage_history_complete,
    usage_projected_since: fresh.usage_projected_since ?? previous.usage_projected_since,
    plan_type: planType,
    planType,
    subscription_started_at:
      fresh.subscription_started_at ?? previous.subscription_started_at,
    subscriptionStartedAt: fresh.subscriptionStartedAt ?? previous.subscriptionStartedAt,
    subscription_start_at: fresh.subscription_start_at ?? previous.subscription_start_at,
    subscriptionStartAt: fresh.subscriptionStartAt ?? previous.subscriptionStartAt,
    subscription_started_at_ms:
      fresh.subscription_started_at_ms ?? previous.subscription_started_at_ms,
    subscriptionStartedAtMs:
      fresh.subscriptionStartedAtMs ?? previous.subscriptionStartedAtMs,
    subscription_period: fresh.subscription_period ?? previous.subscription_period,
    subscriptionPeriod: fresh.subscriptionPeriod ?? previous.subscriptionPeriod,
    subscription_expires_at:
      fresh.subscription_expires_at ?? previous.subscription_expires_at,
    subscriptionExpiresAt: fresh.subscriptionExpiresAt ?? previous.subscriptionExpiresAt,
    subscription_expires_at_ms:
      fresh.subscription_expires_at_ms ?? previous.subscription_expires_at_ms,
    subscriptionExpiresAtMs:
      fresh.subscriptionExpiresAtMs ?? previous.subscriptionExpiresAtMs,
    subscription_remaining_minutes:
      fresh.subscription_remaining_minutes ?? previous.subscription_remaining_minutes,
    subscriptionRemainingMinutes:
      fresh.subscriptionRemainingMinutes ?? previous.subscriptionRemainingMinutes,
    subscription_expired: fresh.subscription_expired ?? previous.subscription_expired,
    subscriptionExpired: fresh.subscriptionExpired ?? previous.subscriptionExpired,
    restrictions: fresh.restrictions,
    claude_oauth_health: fresh.claude_oauth_health,
  };
};

export const formatFileSize = (bytes?: number): string => {
  const value = typeof bytes === "number" && Number.isFinite(bytes) ? bytes : 0;
  if (value <= 0) return "--";
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace(/\.0$/, "")} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1).replace(/\.0$/, "")} MB`;
};

export const formatModified = (file: AuthFileItem): string => {
  const raw = (file.modtime ?? file.modified) as unknown;
  if (!raw) return "--";
  const asNumber = Number(raw);
  const date =
    Number.isFinite(asNumber) && !Number.isNaN(asNumber)
      ? new Date(asNumber < 1e12 ? asNumber * 1000 : asNumber)
      : new Date(String(raw));
  return Number.isNaN(date.getTime()) ? "--" : date.toLocaleString();
};

const padDatePart = (value: number): string => String(value).padStart(2, "0");

export const dateLikeToDateTimeLocalInput = (value: unknown): string => {
  const ms = parseDateLikeMs(value);
  if (ms === null) return "";
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  return [
    date.getFullYear(),
    "-",
    padDatePart(date.getMonth() + 1),
    "-",
    padDatePart(date.getDate()),
    "T",
    padDatePart(date.getHours()),
    ":",
    padDatePart(date.getMinutes()),
  ].join("");
};

export const dateTimeLocalInputToIso = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
};

export const isRuntimeOnlyAuthFile = (file: AuthFileItem): boolean => {
  const raw = (file.runtime_only ?? file.runtimeOnly) as unknown;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") return raw.trim().toLowerCase() === "true";
  return false;
};

export const downloadTextAsFile = (content: string, filename: string) => {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  downloadBlobAsFile(blob, filename);
};

export const downloadBlobAsFile = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 800);
};

export const parseAdditionalQuotaWindowLabel = (
  label: string,
): { name: string; window: "5h" | "weekly" } | null => {
  const match = String(label ?? "").match(/^(.+?)\s*[:：]\s*(5h|weekly)$/i);
  if (!match) return null;
  const name = match[1]?.trim();
  if (!name) return null;
  return {
    name,
    window: match[2]?.toLowerCase() === "5h" ? "5h" : "weekly",
  };
};

export const pickQuotaPreviewItem = (
  items: QuotaItem[],
  mode: QuotaPreviewMode,
): QuotaItem | null => {
  if (!Array.isArray(items) || items.length === 0) return null;

  const patterns =
    mode === "week"
      ? ["weekly", "week", "周", "7天", "seven_day", "seven day"]
      : ["_5h", "5h", "5小时", "five_hour", "five hour"];

  const match = items.find((item) => {
    const key = normalizeQuotaLabel(item.label);
    return patterns.some((p) => key.includes(normalizeQuotaLabel(p)));
  });

  return match ?? items[0] ?? null;
};

export const normalizeQuotaAutoRefreshMs = (value: unknown): QuotaAutoRefreshMs => {
  const parsed = typeof value === "number" ? value : Number(value);
  // Default Off: never auto-fan-out on first visit.
  if (!Number.isFinite(parsed)) return 0;
  const rounded = Math.max(0, Math.round(parsed));
  if (rounded === 0) return 0;
  // Legacy 5s/10s/30s (and any sub-minute) → 60s so old localStorage cannot resume storms.
  if (rounded > 0 && rounded < 60_000) return 60_000;
  if (rounded === 60_000) return 60_000;
  if (rounded === 300_000) return 300_000;
  // Anything else ≥ 60s clamps to nearest allowed bucket (prefer 60s over inventing intervals).
  if (rounded > 60_000 && rounded < 300_000) return 60_000;
  if (rounded >= 300_000) return 300_000;
  return 0;
};

export const normalizeAuthFilesCardColumns = (value: unknown): AuthFilesCardColumns => {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_AUTH_FILES_CARD_COLUMNS;
  const rounded = Math.round(parsed);
  return (AUTH_FILES_CARD_COLUMN_OPTIONS as readonly number[]).includes(rounded)
    ? (rounded as AuthFilesCardColumns)
    : DEFAULT_AUTH_FILES_CARD_COLUMNS;
};

export const normalizeAuthFilesPageSize = (value: unknown): number => {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return AUTH_FILES_PAGE_SIZE;
  const rounded = Math.round(parsed);
  return Math.min(
    AUTH_FILES_PAGE_SIZE_OPTIONS[AUTH_FILES_PAGE_SIZE_OPTIONS.length - 1],
    Math.max(AUTH_FILES_PAGE_SIZE_OPTIONS[0], rounded),
  );
};

export const alignAuthFilesPageSizeToColumns = (
  pageSize: unknown,
  columns: unknown,
): number => {
  const normalizedColumns = normalizeAuthFilesCardColumns(columns);
  const normalizedPageSize = normalizeAuthFilesPageSize(pageSize);
  return normalizedColumns * Math.max(1, Math.round(normalizedPageSize / normalizedColumns));
};

/** Read + migrate auto-refresh localStorage immediately (write-back allowed buckets only). */
export const readAndMigrateQuotaAutoRefreshMs = (
  storageKey: string = AUTH_FILES_QUOTA_AUTO_REFRESH_KEY,
): QuotaAutoRefreshMs => {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw == null) {
      window.localStorage.setItem(storageKey, JSON.stringify(0));
      return 0;
    }
    let parsed: unknown = raw;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      // keep raw string
    }
    const normalized = normalizeQuotaAutoRefreshMs(parsed);
    const rawNumber =
      typeof parsed === "number"
        ? parsed
        : typeof parsed === "string"
          ? Number(parsed)
          : Number.NaN;
    if (!Number.isFinite(rawNumber) || rawNumber !== normalized) {
      window.localStorage.setItem(storageKey, JSON.stringify(normalized));
    }
    return normalized;
  } catch {
    return 0;
  }
};

export type ChannelEditorState = {
  open: boolean;
  fileName: string;
  label: string;
  saving: boolean;
  error: string | null;
};

export type CodexOAuthAdmissionAllowedClient = {
  id: string;
  label: string;
  description?: string;
};

export type CodexOAuthAdmissionEditorState = {
  fileName: string;
  supported: boolean;
  enabled: boolean;
  allowedClients: string[];
  availableAllowedClients: CodexOAuthAdmissionAllowedClient[];
  saving: boolean;
  error: string | null;
};

/** xAI OAuth endpoint mode: false = Grok Build/CLI, true = official API. */
export type XAIEndpointEditorState = {
  fileName: string;
  supported: boolean;
  usingApi: boolean;
  saving: boolean;
  error: string | null;
};

export type AliasRow = OAuthModelAliasEntry & { id: string };

export const buildAliasRows = (entries: OAuthModelAliasEntry[] | undefined): AliasRow[] => {
  if (!entries?.length) {
    return [{ id: `row-${Date.now()}`, name: "", alias: "" }];
  }
  return entries.map((entry) => ({
    id: `row-${entry.name}-${entry.alias}-${entry.fork ? "1" : "0"}`,
    ...entry,
  }));
};
