import {
  carryRawRecord,
  providersApi,
  type BedrockProviderConfig,
  type OpenAIProvider,
  type ProviderSimpleConfig,
} from "@code-proxy/api-client";
import {
  hasDisableAllModelsRule,
  withDisableAllModelsRule,
  withoutDisableAllModelsRule,
} from "./providers-helpers";
import type { ProviderImportKind } from "./provider-import-export";
import { hasProviderUsageQuery, isModelAccessProvider } from "./provider-usage-config";

/**
 * 供应商页批量操作的规则部分：哪类供应商能做什么、一条配置算不算启用、批量改写怎么落到最新的列表上。
 * 只有纯函数和接口表，界面在 ProvidersBatchBar，执行流程在 useProviderBatchActions。
 */

export type ProviderListItem = ProviderSimpleConfig | BedrockProviderConfig | OpenAIProvider;

export type ProviderBatchAction =
  | "refreshUsage"
  | "testLatency"
  | "enable"
  | "disable"
  | "export"
  | "delete";

/**
 * 每类供应商真正支持的批量操作，和卡片上的单条操作一一对应：
 * - 只有报告套餐用量的四家能刷新用量；它们的卡片不测延迟。
 * - Vertex 在后端既没有 disabled 字段也没有排除规则，停用不了。
 * - OpenAI 兼容一条配置下可以有多把 Key，没有用量也不测延迟。
 */
export const PROVIDER_BATCH_ACTIONS: Record<ProviderImportKind, readonly ProviderBatchAction[]> = {
  gemini: ["testLatency", "enable", "disable", "export", "delete"],
  claude: ["testLatency", "enable", "disable", "export", "delete"],
  codex: ["testLatency", "enable", "disable", "export", "delete"],
  "opencode-go": ["refreshUsage", "enable", "disable", "export", "delete"],
  cline: ["refreshUsage", "enable", "disable", "export", "delete"],
  "ollama-cloud": ["refreshUsage", "enable", "disable", "export", "delete"],
  commandcode: ["refreshUsage", "enable", "disable", "export", "delete"],
  vertex: ["testLatency", "export", "delete"],
  bedrock: ["testLatency", "enable", "disable", "export", "delete"],
  openai: ["enable", "disable", "export", "delete"],
};

/** 选中的一条：配置本身，加上它在当前列表里的位置（用量缓存和接口参数都按位置认）。 */
export interface SelectedProvider {
  item: ProviderListItem;
  index: number;
}

/**
 * 卡片选择框用的键。带上位置是因为同一把密钥可以配成两条；ProviderKeyListCard 和 OpenAIProvidersTab
 * 用同样的写法拼键，三处要一起改。
 */
export const providerSelectionKey = (
  kind: ProviderImportKind,
  item: ProviderListItem,
  index: number,
): string => {
  const text = kind === "openai" ? (item as OpenAIProvider).name : (item as ProviderSimpleConfig).apiKey;
  return `${String(text ?? "").trim().toLowerCase()}:${index}`;
};

/** 用 disabled 字段停用的供应商；其余几家靠「排除全部模型」规则停用。 */
const usesDisabledField = (kind: ProviderImportKind): boolean =>
  kind === "openai" || isModelAccessProvider(kind);

export const isProviderItemEnabled = (kind: ProviderImportKind, item: ProviderListItem): boolean =>
  usesDisabledField(kind)
    ? (item as OpenAIProvider | ProviderSimpleConfig).disabled !== true
    : !hasDisableAllModelsRule((item as ProviderSimpleConfig).excludedModels);

export const setProviderItemEnabled = <T extends ProviderListItem>(
  kind: ProviderImportKind,
  item: T,
  enabled: boolean,
): T => {
  if (usesDisabledField(kind)) return carryRawRecord({ ...item, disabled: !enabled }, item);
  const { excludedModels } = item as ProviderSimpleConfig;
  return carryRawRecord(
    {
      ...item,
      excludedModels: enabled
        ? withoutDisableAllModelsRule(excludedModels)
        : withDisableAllModelsRule(excludedModels),
    },
    item,
  );
};

/** 选中的里面真正轮得到这个操作的那些：已经是目标状态、或缺少必要信息的不算。 */
export const eligibleForBatchAction = (
  kind: ProviderImportKind,
  action: ProviderBatchAction,
  selected: readonly SelectedProvider[],
): SelectedProvider[] => {
  switch (action) {
    case "enable":
      return selected.filter(({ item }) => !isProviderItemEnabled(kind, item));
    case "disable":
      return selected.filter(({ item }) => isProviderItemEnabled(kind, item));
    case "refreshUsage":
      return isModelAccessProvider(kind)
        ? selected.filter(({ item }) => hasProviderUsageQuery(kind, item as ProviderSimpleConfig))
        : [];
    case "testLatency":
      return selected.filter(({ item }) => Boolean(item.baseUrl?.trim()));
    default:
      return [...selected];
  }
};

/**
 * 同一类供应商上正在跑的操作会不会挡住这个操作。
 *
 * 删除会让后面的条目位置前移，而查用量是按位置发请求的，所以删除和任何操作都互斥；
 * 启用和停用都写整张表，彼此互斥；查用量、测延迟只读，不挡启停。
 */
export const isBatchActionBlocked = (
  action: ProviderBatchAction,
  running: ReadonlySet<ProviderBatchAction>,
): boolean => {
  if (running.size === 0 || action === "export") return false;
  if (running.has(action) || action === "delete" || running.has("delete")) return true;
  const isWrite = action === "enable" || action === "disable";
  return isWrite && (running.has("enable") || running.has("disable"));
};

const itemIdentity = (kind: ProviderImportKind, item: ProviderListItem): string => {
  if (kind === "openai") return (item as OpenAIProvider).name.trim().toLowerCase();
  const { apiKey, baseUrl } = item as ProviderSimpleConfig;
  // Bedrock 用 Access Key 登录时没有 apiKey，只能靠 Access Key 和区域区分。
  const { accessKeyId, region } = item as BedrockProviderConfig;
  return [apiKey, baseUrl, accessKeyId, region].map((part) => (part ?? "").trim()).join("\u0000");
};

const isSameItem = (kind: ProviderImportKind, a: ProviderListItem, b: ProviderListItem): boolean =>
  a.id && b.id ? a.id === b.id : itemIdentity(kind, a) === itemIdentity(kind, b);

/**
 * 在刚取回的列表里找到选中的那些条目，返回它们的位置。
 *
 * 保存是整表覆盖，所以批量改写先取最新列表再改，别人在此期间加的配置不会被旧页面冲掉；
 * 代价是位置可能变了，要按稳定 ID（旧后端没有就按密钥 + 地址）重新对上。已被别人删掉的条目对不上，
 * 调用方据此告诉用户跳过了几条。
 */
export const locateSelected = (
  kind: ProviderImportKind,
  latest: readonly ProviderListItem[],
  selected: readonly SelectedProvider[],
): Set<number> => {
  const found = new Set<number>();
  for (const { item, index } of selected) {
    // 同一把密钥可能配了两条：位置没变就认原位，否则取第一条还没被认领的。
    const candidate = latest[index];
    if (candidate && !found.has(index) && isSameItem(kind, candidate, item)) {
      found.add(index);
      continue;
    }
    const at = latest.findIndex((other, i) => !found.has(i) && isSameItem(kind, other, item));
    if (at !== -1) found.add(at);
  }
  return found;
};

interface ProviderListIo {
  load: () => Promise<ProviderListItem[]>;
  /** 整表覆盖保存。 */
  save: (items: never[]) => Promise<unknown>;
}

// 每次调用时才读 providersApi，测试替换接口后仍然生效。
const PROVIDER_LIST_IO: Record<ProviderImportKind, ProviderListIo> = {
  gemini: {
    load: () => providersApi.getGeminiKeys(),
    save: (items) => providersApi.saveGeminiKeys(items),
  },
  claude: {
    load: () => providersApi.getClaudeConfigs(),
    save: (items) => providersApi.saveClaudeConfigs(items),
  },
  codex: {
    load: () => providersApi.getCodexConfigs(),
    save: (items) => providersApi.saveCodexConfigs(items),
  },
  "opencode-go": {
    load: () => providersApi.getOpenCodeGoConfigs(),
    save: (items) => providersApi.saveOpenCodeGoConfigs(items),
  },
  cline: {
    load: () => providersApi.getClineConfigs(),
    save: (items) => providersApi.saveClineConfigs(items),
  },
  "ollama-cloud": {
    load: () => providersApi.getOllamaCloudConfigs(),
    save: (items) => providersApi.saveOllamaCloudConfigs(items),
  },
  commandcode: {
    load: () => providersApi.getCommandCodeConfigs(),
    save: (items) => providersApi.saveCommandCodeConfigs(items),
  },
  vertex: {
    load: () => providersApi.getVertexConfigs(),
    save: (items) => providersApi.saveVertexConfigs(items),
  },
  bedrock: {
    load: () => providersApi.getBedrockConfigs(),
    save: (items) => providersApi.saveBedrockConfigs(items),
  },
  openai: {
    load: () => providersApi.getOpenAIProviders(),
    save: (items) => providersApi.saveOpenAIProviders(items),
  },
};

export const loadProviderList = (kind: ProviderImportKind): Promise<ProviderListItem[]> =>
  PROVIDER_LIST_IO[kind].load();

export const saveProviderList = async (
  kind: ProviderImportKind,
  items: readonly ProviderListItem[],
): Promise<void> => {
  await PROVIDER_LIST_IO[kind].save(items as never[]);
};
