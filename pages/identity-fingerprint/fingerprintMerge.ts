import { parse as parseYaml } from "yaml";
import type {
  AntigravityIdentityFingerprint,
  ClaudeIdentityFingerprint,
  CodexIdentityFingerprint,
  GeminiIdentityFingerprint,
  IdentityFingerprintEffectiveRecord,
  IdentityFingerprintLearnedRecord,
  IdentityFingerprintProvider,
  IdentityFingerprintProviderStatus,
  KimiIdentityFingerprint,
  XAIIdentityFingerprint,
} from "@code-proxy/api-client/endpoints/identity-fingerprint";

export type ProviderTab = "codex" | "claude" | "gemini" | "xai" | "kimi" | "antigravity";
export type RuntimeProvider = IdentityFingerprintProvider;

export type ProviderRuntimeMap<T> = Record<RuntimeProvider, T[]>;
export type ProviderStatusMap = Record<RuntimeProvider, IdentityFingerprintProviderStatus>;

export const PROVIDERS: Array<{ id: ProviderTab; label: string }> = [
  { id: "codex", label: "Codex" },
  { id: "claude", label: "Claude" },
  { id: "gemini", label: "Gemini" },
  { id: "xai", label: "xAI" },
  { id: "kimi", label: "Kimi" },
  { id: "antigravity", label: "Antigravity" },
];

export const EMPTY_RUNTIME_RECORDS: ProviderRuntimeMap<IdentityFingerprintLearnedRecord> = {
  claude: [],
  codex: [],
  gemini: [],
  xai: [],
  kimi: [],
  antigravity: [],
};

export const EMPTY_EFFECTIVE_RECORDS: ProviderRuntimeMap<IdentityFingerprintEffectiveRecord> = {
  claude: [],
  codex: [],
  gemini: [],
  xai: [],
  kimi: [],
  antigravity: [],
};

export const EMPTY_PROVIDER_STATUS: ProviderStatusMap = {
  claude: { enabled: false, learned_count: 0 },
  codex: { enabled: false, learned_count: 0 },
  gemini: { enabled: false, learned_count: 0 },
  xai: { enabled: false, learned_count: 0 },
  kimi: { enabled: false, learned_count: 0 },
  antigravity: { enabled: false, learned_count: 0 },
};

export const SESSION_MODE_OPTIONS = [
  { value: "per-request", labelKey: "identity_fingerprint.session_per_request" },
  { value: "server-stable", labelKey: "identity_fingerprint.session_server_stable" },
  { value: "fixed", labelKey: "identity_fingerprint.session_fixed" },
] as const;

export const EMPTY_CODEX: Required<CodexIdentityFingerprint> = {
  enabled: false,
  "user-agent": "",
  version: "",
  originator: "",
  "websocket-beta": "",
  "x-codex-beta-features": "",
  "session-mode": "per-request",
  "session-id": "",
  "custom-headers": {},
  "tls-fingerprint": { enabled: false, profile: "chrome" },
};

export const EMPTY_CLAUDE: Required<ClaudeIdentityFingerprint> = {
  enabled: false,
  "cli-version": "",
  entrypoint: "",
  "user-agent": "",
  "anthropic-beta": "",
  "stainless-package-version": "",
  "stainless-runtime-version": "",
  "stainless-timeout": "",
  "session-mode": "per-request",
  "session-id": "",
  "device-id": "",
  "custom-headers": {},
};

export const EMPTY_GEMINI: Required<GeminiIdentityFingerprint> = {
  enabled: false,
  "user-agent": "",
  "x-goog-api-client": "",
  "client-metadata": "",
  "custom-headers": {},
};

export const EMPTY_XAI: Required<XAIIdentityFingerprint> = {
  enabled: false,
  "user-agent": "",
  "x-grok-client-identifier": "",
  "x-grok-client-version": "",
  "x-grok-conv-id": "",
  "custom-headers": {},
  "tls-fingerprint": { enabled: true, profile: "rustls" },
};

export const EMPTY_KIMI: Required<KimiIdentityFingerprint> = {
  enabled: false,
  "user-agent": "",
  "x-msh-platform": "",
  "x-msh-version": "",
  "x-msh-device-name": "",
  "x-msh-device-model": "",
  "custom-headers": {},
};

export const EMPTY_ANTIGRAVITY: Required<AntigravityIdentityFingerprint> = {
  enabled: false,
  "user-agent": "",
  version: "",
  "custom-headers": {},
};

// Device name and model intentionally advertise a different placeholder: they have
// no builtin default, so leaving them empty keeps the runtime's host-derived value
// rather than falling back to a shipped one.
export const KIMI_FIELDS: Array<{
  key: "user-agent" | "x-msh-platform" | "x-msh-version" | "x-msh-device-name" | "x-msh-device-model";
  labelKey: string;
  hintKey?: string;
  placeholderKey: string;
}> = [
  {
    key: "user-agent",
    labelKey: "identity_fingerprint.user_agent",
    hintKey: "identity_fingerprint.kimi_user_agent_hint",
    placeholderKey: "identity_fingerprint.auto_learn_placeholder",
  },
  {
    key: "x-msh-platform",
    labelKey: "identity_fingerprint.kimi_platform",
    placeholderKey: "identity_fingerprint.auto_learn_placeholder",
  },
  {
    key: "x-msh-version",
    labelKey: "identity_fingerprint.kimi_version",
    placeholderKey: "identity_fingerprint.auto_learn_placeholder",
  },
  {
    key: "x-msh-device-name",
    labelKey: "identity_fingerprint.kimi_device_name",
    hintKey: "identity_fingerprint.kimi_device_hint",
    placeholderKey: "identity_fingerprint.kimi_device_placeholder",
  },
  {
    key: "x-msh-device-model",
    labelKey: "identity_fingerprint.kimi_device_model",
    placeholderKey: "identity_fingerprint.kimi_device_placeholder",
  },
];

export const PROVIDER_FIELD_ORDER: Record<RuntimeProvider, string[]> = {
  claude: [
    "user-agent",
    "cli-version",
    "entrypoint",
    "anthropic-beta",
    "stainless-package-version",
    "stainless-runtime-version",
    "stainless-timeout",
  ],
  codex: ["user-agent", "version", "originator", "websocket-beta", "x-codex-beta-features"],
  gemini: ["user-agent", "x-goog-api-client", "client-metadata"],
  xai: ["user-agent", "x-grok-client-identifier", "x-grok-client-version"],
  kimi: [
    "user-agent",
    "x-msh-platform",
    "x-msh-version",
    "x-msh-device-name",
    "x-msh-device-model",
    "x-msh-device-id",
  ],
  antigravity: ["user-agent", "version"],
};

export const FIELD_LABEL_KEYS: Record<string, string> = {
  "user-agent": "identity_fingerprint.user_agent",
  version: "identity_fingerprint.version",
  originator: "identity_fingerprint.originator",
  "websocket-beta": "identity_fingerprint.websocket_beta",
  "x-codex-beta-features": "identity_fingerprint.codex_beta_features",
  "cli-version": "identity_fingerprint.claude_cli_version",
  entrypoint: "identity_fingerprint.claude_entrypoint",
  "anthropic-beta": "identity_fingerprint.claude_anthropic_beta",
  "stainless-package-version": "identity_fingerprint.claude_stainless_package_version",
  "stainless-runtime-version": "identity_fingerprint.claude_stainless_runtime_version",
  "stainless-timeout": "identity_fingerprint.claude_stainless_timeout",
  "x-goog-api-client": "identity_fingerprint.gemini_api_client",
  "client-metadata": "identity_fingerprint.gemini_client_metadata",
  "x-grok-client-identifier": "identity_fingerprint.xai_client_identifier",
  "x-grok-client-version": "identity_fingerprint.xai_client_version",
  "x-grok-conv-id": "identity_fingerprint.xai_grok_conversation_id",
  "x-msh-platform": "identity_fingerprint.kimi_platform",
  "x-msh-version": "identity_fingerprint.kimi_version",
  "x-msh-device-name": "identity_fingerprint.kimi_device_name",
  "x-msh-device-model": "identity_fingerprint.kimi_device_model",
  "x-msh-device-id": "identity_fingerprint.kimi_device_id",
};

export const DEFAULT_GEMINI_HEADERS: Record<string, string> = {
  "User-Agent": "google-api-nodejs-client/9.15.1",
  "X-Goog-Api-Client": "gl-node/22.17.0",
};

export function mergeCodex(
  base: CodexIdentityFingerprint | undefined,
): Required<CodexIdentityFingerprint> {
  return {
    ...EMPTY_CODEX,
    ...base,
    "custom-headers": base?.["custom-headers"] ?? {},
    "tls-fingerprint": {
      enabled: Boolean(base?.["tls-fingerprint"]?.enabled),
      profile: base?.["tls-fingerprint"]?.profile?.trim() || "chrome",
    },
  };
}

export function mergeClaude(
  base: ClaudeIdentityFingerprint | undefined,
): Required<ClaudeIdentityFingerprint> {
  return {
    ...EMPTY_CLAUDE,
    ...base,
    "custom-headers": base?.["custom-headers"] ?? {},
  };
}

export function mergeGemini(
  base: GeminiIdentityFingerprint | undefined,
): Required<GeminiIdentityFingerprint> {
  return {
    ...EMPTY_GEMINI,
    ...base,
    "custom-headers": base?.["custom-headers"] ?? {},
  };
}

export function mergeXAI(base: XAIIdentityFingerprint | undefined): Required<XAIIdentityFingerprint> {
  return {
    ...EMPTY_XAI,
    ...base,
    "custom-headers": base?.["custom-headers"] ?? {},
    "tls-fingerprint": {
      enabled: base?.["tls-fingerprint"]?.enabled ?? true,
      profile: base?.["tls-fingerprint"]?.profile?.trim() || "rustls",
    },
  };
}

export function mergeKimi(
  base: KimiIdentityFingerprint | undefined,
): Required<KimiIdentityFingerprint> {
  return {
    ...EMPTY_KIMI,
    ...base,
    "custom-headers": base?.["custom-headers"] ?? {},
  };
}

export function mergeAntigravity(
  base: AntigravityIdentityFingerprint | undefined,
): Required<AntigravityIdentityFingerprint> {
  return {
    ...EMPTY_ANTIGRAVITY,
    ...base,
    "custom-headers": base?.["custom-headers"] ?? {},
  };
}

export function mergeRuntimeRecords<T>(
  input: Partial<Record<RuntimeProvider, T[]>> | undefined,
  empty: ProviderRuntimeMap<T>,
): ProviderRuntimeMap<T> {
  return {
    claude: input?.claude ?? empty.claude,
    codex: input?.codex ?? empty.codex,
    gemini: input?.gemini ?? empty.gemini,
    xai: input?.xai ?? empty.xai,
    kimi: input?.kimi ?? empty.kimi,
    antigravity: input?.antigravity ?? empty.antigravity,
  };
}

export function mergeProviderStatus(
  input: Partial<Record<RuntimeProvider, IdentityFingerprintProviderStatus>> | undefined,
): ProviderStatusMap {
  return {
    claude: input?.claude ?? EMPTY_PROVIDER_STATUS.claude,
    codex: input?.codex ?? EMPTY_PROVIDER_STATUS.codex,
    gemini: input?.gemini ?? EMPTY_PROVIDER_STATUS.gemini,
    xai: input?.xai ?? EMPTY_PROVIDER_STATUS.xai,
    kimi: input?.kimi ?? EMPTY_PROVIDER_STATUS.kimi,
    antigravity: input?.antigravity ?? EMPTY_PROVIDER_STATUS.antigravity,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function toHeaderMap(raw: unknown): Record<string, string> {
  const record = asRecord(raw);
  if (!record) return {};
  return Object.fromEntries(
    Object.entries(record)
      .map(([key, value]) => [key.trim(), String(value ?? "").trim()])
      .filter(([key, value]) => key !== "" && value !== ""),
  );
}

export function parseCustomHeaders(raw: string): Record<string, string> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const parsed = JSON.parse(trimmed) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("custom headers must be a JSON object");
  }
  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>).map(([key, value]) => [key, String(value)]),
  );
}

export function parseHeadersJson(raw: string): Record<string, string> {
  return parseCustomHeaders(raw);
}

export function parseConfigYaml(raw: string): Record<string, unknown> {
  const parsed = parseYaml(raw) as unknown;
  return asRecord(parsed) ?? {};
}

export function firstGeminiHeaders(raw: unknown): {
  headers: Record<string, string>;
  count: number;
} {
  const entries = Array.isArray(raw) ? raw : [];
  for (const entry of entries) {
    const record = asRecord(entry);
    const headers = toHeaderMap(record?.headers);
    if (Object.keys(headers).length > 0) {
      return { headers, count: entries.length };
    }
  }
  return { headers: DEFAULT_GEMINI_HEADERS, count: entries.length };
}

function setHeadersObject(obj: Record<string, unknown>, value: Record<string, string>): void {
  const next = Object.fromEntries(
    Object.entries(value)
      .map(([key, val]) => [key.trim(), String(val ?? "").trim()])
      .filter(([key, val]) => key !== "" && val !== ""),
  );
  if (Object.keys(next).length > 0) {
    obj.headers = next;
    return;
  }
  if (hasOwn(obj, "headers")) delete obj.headers;
}

export function upsertGeminiHeaders(
  root: Record<string, unknown>,
  headers: Record<string, string>,
): { root: Record<string, unknown>; count: number } {
  const rawEntries = Array.isArray(root["gemini-api-key"]) ? root["gemini-api-key"] : [];
  if (rawEntries.length === 0) {
    throw new Error("No Gemini API key entries found in config.yaml");
  }

  root["gemini-api-key"] = rawEntries.map((entry) => {
    const record = asRecord(entry);
    const next = record ? { ...record } : { "api-key": String(entry ?? "") };
    setHeadersObject(next, headers);
    return next;
  });

  return { root, count: rawEntries.length };
}

export function orderedFieldEntries(
  provider: RuntimeProvider,
  fields: Record<string, { value: string; source: string }>,
) {
  const seen = new Set<string>();
  const ordered: Array<[string, { value: string; source: string }]> = [];
  for (const key of PROVIDER_FIELD_ORDER[provider]) {
    const value = fields[key];
    if (value) {
      ordered.push([key, value]);
      seen.add(key);
    }
  }
  for (const entry of Object.entries(fields).sort(([a], [b]) => a.localeCompare(b))) {
    if (!seen.has(entry[0])) ordered.push(entry);
  }
  return ordered;
}

export function orderedStringEntries(provider: RuntimeProvider, fields: Record<string, string>) {
  const seen = new Set<string>();
  const ordered: Array<[string, string]> = [];
  for (const key of PROVIDER_FIELD_ORDER[provider]) {
    const value = fields[key];
    if (value) {
      ordered.push([key, value]);
      seen.add(key);
    }
  }
  for (const entry of Object.entries(fields).sort(([a], [b]) => a.localeCompare(b))) {
    if (!seen.has(entry[0]) && entry[1]) ordered.push(entry);
  }
  return ordered;
}

export function providerLabel(provider: RuntimeProvider) {
  switch (provider) {
    case "claude":
      return "Claude";
    case "codex":
      return "Codex";
    case "gemini":
      return "Gemini";
    case "xai":
      return "xAI";
    case "kimi":
      return "Kimi";
  }
}

export function formatTimestamp(value: string | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}
