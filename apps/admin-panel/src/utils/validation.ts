import { diagnoseUrl } from "@code-proxy/domain";

/**
 * 验证工具函数
 */

export { diagnoseUrl };

/**
 * 验证 URL 格式
 */
export function isValidUrl(url: string, protocols: readonly string[] = ["http", "https"]): boolean {
  return diagnoseUrl(url, { protocols, allowEmpty: false }) === null;
}

/**
 * 验证 API Base URL
 */
export function isValidApiBase(apiBase: string): boolean {
  return diagnoseUrl(apiBase, { protocols: ["http", "https"], allowEmpty: false }) === null;
}

/**
 * 验证 API Key 格式
 */
export function isValidApiKey(key: string): boolean {
  if (!key || key.length < 8) return false;

  // 基础验证：不包含空格
  return !/\s/.test(key);
}

/**
 * 验证 API Key 字符集（仅允许 ASCII 可见字符）
 */
export function isValidApiKeyCharset(key: string): boolean {
  if (!key) return false;
  return /^[\x21-\x7E]+$/.test(key);
}

/**
 * 验证 JSON 格式
 */
export function isValidJson(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}

/**
 * 验证 Email 格式
 */
export function isValidEmail(email: string): boolean {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(email);
}
