import { isApiClientError } from "@code-proxy/api-client";

const extractServerErrorMessage = (raw: unknown): string => {
  if (isApiClientError(raw)) {
    const data = raw.data;
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const record = data as Record<string, unknown>;
      const value = typeof record.error === "string" ? record.error : typeof record.message === "string" ? record.message : "";
      if (value.trim()) return value.trim();
    }
    return raw.message;
  }
  if (raw instanceof Error) return extractServerErrorMessage(raw.message);
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text.startsWith("{")) return text;
  // 有的请求路径把整个响应体当成错误文字抛出来。
  try {
    const record = JSON.parse(text) as Record<string, unknown>;
    const value = typeof record.error === "string" ? record.error : typeof record.message === "string" ? record.message : "";
    return value.trim() || text;
  } catch {
    return text;
  }
};

/** 查询失败的原因，换成用户看得懂的话；后端给的其他说明原样显示。 */
export function localizeLookupError(
  t: (key: string, options?: Record<string, unknown>) => string,
  raw: unknown,
  fallbackKey: string,
): string {
  const message = extractServerErrorMessage(raw);
  const normalized = message.toLowerCase();
  if (!message) return t(fallbackKey);
  if (["invalid api key", "invalid apikey", "invalid token", "unauthorized"].some((text) => normalized.includes(text))) {
    return t("apikey_lookup.error_invalid_api_key");
  }
  if (normalized.includes("missing management key")) return t("apikey_lookup.error_missing_management_key");
  return message;
}
