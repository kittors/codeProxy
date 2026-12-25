import type { Page } from "@playwright/test";
import { mockEmptyAdminApi } from "./emptyAdminPage";

/**
 * 供应商页的有状态假后端：十类供应商各一张表，整表 PUT 之后再 GET 读到的就是新表。
 * 行用后端真实的字段名（kebab-case），并带一个面板没建模的字段（priority），用来检查保存不丢东西。
 */

export type ProviderRow = Record<string, unknown>;

export const PROVIDER_TABS = [
  { kind: "gemini", tab: /^Gemini/, path: "/gemini-api-key" },
  { kind: "claude", tab: /^Claude/, path: "/claude-api-key" },
  { kind: "codex", tab: /^Codex/, path: "/codex-api-key" },
  { kind: "opencode-go", tab: /^OpenCode Go/, path: "/opencode-go-api-key" },
  { kind: "cline", tab: /^ClinePass/, path: "/cline-api-key" },
  { kind: "ollama-cloud", tab: /^Ollama Cloud/, path: "/ollama-cloud-api-key" },
  { kind: "commandcode", tab: /^Command Code/, path: "/commandcode-api-key" },
  { kind: "vertex", tab: /^Vertex/, path: "/vertex-api-key" },
  { kind: "bedrock", tab: /^Bedrock/, path: "/bedrock-api-key" },
  { kind: "openai", tab: /^OpenAI/, path: "/openai-compatibility" },
] as const;

export type ProviderKind = (typeof PROVIDER_TABS)[number]["kind"];

const NAMES = ["主力", "备用一号", "备用二号", "团队共享", "测试环境", "临时加量", "夜间专用"];

const seedRow = (kind: ProviderKind, index: number): ProviderRow => {
  const base = {
    id: `${kind}-${index}`,
    name: `${NAMES[index]}-${kind}`,
    "base-url": `https://${kind}-${index}.example.com`,
    priority: index + 1,
  };
  if (kind === "openai") {
    return {
      ...base,
      "api-key-entries": [{ "api-key": `sk-${kind}-${index}-abcdef123456` }],
      models: [{ name: "gpt-5.5" }],
    };
  }
  return {
    ...base,
    "api-key": `sk-${kind}-${index}-abcdef123456`,
    ...(kind === "bedrock" ? { "auth-mode": "api-key", region: "us-east-1" } : {}),
    // 最后两条没填 Cookie，查不了用量。
    ...((kind === "cline" || kind === "ollama-cloud") && index < NAMES.length - 2
      ? { "auth-cookie": "auth=1" }
      : {}),
  };
};

export const mockProvidersBackend = async (page: Page) => {
  const lists = new Map<string, ProviderRow[]>(
    PROVIDER_TABS.map(({ kind, path }) => [path, NAMES.map((_, index) => seedRow(kind, index))]),
  );
  const saves: Array<{ path: string; rows: ProviderRow[] }> = [];
  const usageQueries: Array<{ path: string; name: unknown }> = [];
  const latencyProbes: string[] = [];

  await mockEmptyAdminApi(page);
  await page.route("**/v0/management/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/v0/management", "");
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

    const rows = lists.get(path);
    if (rows && request.method() === "GET") {
      return json({ [path.slice(1)]: rows, capabilities: { "disable-cooling": true } });
    }
    if (rows && request.method() === "PUT") {
      const next = request.postDataJSON() as ProviderRow[];
      saves.push({ path, rows: next });
      lists.set(path, next);
      return json({ status: "ok" });
    }
    if (path.endsWith("/usage") && request.method() === "POST") {
      usageQueries.push({ path, name: (request.postDataJSON() as { name?: string }).name });
      return json({
        usage: [
          { type: "rolling", label: "Rolling", percentage: 12, resets_in: "48 minutes" },
          { type: "five_hour", label: "5h", percentage: 12, resets_in: "2 hours" },
          { type: "weekly", label: "Weekly", percentage: 34, resets_in: "5 days" },
        ],
      });
    }
    if (path === "/api-call") {
      latencyProbes.push((request.postDataJSON() as { url: string }).url);
      return json({ status_code: 200, body: "" });
    }
    return route.fallback();
  });

  return { lists, saves, usageQueries, latencyProbes };
};

export const openProvidersTab = async (page: Page, kind: ProviderKind) => {
  await page.addInitScript((tab) => localStorage.setItem("providers-page:tab", tab), kind);
  await page.goto("/#/access/ai-providers");
};
