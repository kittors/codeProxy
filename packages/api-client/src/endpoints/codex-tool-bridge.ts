/**
 * Codex 工具桥开关（后端字段 `codex-tool-bridge`）。
 *
 * 仅适用于 `openai-compatibility` 与 `opencode-go-api-key` 两个渠道，默认关闭。
 * 后端可能从较旧版本升级而来，按渠道独立记录 `capabilities["codex-tool-bridge"] === true`，
 * 避免其他渠道列表响应覆盖掉这里的支持状态。
 */

export type CodexToolBridgeProvider = "openai-compatibility" | "opencode-go-api-key";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** 从后端条目里读出 `codex-tool-bridge`；未设置时返回空对象，方便展开进归一化结果。 */
export const readCodexToolBridge = (
  item: Record<string, unknown>,
): { codexToolBridge?: boolean } => {
  const value = item["codex-tool-bridge"];
  return typeof value === "boolean" ? { codexToolBridge: value } : {};
};

/** 整表保存（PUT）用：后端结构体带 omitempty，默认关闭，仅开启时写出 true。 */
export const writeCodexToolBridge = (
  payload: Record<string, unknown>,
  value: boolean | undefined,
): void => {
  if (value === true) payload["codex-tool-bridge"] = true;
};

/** 单条修改（PATCH）用：只有调用方明确指定 boolean 时才写入，避免给旧后端或停用请求误带该字段。 */
export const withCodexToolBridgePatch = (
  payload: Record<string, unknown>,
  value: boolean | undefined,
): Record<string, unknown> =>
  typeof value === "boolean" ? { ...payload, "codex-tool-bridge": value } : payload;

const supportedByProvider: Record<CodexToolBridgeProvider, boolean> = {
  "openai-compatibility": false,
  "opencode-go-api-key": false,
};

const listeners = new Set<() => void>();

export const readCodexToolBridgeSupport = (payload: unknown): boolean =>
  isRecord(payload) &&
  isRecord(payload.capabilities) &&
  payload.capabilities["codex-tool-bridge"] === true;

export const rememberCodexToolBridgeSupport = (
  provider: CodexToolBridgeProvider,
  payload: unknown,
): void => {
  const next = readCodexToolBridgeSupport(payload);
  if (next === supportedByProvider[provider]) return;
  supportedByProvider[provider] = next;
  listeners.forEach((listener) => listener());
};

export const isCodexToolBridgeSupported = (provider: CodexToolBridgeProvider): boolean =>
  supportedByProvider[provider];

export const subscribeCodexToolBridgeSupport = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** 仅供测试隔离状态使用。 */
export const resetCodexToolBridgeSupport = (): void => {
  supportedByProvider["openai-compatibility"] = false;
  supportedByProvider["opencode-go-api-key"] = false;
  listeners.forEach((listener) => listener());
};
