import { formatPercent, type AuthFileModelItem } from "@code-proxy/domain";

/** 去掉大小写、连字符、下划线与空白，用于判断两个名称是否只是格式差异、没有额外信息。 */
export function normalizeComparableToken(value: string): string {
  return value.trim().toLowerCase().replace(/[\s\-_]+/g, "");
}

/**
 * 仅当 displayName 相对 model.id 提供了额外语义信息时才显示副行，
 * 避免 `gpt-6.2-sol` / `GPT-6.2-Sol` 或 `gpt-6.1-terra` / `GPT-6.1 Terra` 这类大小写/空格重复。
 */
export function shouldShowModelDisplayName(id: string, displayName?: string | null): boolean {
  const trimmedName = displayName?.trim() ?? "";
  if (!trimmedName) return false;
  const trimmedId = id.trim();
  if (!trimmedId) return true;
  return normalizeComparableToken(trimmedName) !== normalizeComparableToken(trimmedId);
}

export interface ModelProviderGroup {
  provider: string;
  models: AuthFileModelItem[];
}

/** 按 owned_by 将模型分组，保持原始首次出现顺序；无归属字段的模型归入兜底组。 */
export function groupModelsByProvider(
  models: readonly AuthFileModelItem[],
  fallbackProviderLabel: string,
): ModelProviderGroup[] {
  const map = new Map<string, AuthFileModelItem[]>();
  for (const model of models) {
    const rawProvider = model.owned_by?.trim() || fallbackProviderLabel;
    const list = map.get(rawProvider);
    if (list) {
      list.push(model);
    } else {
      map.set(rawProvider, [model]);
    }
  }
  return Array.from(map.entries()).map(([provider, groupModels]) => ({
    provider,
    models: groupModels,
  }));
}

/**
 * 格式化身份档案主副行：
 * - 当 client_product 与 client_variant 相同（如 `codex-tui` 与 `codex-tui`）时不拼重复斜杠；
 * - 当 profileKey 与主行等价（如 `codex_vscode` vs `codex_vscode`）时不渲染重复副行。
 */
export function formatIdentityProfileDisplay(
  clientProduct?: string | null,
  clientVariant?: string | null,
  profileKey?: string | null,
): { primary: string; secondary: string | null } {
  const product = clientProduct?.trim() ?? "";
  const variant = clientVariant?.trim() ?? "";
  const key = profileKey?.trim() ?? "";

  let primary = "";
  if (product && variant) {
    primary =
      normalizeComparableToken(product) === normalizeComparableToken(variant)
        ? product
        : `${product} / ${variant}`;
  } else {
    primary = product || variant || key;
  }

  const showSecondary =
    Boolean(key) &&
    Boolean(primary) &&
    normalizeComparableToken(key) !== normalizeComparableToken(primary);

  return {
    primary,
    secondary: showSecondary ? key : null,
  };
}

/** 将可选元数据转为干净展示字符串，空值返回 null（严禁输出 `--` / `—` 占位符）。 */
export function formatOptionalValue(
  value: unknown,
  yesLabel: string,
  noLabel: string,
): string | null {
  if (typeof value === "boolean") return value ? yesLabel : noLabel;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

/** 将时间戳或日期字符串转为本地可读时间，空值返回 null。 */
export function formatOptionalDateText(value: unknown): string | null {
  const raw = typeof value === "number" ? value : typeof value === "string" ? value.trim() : "";
  if (!raw) return null;
  const numberValue = Number(raw);
  const date =
    Number.isFinite(numberValue) && numberValue > 0
      ? new Date(numberValue < 1e12 ? numberValue * 1000 : numberValue)
      : new Date(String(raw));
  return Number.isNaN(date.getTime()) ? String(raw) : date.toLocaleString();
}

/** 将 0..1 浮点利用率转为百分比字符串，无效值返回 null。 */
export function formatOptionalPercent(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return formatPercent(value, { ratio: true, digits: 0 });
}
