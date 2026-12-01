import {
  dateLikeToDateTimeLocalInput,
  normalizeAuthFileSubscriptionPeriod,
  type PrefixProxyEditorState,
} from "@code-proxy/domain";
import { coolingModeFromAuthJson } from "@features/channel-cooling";

export const readSubscriptionStartValue = (json: Record<string, unknown>): unknown =>
  json.subscription_started_at ??
  json.subscriptionStartedAt ??
  json.subscription_start_at ??
  json.subscriptionStartAt;

export type ParsedPrefixProxyPayload =
  | {
      ok: true;
      fields: Pick<
        PrefixProxyEditorState,
        | "json"
        | "prefix"
        | "proxyUrl"
        | "proxyId"
        | "subscriptionStartedAt"
        | "subscriptionPeriod"
        | "concurrencyLimit"
        | "codexConvergenceMode"
        | "codexServiceTier"
        | "disableCooling"
      >;
    }
  | { ok: false; errorKey: "auth_files.not_valid_json" | "auth_files.not_json_object" };

/**
 * 将凭据 JSON 原文解析为「字段」Tab 编辑器状态。
 * 既用于直接复用弹窗打开时已拉取的 detailText（零等待秒开），也用于按需下载后的异步回填。
 */
export function parsePrefixProxyEditorText(rawText: string): ParsedPrefixProxyPayload {
  const trimmed = rawText.trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed) as unknown;
  } catch {
    return { ok: false, errorKey: "auth_files.not_valid_json" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, errorKey: "auth_files.not_json_object" };
  }

  const json = parsed as Record<string, unknown>;
  const prefix = typeof json.prefix === "string" ? json.prefix : "";
  const proxyUrl = typeof json.proxy_url === "string" ? json.proxy_url : "";
  const proxyId = typeof json.proxy_id === "string" ? json.proxy_id : "";
  const subscriptionStartedAt = dateLikeToDateTimeLocalInput(readSubscriptionStartValue(json));
  const subscriptionPeriod = normalizeAuthFileSubscriptionPeriod(
    json.subscription_period ?? json.subscriptionPeriod,
  );
  const rawConcurrency = json.concurrency_limit ?? json.concurrency ?? json["concurrency-limit"];
  const concurrencyLimit =
    rawConcurrency !== undefined && rawConcurrency !== null && rawConcurrency !== ""
      ? String(rawConcurrency).trim()
      : "";
  const rawConvergenceMode =
    json.codex_convergence_mode ?? json.convergence_mode ?? json["codex-convergence-mode"];
  const codexConvergenceMode =
    rawConvergenceMode !== undefined && rawConvergenceMode !== null
      ? String(rawConvergenceMode).trim().toLowerCase()
      : "";
  const rawServiceTier =
    json.codex_service_tier ?? json.service_tier ?? json["codex-service-tier"];
  const codexServiceTier =
    rawServiceTier !== undefined && rawServiceTier !== null
      ? String(rawServiceTier).trim().toLowerCase()
      : "";

  return {
    ok: true,
    fields: {
      json,
      prefix,
      proxyUrl,
      proxyId,
      subscriptionStartedAt,
      subscriptionPeriod,
      concurrencyLimit,
      codexConvergenceMode,
      codexServiceTier,
      disableCooling: coolingModeFromAuthJson(json),
    },
  };
}
