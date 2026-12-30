import { normalizeModelName, normalizeModelPattern } from "./modelMatch";

/**
 * 倍率可以写一整类模型：series:claude 是一家的全部，tag:image 是有这种能力的。和后端
 * internal/quota/model_groups.go 是同一张表；能力由后端按模型库登记的输入输出认，这里不预览命中几个。
 */
export const MODEL_SERIES: readonly {
  key: string;
  name: string;
  prefixes?: readonly string[];
  contains?: readonly string[];
}[] = [
  { key: "claude", name: "Claude", prefixes: ["claude", "anthropic"] },
  { key: "gpt", name: "GPT", prefixes: ["gpt", "chatgpt", "o1", "o3", "o4", "o5", "codex", "openai"] },
  { key: "deepseek", name: "DeepSeek", contains: ["deepseek"] },
  { key: "gemini", name: "Gemini", prefixes: ["gemini", "google"] },
  { key: "qwen", name: "Qwen", prefixes: ["qwen"], contains: ["/qwen"] },
  { key: "kimi", name: "Kimi", prefixes: ["kimi", "moonshot"], contains: ["/kimi"] },
  { key: "llama", name: "Llama", prefixes: ["llama", "meta"], contains: ["/llama"] },
  { key: "mistral", name: "Mistral", prefixes: ["mistral", "mixtral"] },
  { key: "glm", name: "GLM", prefixes: ["glm", "zhipu"] },
  { key: "minimax", name: "MiniMax", prefixes: ["minimax"] },
  { key: "grok", name: "Grok", prefixes: ["grok", "xai"] },
  { key: "hunyuan", name: "Hunyuan", prefixes: ["hunyuan", "hy3", "tencent-hunyuan"], contains: ["/hunyuan", "/hy3"] },
  { key: "mimo", name: "MiMo", prefixes: ["mimo"] },
];

export const MODEL_TAGS = ["vision", "image", "video", "audio"] as const;
export type ModelTag = (typeof MODEL_TAGS)[number];

export type ModelGroup = { kind: "series"; key: string; name: string } | { kind: "tag"; key: ModelTag };

/** 这一项写的是哪一类模型；写的是模型名（或认不得的类）就是 null。 */
export const modelGroupOf = (pattern: string): ModelGroup | null => {
  const text = normalizeModelPattern(pattern);
  const series = text.startsWith("series:") ? MODEL_SERIES.find(({ key }) => key === text.slice(7)) : undefined;
  if (series) return { kind: "series", key: series.key, name: series.name };
  const tag = text.startsWith("tag:") ? MODEL_TAGS.find((key) => key === text.slice(4)) : undefined;
  return tag ? { kind: "tag", key: tag } : null;
};

export const isModelGroup = (pattern: string): boolean => /^(series|tag):/.test(normalizeModelPattern(pattern));

/** 模型是哪一家的；套了通道前缀的（ollama/qwen3）按里面的认。 */
export const seriesOf = (model: string): string | null => {
  const full = normalizeModelName(model);
  const bare = full.slice(full.indexOf("/") + 1) || full;
  for (const name of [full, bare]) {
    const found = MODEL_SERIES.find(
      ({ prefixes, contains }) =>
        prefixes?.some((prefix) => name.startsWith(prefix)) || contains?.some((part) => name.includes(part)),
    );
    if (found) return found.key;
  }
  return null;
};
