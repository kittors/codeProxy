import type {
  AuthFileItem,
  AuthFileRestriction,
  ClaudeOAuthHealth,
  ClaudeOAuthHealthWindow,
  ClaudeOAuthRuntimeProfile,
} from "./types";
import { isAntigravityFile } from "../quota/validators";
import {
  normalizeCooldownReason,
  resolveCooldownReasonTone,
  type AuthFileCooldownReason,
} from "./cooldowns";
import { parseDateLikeMs } from "./dateLike";
import {
  normalizeProviderKey,
  normalizeQuotaLabel,
  normalizeTagValue,
  resolveFileType,
} from "./authFilesTagsAndPlan";

/**
 * 下拉选项顺序即本数组顺序；类型由数组派生，避免选项与联合类型两处各自漂移。
 * "enabled" / "disabled" 是调度开关的互补两面，其余桶是错误信号，可与两者并存。
 */
export const AUTH_FILE_STATUS_FILTERS = [
  "all",
  "http-429",
  "http-auth",
  "http-5xx",
  "other-error",
  "enabled",
  "disabled",
] as const;
export type AuthFileStatusFilter = (typeof AUTH_FILE_STATUS_FILTERS)[number];

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const readOptionalBoolean = (value: unknown): boolean | undefined =>
  typeof value === "boolean" ? value : undefined;

export const readOptionalNumber = (value: unknown): number | undefined => {
  const numberValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : undefined;
};

const readOptionalHttpStatus = (value: unknown): number | undefined => {
  const status = readOptionalNumber(value);
  if (status === undefined) return undefined;
  const rounded = Math.round(status);
  return rounded >= 100 && rounded <= 599 ? rounded : undefined;
};

const sanitizeClaudeOAuthHealthWindow = (
  value: unknown,
): ClaudeOAuthHealthWindow | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: ClaudeOAuthHealthWindow = {};
  const status = readOptionalString(value.status);
  const resetAt = readOptionalString(value.reset_at);
  const utilization = readOptionalNumber(value.utilization);
  const exceeded = readOptionalBoolean(value.exceeded);
  const surpassedThreshold = readOptionalBoolean(value.surpassed_threshold);
  const updatedAt = readOptionalString(value.updated_at);

  if (status) output.status = status;
  if (resetAt) output.reset_at = resetAt;
  if (utilization !== undefined) output.utilization = utilization;
  if (exceeded !== undefined) output.exceeded = exceeded;
  if (surpassedThreshold !== undefined) output.surpassed_threshold = surpassedThreshold;
  if (updatedAt) output.updated_at = updatedAt;

  return Object.keys(output).length > 0 ? output : undefined;
};

const sanitizeClaudeOAuthRuntimeProfile = (
  value: unknown,
): ClaudeOAuthRuntimeProfile | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: ClaudeOAuthRuntimeProfile = {};
  const name = readOptionalString(value.name);
  const identityFingerprint = readOptionalString(value.identity_fingerprint);
  const transport = readOptionalString(value.transport);
  const egress = readOptionalString(value.egress);

  if (name) output.name = name;
  if (identityFingerprint) output.identity_fingerprint = identityFingerprint;
  if (transport) output.transport = transport;
  if (egress) output.egress = egress;

  return Object.keys(output).length > 0 ? output : undefined;
};

export const sanitizeClaudeOAuthHealthForCache = (
  value: unknown,
): ClaudeOAuthHealth | undefined => {
  if (!isPlainRecord(value)) return undefined;
  const output: ClaudeOAuthHealth = {};
  const enabled = readOptionalBoolean(value.enabled);
  const status = readOptionalString(value.status);
  const updatedAt = readOptionalString(value.updated_at);
  const refreshAvailable = readOptionalBoolean(value.refresh_available);
  const lastRuntimeStatus = readOptionalHttpStatus(value.last_runtime_status);
  const lastRuntimeAt = readOptionalString(value.last_runtime_at);
  const lastRefreshAt = readOptionalString(value.last_refresh_at);
  const last401At = readOptionalString(value.last_401_at);
  const last401Message = readOptionalString(value.last_401_message);
  const temporaryUntil = readOptionalString(value.temporary_unschedulable_until);
  const temporaryReason = readOptionalString(value.temporary_unschedulable_reason);
  const windows = isPlainRecord(value.windows) ? value.windows : undefined;
  const fiveHour = sanitizeClaudeOAuthHealthWindow(windows?.five_hour);
  const sevenDay = sanitizeClaudeOAuthHealthWindow(windows?.seven_day);
  const runtimeProfile = sanitizeClaudeOAuthRuntimeProfile(value.runtime_profile);

  if (enabled !== undefined) output.enabled = enabled;
  if (status) output.status = status;
  if (updatedAt) output.updated_at = updatedAt;
  if (refreshAvailable !== undefined) output.refresh_available = refreshAvailable;
  if (lastRuntimeStatus !== undefined) output.last_runtime_status = lastRuntimeStatus;
  if (lastRuntimeAt) output.last_runtime_at = lastRuntimeAt;
  if (lastRefreshAt) output.last_refresh_at = lastRefreshAt;
  if (last401At) output.last_401_at = last401At;
  if (last401Message) output.last_401_message = last401Message;
  if (temporaryUntil) output.temporary_unschedulable_until = temporaryUntil;
  if (temporaryReason) output.temporary_unschedulable_reason = temporaryReason;
  if (fiveHour || sevenDay) {
    output.windows = {
      ...(fiveHour ? { five_hour: fiveHour } : {}),
      ...(sevenDay ? { seven_day: sevenDay } : {}),
    };
  }
  if (runtimeProfile) output.runtime_profile = runtimeProfile;

  return Object.keys(output).length > 0 ? output : undefined;
};

export type AuthFileRestrictionBadge = {
  key: string;
  label: string;
  model?: string;
  reason?: string;
  quotaWindow?: string;
  quotaWindowMinutes?: number;
  quotaLimited?: boolean;
  cooldownReason?: AuthFileCooldownReason;
  recoverAtMs?: number;
  remainingText?: string;
  tone: "danger" | "warning" | "neutral";
};

const readRestrictionDateMs = (restriction: AuthFileRestriction): number | null =>
  parseDateLikeMs(restriction.next_retry_after) ?? parseDateLikeMs(restriction.next_recover_at);

// Grok/xAI weekly 402: user-facing recovery is the weekly period end (quota preview
// weekly_limit.resetAtMs), not short local probe NextRetryAfter when upstream omits reset.
const resolveRestrictionRecoverAtMs = (
  restriction: AuthFileRestriction,
  nowMs: number,
  weeklyResetAtMs?: number | null,
): number | null => {
  const quotaWindow = normalizeRestrictionQuotaWindow(restriction);
  const weekly =
    typeof weeklyResetAtMs === "number" && Number.isFinite(weeklyResetAtMs) && weeklyResetAtMs > nowMs
      ? weeklyResetAtMs
      : null;
  if (quotaWindow === "week" && weekly !== null) {
    return weekly;
  }
  return readRestrictionDateMs(restriction);
};

export const resolveAuthFileWeeklyQuotaResetAtMs = (
  items: Array<{ key?: string; label?: string; resetAtMs?: number }> | null | undefined,
): number | null => {
  if (!Array.isArray(items) || items.length === 0) return null;
  const weekly = items.find((item) => {
    const key = normalizeTagValue(item.key);
    if (["weekly_limit", "week", "seven_day"].includes(key) || key.includes("weekly")) return true;
    const label = normalizeQuotaLabel(item.label ?? "");
    return label.includes("weekly") || label.includes("week") || label.includes("周");
  });
  const resetAtMs = weekly?.resetAtMs;
  return typeof resetAtMs === "number" && Number.isFinite(resetAtMs) ? resetAtMs : null;
};

const isLegacyAuthRestrictionActive = (file: AuthFileItem): boolean => {
  if (file.unavailable === true) return true;
  const status = normalizeTagValue(file.status);
  if (status === "error") return true;
  return parseDateLikeMs(file.next_retry_after) !== null;
};

const getAuthLevelRestrictions = (file: AuthFileItem): AuthFileRestriction[] =>
  (Array.isArray(file.restrictions) ? file.restrictions : []).filter((r) => {
    if (normalizeTagValue(r.scope) === "model") return false;
    return !(isAntigravityFile(file) && Number(r.http_status) === 429 && file.unavailable !== true);
  });

const readRestrictionHttpStatus = (restriction: AuthFileRestriction): number | null => {
  const status = Number(restriction.http_status);
  return Number.isFinite(status) && status > 0 ? Math.round(status) : null;
};

const normalizeClaudeOAuthHealthToken = (value: unknown): string =>
  normalizeTagValue(value).replace(/_/g, "-");

export type ClaudeOAuthHealthBadge = {
  key: "refresh-pending" | "five-hour-limited" | "seven-day-limited";
  label: "OAuth refresh pending" | "5h limited" | "7d limited";
  tone: "danger" | "warning";
  status?: string;
  reason?: string;
  resetAtMs?: number;
  utilization?: number;
};

const CLAUDE_OAUTH_429_REASONS = new Set([
  "anthropic-5h-window-exhausted",
  "anthropic-7d-window-exhausted",
]);

const CLAUDE_OAUTH_LIMITED_WINDOW_STATUSES = new Set([
  "blocked",
  "error",
  "exceeded",
  "limited",
  "rate-limited",
  "rejected",
]);

const isClaudeOAuthHealthWindowLimited = (window: ClaudeOAuthHealthWindow | undefined): boolean => {
  if (!window) return false;
  const status = normalizeClaudeOAuthHealthToken(window.status);
  const utilization = readOptionalNumber(window.utilization);
  return (
    window.exceeded === true ||
    window.surpassed_threshold === true ||
    (utilization !== undefined && utilization >= 1) ||
    CLAUDE_OAUTH_LIMITED_WINDOW_STATUSES.has(status)
  );
};

export const isClaudeOAuthAuthFile = (file: AuthFileItem): boolean => {
  if (normalizeProviderKey(resolveFileType(file)) !== "claude") return false;
  const accountType = normalizeClaudeOAuthHealthToken(file.account_type);
  if (accountType) return accountType === "oauth";
  const health = sanitizeClaudeOAuthHealthForCache(file.claude_oauth_health);
  if (!health) return false;
  return Boolean(
    health.enabled === true ||
    health.refresh_available === true ||
    health.last_runtime_status ||
    normalizeClaudeOAuthHealthToken(health.status),
  );
};

export const resolveClaudeOAuthHealth = (file: AuthFileItem): ClaudeOAuthHealth | null => {
  if (!isClaudeOAuthAuthFile(file)) return null;
  return sanitizeClaudeOAuthHealthForCache(file.claude_oauth_health) ?? null;
};

const hasClaudeOAuthAuthFailure = (health: ClaudeOAuthHealth | null): boolean => {
  if (!health) return false;
  const status = normalizeClaudeOAuthHealthToken(health.status);
  const reason = normalizeClaudeOAuthHealthToken(health.temporary_unschedulable_reason);
  return (
    health.last_runtime_status === 401 ||
    health.last_runtime_status === 403 ||
    status === "refresh-pending" ||
    reason === "oauth-401"
  );
};

const hasClaudeOAuthRateLimit = (health: ClaudeOAuthHealth | null): boolean => {
  if (!health) return false;
  const reason = normalizeClaudeOAuthHealthToken(health.temporary_unschedulable_reason);
  return (
    health.last_runtime_status === 429 ||
    CLAUDE_OAUTH_429_REASONS.has(reason) ||
    isClaudeOAuthHealthWindowLimited(health.windows?.five_hour) ||
    isClaudeOAuthHealthWindowLimited(health.windows?.seven_day)
  );
};

export const resolveClaudeOAuthHealthBadges = (
  file: AuthFileItem,
  nowMs = Date.now(),
): ClaudeOAuthHealthBadge[] => {
  const health = resolveClaudeOAuthHealth(file);
  if (!health) return [];

  const badges: ClaudeOAuthHealthBadge[] = [];
  const reason = readOptionalString(health.temporary_unschedulable_reason);
  const temporaryUntilMs = parseDateLikeMs(health.temporary_unschedulable_until);
  if (
    hasClaudeOAuthAuthFailure(health) &&
    (temporaryUntilMs === null || temporaryUntilMs > nowMs)
  ) {
    badges.push({
      key: "refresh-pending",
      label: "OAuth refresh pending",
      tone: "warning",
      ...(health.status ? { status: health.status } : {}),
      ...(reason ? { reason } : {}),
      ...(temporaryUntilMs !== null ? { resetAtMs: temporaryUntilMs } : {}),
    });
  }

  const appendWindowBadge = (
    windowKey: "five-hour-limited" | "seven-day-limited",
    label: "5h limited" | "7d limited",
    window: ClaudeOAuthHealthWindow | undefined,
  ) => {
    if (!isClaudeOAuthHealthWindowLimited(window)) return;
    const resetAtMs = parseDateLikeMs(window?.reset_at);
    const utilization = readOptionalNumber(window?.utilization);
    badges.push({
      key: windowKey,
      label,
      tone: "danger",
      ...(window?.status ? { status: window.status } : {}),
      ...(resetAtMs !== null ? { resetAtMs } : {}),
      ...(utilization !== undefined ? { utilization } : {}),
    });
  };

  appendWindowBadge("five-hour-limited", "5h limited", health.windows?.five_hour);
  appendWindowBadge("seven-day-limited", "7d limited", health.windows?.seven_day);

  return badges;
};

const hasRestrictionErrorSignal = (restriction: AuthFileRestriction): boolean => {
  if (readRestrictionHttpStatus(restriction) !== null) return true;
  if (restriction.unavailable === true || restriction.quota_exceeded === true) return true;
  if (normalizeTagValue(restriction.status) === "error") return true;
  return Boolean(
    String(restriction.reason ?? restriction.code ?? restriction.status_message ?? "").trim(),
  );
};

export const resolveAuthFileStatusBuckets = (file: AuthFileItem): Set<AuthFileStatusFilter> => {
  const buckets = new Set<AuthFileStatusFilter>();
  // disabled 缺省表示账号仍参与调度，故「启用」取 disabled 的补集；错误桶只描述上游返回，可并存。
  buckets.add(file.disabled === true ? "disabled" : "enabled");
  const claudeOAuthHealth = resolveClaudeOAuthHealth(file);

  const restrictions = getAuthLevelRestrictions(file);
  const statuses = restrictions
    .map(readRestrictionHttpStatus)
    .filter((status): status is number => status !== null);

  const has429 = statuses.includes(429) || hasClaudeOAuthRateLimit(claudeOAuthHealth);
  const hasAuthError =
    statuses.some((status) => status === 401 || status === 403) ||
    hasClaudeOAuthAuthFailure(claudeOAuthHealth);
  const hasServerError = statuses.some((status) => status >= 500);
  const hasOtherHttpError = statuses.some(
    (status) => status !== 429 && status !== 401 && status !== 403 && status < 500,
  );

  if (has429) buckets.add("http-429");
  if (hasAuthError) buckets.add("http-auth");
  if (hasServerError) buckets.add("http-5xx");

  const hasErrorSignal =
    isLegacyAuthRestrictionActive(file) || restrictions.some(hasRestrictionErrorSignal);
  if (hasErrorSignal && ((!has429 && !hasAuthError && !hasServerError) || hasOtherHttpError)) {
    buckets.add("other-error");
  }

  return buckets;
};

export const authFileMatchesStatusFilter = (
  file: AuthFileItem,
  statusFilter: AuthFileStatusFilter,
): boolean => {
  if (statusFilter === "all") return true;
  return resolveAuthFileStatusBuckets(file).has(statusFilter);
};

export const formatAuthFileRestrictionRemaining = (
  recoverAtMs: number,
  nowMs = Date.now(),
  labels: { day: string; hour: string; minute: string; second: string } = {
    day: "d",
    hour: "h",
    minute: "m",
    second: "s",
  },
): string => {
  let seconds = Math.max(0, Math.ceil((recoverAtMs - nowMs) / 1000));
  const days = Math.floor(seconds / 86400);
  seconds -= days * 86400;
  const hours = Math.floor(seconds / 3600);
  seconds -= hours * 3600;
  const minutes = Math.floor(seconds / 60);
  seconds -= minutes * 60;

  const parts: string[] = [];
  if (days) parts.push(`${days}${labels.day}`);
  if (hours) parts.push(`${hours}${labels.hour}`);
  if (minutes) parts.push(`${minutes}${labels.minute}`);
  parts.push(`${seconds || 1}${labels.second}`);
  return parts.join(" ");
};

const resolveRestrictionLabel = (restriction: AuthFileRestriction): string => {
  const status = Number(restriction.http_status);
  if (Number.isFinite(status) && status > 0) return `${Math.round(status)} Error`;
  if (restriction.quota_exceeded || restriction.reason === "quota") return "Quota Limited";
  return "Restricted";
};

const resolveRestrictionTone = (
  restriction: AuthFileRestriction,
): AuthFileRestrictionBadge["tone"] => {
  const status = Number(restriction.http_status);
  if (status === 401 || status === 403 || status === 429 || restriction.quota_exceeded) {
    return "danger";
  }
  if (status >= 500 || restriction.retryable) return "warning";
  return "neutral";
};

const isQuotaRestriction = (restriction: AuthFileRestriction): boolean => {
  const status = Number(restriction.http_status);
  if (status === 429) return true;
  if (restriction.quota_exceeded || normalizeTagValue(restriction.reason) === "quota") return true;
  const message = String(restriction.status_message ?? "").toLowerCase();
  return message.includes("usage_limit") || message.includes("usage limit");
};

const normalizeRestrictionQuotaWindow = (restriction: AuthFileRestriction): string => {
  const raw = normalizeTagValue(restriction.quota_window);
  if (raw === "5h" || raw === "five_hour" || raw === "five-hour" || raw === "primary") {
    return "5h";
  }
  if (raw === "week" || raw === "weekly" || raw === "7d" || raw === "secondary") {
    return "week";
  }
  const minutes = Number(restriction.quota_window_minutes);
  if (minutes === 300) return "5h";
  if (minutes === 10080) return "week";
  return raw;
};

const resolveRestrictionReason = (restriction: AuthFileRestriction): string => {
  const rawMessage = String(restriction.status_message || "").trim();
  if (rawMessage) {
    try {
      const parsed = JSON.parse(rawMessage) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const error = record.error;
        if (error && typeof error === "object" && !Array.isArray(error)) {
          const errorRecord = error as Record<string, unknown>;
          const message = String(errorRecord.message ?? "").trim();
          if (message) return message;
          const type = String(errorRecord.type ?? "").trim();
          if (type && type !== "usage_limit_reached") return type;
        }
        const topMessage = String(record.message ?? "").trim();
        if (topMessage) return topMessage;
      }
    } catch {
      // Keep raw non-JSON upstream bodies (often the full 429 text).
      return rawMessage;
    }
  }
  const reason = String(restriction.reason || restriction.code || "").trim();
  if (reason && reason !== "quota") return reason;
  const status = Number(restriction.http_status);
  if (status === 429) {
    // quota reason alone is not user-facing; surface a clear rate-limit label.
    return "rate limited (HTTP 429)";
  }
  if (reason) return reason;
  if (Number.isFinite(status) && status > 0) return `HTTP ${Math.round(status)}`;
  return "";
};

export const resolveAuthFileRestrictionBadges = (
  file: AuthFileItem,
  nowMs = Date.now(),
  weeklyResetAtMs?: number | null,
): AuthFileRestrictionBadge[] => {
  const rawRestrictions = Array.isArray(file.restrictions) ? file.restrictions : [];
  const displayableRawRestrictions = rawRestrictions.filter((r) => {
    if (normalizeTagValue(r.scope) === "model") return false;
    const status = Number(r.http_status);
    if (status >= 500) return false;
    return !(isAntigravityFile(file) && status === 429 && file.unavailable !== true);
  });
  const restrictions =
    rawRestrictions.length > 0
      ? displayableRawRestrictions
      : isLegacyAuthRestrictionActive(file)
        ? [
            {
              scope: "auth",
              status: file.status,
              status_message: file.status_message,
              unavailable: file.unavailable,
              next_retry_after: file.next_retry_after,
            },
          ]
        : [];

  return restrictions
    .map((restriction): AuthFileRestrictionBadge | null => {
      const recoverAtMs = resolveRestrictionRecoverAtMs(restriction, nowMs, weeklyResetAtMs);
      if (recoverAtMs !== null && recoverAtMs <= nowMs) return null;
      const model = typeof restriction.model === "string" ? restriction.model.trim() : "";
      const reason = resolveRestrictionReason(restriction);
      const restrictionDateKey =
        typeof restriction.next_retry_after === "string" ||
        typeof restriction.next_retry_after === "number"
          ? String(restriction.next_retry_after)
          : typeof restriction.next_recover_at === "string" ||
              typeof restriction.next_recover_at === "number"
            ? String(restriction.next_recover_at)
            : "";
      // Prefer raw restriction timestamps for key stability; weekly_limit only fills gaps.
      const dateKey =
        restrictionDateKey || (recoverAtMs !== null ? String(recoverAtMs) : "");
      const status = Number(restriction.http_status);
      const statusKey = Number.isFinite(status) && status > 0 ? String(Math.round(status)) : "";
      const quotaWindow = normalizeRestrictionQuotaWindow(restriction);
      const quotaWindowMinutes = Number(restriction.quota_window_minutes);
      const quotaLimited = isQuotaRestriction(restriction);
      const cooldownReason = normalizeCooldownReason(restriction.cooldown_reason);
      const key = [
        restriction.scope || "auth",
        model,
        statusKey || restriction.reason || restriction.status || "restricted",
        dateKey,
      ].join(":");
      return {
        key,
        label: resolveRestrictionLabel(restriction),
        ...(model ? { model } : {}),
        ...(reason ? { reason } : {}),
        ...(quotaWindow ? { quotaWindow } : {}),
        ...(Number.isFinite(quotaWindowMinutes) && quotaWindowMinutes > 0
          ? { quotaWindowMinutes }
          : {}),
        ...(quotaLimited ? { quotaLimited: true } : {}),
        ...(cooldownReason ? { cooldownReason } : {}),
        ...(recoverAtMs !== null
          ? {
              recoverAtMs,
              remainingText: formatAuthFileRestrictionRemaining(recoverAtMs, nowMs),
            }
          : {}),
        tone: resolveCooldownReasonTone(cooldownReason) ?? resolveRestrictionTone(restriction),
      };
    })
    .filter((badge): badge is AuthFileRestrictionBadge => Boolean(badge));
};
