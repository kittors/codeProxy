import { authFilesApi } from "@code-proxy/api-client";
import { dateTimeLocalInputToIso, type PrefixProxyEditorState } from "@code-proxy/domain";
import { coolingOverrideFromMode, writeCoolingModeToAuthJson } from "@features/channel-cooling";
import { parsePrefixProxyEditorText } from "./prefixProxyParser";

type AuthFileSettingsPatch = Omit<Parameters<typeof authFilesApi.patchFields>[0], "name">;

const CONVERGENCE_MODES = ["off", "device", "session", "full"];
const SERVICE_TIERS = ["pass", "priority", "ultrafast", "flex", "drop"];

const SUBSCRIPTION_KEYS = [
  "subscription_started_at",
  "subscriptionStartedAt",
  "subscription_start_at",
  "subscriptionStartAt",
  "subscription_started_at_ms",
  "subscriptionStartedAtMs",
  "subscription_period",
  "subscriptionPeriod",
  "subscription_expires_at",
  "subscriptionExpiresAt",
  "subscription_expires_at_ms",
  "subscriptionExpiresAtMs",
  "subscription_remaining_minutes",
  "subscriptionRemainingMinutes",
  "subscription_expired",
  "subscriptionExpired",
];

const allowedOr = (value: string, allowed: string[]): string => {
  const normalized = value.trim().toLowerCase();
  return allowed.includes(normalized) ? normalized : "";
};

const positiveIntegerOr0 = (value: string): number => {
  const parsed = parseInt(value.trim(), 10);
  return Number.isNaN(parsed) || parsed <= 0 ? 0 : parsed;
};

/**
 * 「字段」页签和读到的内容相比改了哪些，写成 PATCH /auth-files/fields 的字段；空对象就是没有改动。
 * 空字符串、0、null 是后端约定的「清掉这个设置」。
 */
export function authFileSettingsChanges(editor: PrefixProxyEditorState): AuthFileSettingsPatch {
  if (!editor.json) return {};
  const parsed = parsePrefixProxyEditorText(JSON.stringify(editor.json));
  if (!parsed.ok) return {};
  const saved = parsed.fields;
  const changes: AuthFileSettingsPatch = {};
  if (saved.prefix !== editor.prefix) changes.prefix = editor.prefix.trim();
  if (saved.proxyUrl !== editor.proxyUrl) changes.proxy_url = editor.proxyUrl.trim();
  if (saved.proxyId !== editor.proxyId) changes.proxy_id = editor.proxyId.trim();
  if (saved.concurrencyLimit !== editor.concurrencyLimit.trim()) {
    changes.concurrency_limit = positiveIntegerOr0(editor.concurrencyLimit);
  }
  if (saved.codexConvergenceMode !== editor.codexConvergenceMode.trim().toLowerCase()) {
    changes.codex_convergence_mode = allowedOr(editor.codexConvergenceMode, CONVERGENCE_MODES);
  }
  if (saved.codexServiceTier !== editor.codexServiceTier.trim().toLowerCase()) {
    changes.codex_service_tier = allowedOr(editor.codexServiceTier, SERVICE_TIERS);
  }
  if (saved.disableCooling !== editor.disableCooling) {
    changes.disable_cooling = coolingOverrideFromMode(editor.disableCooling) ?? null;
  }
  if (
    saved.subscriptionStartedAt !== editor.subscriptionStartedAt ||
    saved.subscriptionPeriod !== editor.subscriptionPeriod
  ) {
    const startedAt = dateTimeLocalInputToIso(editor.subscriptionStartedAt) ?? "";
    changes.subscription_started_at = startedAt;
    changes.subscription_period = startedAt ? editor.subscriptionPeriod : "";
  }
  return changes;
}

/** 把编辑器里的值写回读到的 JSON。同一个设置的旧写法一并删掉，否则清空以后旧键还会生效。 */
export function applyAuthFileSettings(editor: PrefixProxyEditorState): string {
  if (!editor.json) return "";
  const next = { ...editor.json };
  const set = (key: string, value: string | number, legacyKeys: string[] = []) => {
    legacyKeys.forEach((legacyKey) => delete next[legacyKey]);
    if (value) next[key] = value;
    else delete next[key];
  };
  set("prefix", editor.prefix.trim());
  set("proxy_url", editor.proxyUrl.trim());
  set("proxy_id", editor.proxyId.trim());
  set("concurrency_limit", positiveIntegerOr0(editor.concurrencyLimit), [
    "concurrency",
    "concurrency-limit",
  ]);
  set("codex_convergence_mode", allowedOr(editor.codexConvergenceMode, CONVERGENCE_MODES), [
    "convergence_mode",
    "codex-convergence-mode",
  ]);
  set("codex_service_tier", allowedOr(editor.codexServiceTier, SERVICE_TIERS), [
    "service_tier",
    "codex-service-tier",
  ]);
  writeCoolingModeToAuthJson(next, editor.disableCooling);
  const startedAt = dateTimeLocalInputToIso(editor.subscriptionStartedAt);
  set("subscription_started_at", startedAt ?? "", SUBSCRIPTION_KEYS);
  if (startedAt) next.subscription_period = editor.subscriptionPeriod;
  return JSON.stringify(next, null, 2);
}

/**
 * 读「字段」页签要用的内容。新后端只给设置、不带凭据，看账号详情不再要求导出权限；
 * 旧后端没有这个接口，只能照旧下载整份文件。
 */
export async function readAuthFileSettingsText(name: string, split: boolean): Promise<string> {
  if (!split) return authFilesApi.downloadText(name);
  const { settings } = await authFilesApi.getSettings(name);
  return JSON.stringify(settings ?? {});
}

/** 新后端只提交改过的字段；旧后端照旧把整份文件传回去（它读到的本来就是整份）。 */
export async function saveAuthFileSettings(
  editor: PrefixProxyEditorState,
  updatedText: string,
  split: boolean,
): Promise<void> {
  if (split) {
    await authFilesApi.patchFields({ name: editor.fileName, ...authFileSettingsChanges(editor) });
    return;
  }
  const file = new File([updatedText], editor.fileName, { type: "application/json" });
  await authFilesApi.upload(file);
}
