import { describe, expect, test } from "vitest";
import {
  readRawRecord,
  withRawRecord,
  type BedrockProviderConfig,
  type OpenAIProvider,
  type ProviderSimpleConfig,
} from "@code-proxy/api-client";
import {
  PROVIDER_BATCH_ACTIONS,
  eligibleForBatchAction,
  isBatchActionBlocked,
  isProviderItemEnabled,
  locateSelected,
  setProviderItemEnabled,
  type ProviderBatchAction,
  type ProviderListItem,
} from "@pages/providers/provider-batch";

const select = (items: ProviderListItem[], ...indexes: number[]) =>
  indexes.map((index) => ({ item: items[index], index }));

describe("各类供应商支持的批量操作", () => {
  test("只有报告套餐用量的四家能批量刷新用量，它们不测延迟", () => {
    const withUsage = Object.entries(PROVIDER_BATCH_ACTIONS)
      .filter(([, actions]) => actions.includes("refreshUsage"))
      .map(([kind]) => kind);
    expect(withUsage).toEqual(["opencode-go", "cline", "ollama-cloud", "commandcode"]);
    for (const kind of withUsage) {
      expect(PROVIDER_BATCH_ACTIONS[kind as "cline"]).not.toContain("testLatency");
    }
  });

  test("Vertex 后端没有停用手段，不给启用和停用；其余都给", () => {
    for (const [kind, actions] of Object.entries(PROVIDER_BATCH_ACTIONS)) {
      expect(actions.includes("enable")).toBe(kind !== "vertex");
      expect(actions.includes("disable")).toBe(kind !== "vertex");
      expect(actions).toContain("export");
      expect(actions).toContain("delete");
    }
  });
});

describe("启用与停用的写法", () => {
  test("有 disabled 字段的供应商改字段，不动排除规则", () => {
    const item: ProviderSimpleConfig = { apiKey: "k", excludedModels: ["*"] };
    const off = setProviderItemEnabled("ollama-cloud", item, false);
    expect(off).toEqual({ apiKey: "k", excludedModels: ["*"], disabled: true });
    expect(isProviderItemEnabled("ollama-cloud", off)).toBe(false);
    expect(isProviderItemEnabled("ollama-cloud", setProviderItemEnabled("ollama-cloud", off, true))).toBe(true);

    const openai: OpenAIProvider = { name: "relay" };
    expect(setProviderItemEnabled("openai", openai, false).disabled).toBe(true);
  });

  test("其余供应商加减「排除全部」规则，保留用户自己的排除项", () => {
    const item: ProviderSimpleConfig = { apiKey: "k", excludedModels: ["gpt-4"] };
    const off = setProviderItemEnabled("codex", item, false);
    expect(off.excludedModels).toEqual(["gpt-4", "*"]);
    expect(off).not.toHaveProperty("disabled");
    expect(isProviderItemEnabled("codex", off)).toBe(false);
    expect(setProviderItemEnabled("codex", off, true).excludedModels).toEqual(["gpt-4"]);
  });

  test("后端有、面板没建模的字段跟着走，整表保存不会把它们清掉", () => {
    const item = withRawRecord({ "api-key": "k", priority: 7 }, { apiKey: "k" } as ProviderSimpleConfig);
    expect(readRawRecord(setProviderItemEnabled("cline", item, false))).toMatchObject({ priority: 7 });
    expect(readRawRecord(setProviderItemEnabled("gemini", item, false))).toMatchObject({ priority: 7 });
  });
});

describe("哪些选中项轮得到操作", () => {
  test("启用只算停用着的，停用只算启用着的", () => {
    const items: ProviderSimpleConfig[] = [{ apiKey: "a" }, { apiKey: "b", disabled: true }];
    const both = select(items, 0, 1);
    expect(eligibleForBatchAction("cline", "enable", both).map((s) => s.index)).toEqual([1]);
    expect(eligibleForBatchAction("cline", "disable", both).map((s) => s.index)).toEqual([0]);
  });

  test("ClinePass 与 Ollama Cloud 要有 Cookie 才查得了用量，另两家用 Key 就行", () => {
    const items: ProviderSimpleConfig[] = [{ apiKey: "a" }, { apiKey: "b", authCookie: "auth=1" }];
    const both = select(items, 0, 1);
    for (const kind of ["cline", "ollama-cloud"] as const) {
      expect(eligibleForBatchAction(kind, "refreshUsage", both).map((s) => s.index)).toEqual([1]);
    }
    for (const kind of ["opencode-go", "commandcode"] as const) {
      expect(eligibleForBatchAction(kind, "refreshUsage", both)).toHaveLength(2);
    }
    expect(eligibleForBatchAction("codex", "refreshUsage", both)).toEqual([]);
  });

  test("没填 Base URL 的不测延迟", () => {
    const items: ProviderSimpleConfig[] = [{ apiKey: "a" }, { apiKey: "b", baseUrl: "https://x.test" }];
    expect(eligibleForBatchAction("claude", "testLatency", select(items, 0, 1)).map((s) => s.index)).toEqual([1]);
  });
});

describe("同时进行的操作", () => {
  const running = (...actions: ProviderBatchAction[]) => new Set(actions);

  test("查用量时仍能启停，但不能删除（删除会让后面的位置前移）", () => {
    expect(isBatchActionBlocked("disable", running("refreshUsage"))).toBe(false);
    expect(isBatchActionBlocked("enable", running("testLatency"))).toBe(false);
    expect(isBatchActionBlocked("delete", running("refreshUsage"))).toBe(true);
    expect(isBatchActionBlocked("refreshUsage", running("refreshUsage"))).toBe(true);
    expect(isBatchActionBlocked("refreshUsage", running("delete"))).toBe(true);
  });

  test("两个整表写入互斥，导出随时可以", () => {
    expect(isBatchActionBlocked("enable", running("disable"))).toBe(true);
    expect(isBatchActionBlocked("export", running("delete"))).toBe(false);
    expect(isBatchActionBlocked("delete", running())).toBe(false);
  });
});

describe("在最新列表里对上选中的条目", () => {
  test("有稳定 ID 时按 ID 认，位置变了、密钥改了也对得上", () => {
    const page: ProviderSimpleConfig[] = [
      { id: "p1", apiKey: "a" },
      { id: "p2", apiKey: "b" },
    ];
    const latest: ProviderSimpleConfig[] = [
      { id: "p0", apiKey: "new" },
      { id: "p1", apiKey: "a" },
      { id: "p2", apiKey: "b-rotated" },
    ];
    expect([...locateSelected("cline", latest, select(page, 1))]).toEqual([2]);
  });

  test("旧后端没有 ID 时按密钥加地址认，同一把密钥配两条也不会认错", () => {
    const page: ProviderSimpleConfig[] = [
      { apiKey: "same", baseUrl: "https://a.test" },
      { apiKey: "same", baseUrl: "https://b.test" },
      { apiKey: "dup" },
      { apiKey: "dup" },
    ];
    expect([...locateSelected("claude", page, select(page, 1))]).toEqual([1]);
    expect([...locateSelected("claude", page, select(page, 3))]).toEqual([3]);
    expect([...locateSelected("claude", page, select(page, 2, 3))]).toEqual([2, 3]);
  });

  test("已被别人删掉的条目对不上，不会误伤同位置的另一条", () => {
    const page: ProviderSimpleConfig[] = [{ id: "p1", apiKey: "a" }];
    const latest: ProviderSimpleConfig[] = [{ id: "p9", apiKey: "other" }];
    expect(locateSelected("gemini", latest, select(page, 0)).size).toBe(0);
  });

  test("Bedrock 用 Access Key 登录时没有 apiKey，按 Access Key 认", () => {
    const bedrock = (accessKeyId: string): BedrockProviderConfig => ({
      apiKey: "",
      authMode: "sigv4",
      accessKeyId,
      region: "us-east-1",
    });
    const page = [bedrock("AKIA-1"), bedrock("AKIA-2")];
    expect([...locateSelected("bedrock", [bedrock("AKIA-2")], select(page, 1))]).toEqual([0]);
    expect(locateSelected("bedrock", [bedrock("AKIA-2")], select(page, 0)).size).toBe(0);
  });

  test("OpenAI 兼容按名称认", () => {
    const page: OpenAIProvider[] = [{ name: "One" }, { name: "Two" }];
    expect([...locateSelected("openai", [{ name: "two" }], select(page, 1))]).toEqual([0]);
  });
});
