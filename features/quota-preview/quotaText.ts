import {
  parseAdditionalQuotaWindowLabel,
  translateParameterizedQuotaLabel,
  translateXaiQuotaLabel,
} from "@code-proxy/domain";

const KNOWN_QUOTA_TEXT_KEYS = new Set([
  "missing_auth_index",
  "no_model_quota",
  "request_failed",
  "missing_account_id",
  "parse_codex_failed",
  "parse_xai_failed",
  "empty_data",
  "missing_project_id",
  "parse_kiro_failed",
]);

type Translate = (key: string, params?: Record<string, unknown>) => string;

/**
 * 后端给的额度名称和提示有三种：文案键（可带 `::名称` 参数）、`模型名: weekly` 这种带窗口的上游
 * 原名、以及直接能显示的上游原名。AI 账号页和额度用量页都从这里取，两处叫法一致。
 */
export function translateQuotaText(t: Translate, text: string): string {
  if (!text) return text;
  if (text.startsWith("xai_quota.")) return translateXaiQuotaLabel(t, text);
  if (text.startsWith("claude_quota.")) return translateParameterizedQuotaLabel(t, text);
  if (/^(m_quota|auth_files|common|antigravity_quota)\./.test(text)) return t(text);
  if (KNOWN_QUOTA_TEXT_KEYS.has(text)) return t(`m_quota.${text}`);
  const additional = parseAdditionalQuotaWindowLabel(text);
  return additional
    ? t(`m_quota.additional_${additional.window}`, { name: additional.name })
    : text;
}
