import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { ProvidersPage } from "@pages/providers/ProvidersPage";

/**
 * 供应商页的批量操作，十类供应商逐个走一遍。
 * 假后端按类存一份列表：读到什么、整表保存了什么都从这里看。
 */
const backend = vi.hoisted(() => ({
  lists: {} as Record<string, Array<Record<string, unknown>>>,
  saves: [] as Array<{ kind: string; items: Array<Record<string, unknown>> }>,
  saveError: null as Error | null,
  /** 设了就让保存等它，用来测「还没跑完时」。 */
  saveGate: null as Promise<void> | null,
  usage: vi.fn(async (_kind: string, _payload: Record<string, unknown>) => ({
    usage: [{ type: "weekly", label: "Weekly", percentage: 20, resets_in: "4 days" }],
  })),
  apiPost: vi.fn(async (_path: string, _body?: unknown) => ({})),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  const load = (kind: string) => async () => (backend.lists[kind] ?? []).map((item) => ({ ...item }));
  const save = (kind: string) => async (items: Array<Record<string, unknown>>) => {
    if (backend.saveError) throw backend.saveError;
    if (backend.saveGate) await backend.saveGate;
    backend.saves.push({ kind, items });
    backend.lists[kind] = items.map((item) => ({ ...item }));
    return {};
  };
  const usage = (kind: string) => (payload: Record<string, unknown>) => backend.usage(kind, payload);
  return {
    ...mod,
    apiClient: Object.assign(Object.create(Object.getPrototypeOf(mod.apiClient)), mod.apiClient, {
      post: backend.apiPost,
    }),
    providersApi: {
      ...mod.providersApi,
      getGeminiKeys: load("gemini"),
      saveGeminiKeys: save("gemini"),
      getClaudeConfigs: load("claude"),
      saveClaudeConfigs: save("claude"),
      getCodexConfigs: load("codex"),
      saveCodexConfigs: save("codex"),
      getOpenCodeGoConfigs: load("opencode-go"),
      saveOpenCodeGoConfigs: save("opencode-go"),
      getClineConfigs: load("cline"),
      saveClineConfigs: save("cline"),
      getOllamaCloudConfigs: load("ollama-cloud"),
      saveOllamaCloudConfigs: save("ollama-cloud"),
      getCommandCodeConfigs: load("commandcode"),
      saveCommandCodeConfigs: save("commandcode"),
      getVertexConfigs: load("vertex"),
      saveVertexConfigs: save("vertex"),
      getBedrockConfigs: load("bedrock"),
      saveBedrockConfigs: save("bedrock"),
      getOpenAIProviders: load("openai"),
      saveOpenAIProviders: save("openai"),
      queryOpenCodeGoUsage: usage("opencode-go"),
      queryClineUsage: usage("cline"),
      queryOllamaCloudUsage: usage("ollama-cloud"),
      queryCommandCodeUsage: usage("commandcode"),
    },
    usageApi: { ...mod.usageApi, getEntityStats: vi.fn(async () => ({ source: [] })) },
  };
});

vi.mock("@code-proxy/api-client/endpoints/proxies", () => ({
  proxiesApi: { listSelectable: vi.fn(async (): Promise<unknown[]> => []) },
}));

const ENABLE_DISABLE = ["Enable", "Disable"];
const KINDS = [
  { kind: "gemini", field: "excluded", actions: ["Test latency", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "claude", field: "excluded", actions: ["Test latency", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "codex", field: "excluded", actions: ["Test latency", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "opencode-go", field: "disabled", actions: ["Refresh usage", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "cline", field: "disabled", actions: ["Refresh usage", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "ollama-cloud", field: "disabled", actions: ["Refresh usage", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "commandcode", field: "disabled", actions: ["Refresh usage", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "vertex", field: null, actions: ["Test latency", "Export", "Delete"] },
  { kind: "bedrock", field: "excluded", actions: ["Test latency", ...ENABLE_DISABLE, "Export", "Delete"] },
  { kind: "openai", field: "disabled", actions: [...ENABLE_DISABLE, "Export", "Delete"] },
] as const;

const seed = (kind: string) =>
  ["One", "Two", "Three"].map((name, index) =>
    kind === "openai"
      ? { id: `id-${index}`, name, baseUrl: `https://${name}.test/v1` }
      : {
          id: `id-${index}`,
          name,
          apiKey: `sk-${kind}-${index}-abcdefgh`,
          baseUrl: `https://${name}.test`,
          authCookie: "auth=1",
        },
  );

const isOff = (item: Record<string, unknown>, field: "excluded" | "disabled") =>
  field === "disabled"
    ? item.disabled === true
    : ((item.excludedModels as string[] | undefined) ?? []).includes("*");

const openPage = async (kind: string) => {
  localStorage.setItem("providers-page:tab", kind);
  render(
    <MemoryRouter initialEntries={["/access/ai-providers"]}>
      <ThemeProvider>
        <ToastProvider>
          <Routes>
            <Route path="/access/ai-providers/*" element={<ProvidersPage />} />
          </Routes>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  await screen.findByText("One");
};

const pick = async (user: ReturnType<typeof userEvent.setup>, ...names: string[]) => {
  for (const name of names) {
    await user.click(screen.getByRole("checkbox", { name: `Select ${name}` }));
  }
  return screen.getByRole("toolbar", { name: "Bulk actions" });
};

beforeEach(() => {
  localStorage.clear();
  backend.saves.length = 0;
  backend.saveError = null;
  backend.saveGate = null;
  backend.usage.mockClear();
  backend.apiPost.mockClear();
  backend.lists = Object.fromEntries(KINDS.map(({ kind }) => [kind, seed(kind)]));
});

describe.each(KINDS)("供应商页批量操作：$kind", ({ kind, field, actions }) => {
  test("只列出这类供应商支持的操作", async () => {
    const user = userEvent.setup();
    await openPage(kind);
    expect(screen.queryByRole("toolbar", { name: "Bulk actions" })).not.toBeInTheDocument();

    const bar = await pick(user, "One", "Three");
    expect(within(bar).getByText("2 selected")).toBeInTheDocument();
    expect(within(bar).getAllByRole("button").map((button) => button.textContent)).toEqual([
      ...actions,
      "Clear",
    ]);
  });

  if (field) {
    test("批量停用再启用：只保存一次，只动选中的，勾选保留", async () => {
      const user = userEvent.setup();
      await openPage(kind);
      const bar = await pick(user, "One", "Three");
      expect(within(bar).getByRole("button", { name: "Enable" })).toBeDisabled();

      await user.click(within(bar).getByRole("button", { name: "Disable" }));
      await waitFor(() => expect(backend.saves).toHaveLength(1));
      expect(backend.saves[0].kind).toBe(kind);
      expect(backend.saves[0].items.map((item) => isOff(item, field))).toEqual([true, false, true]);
      expect(await screen.findByText("Disabled 2 entries.")).toBeInTheDocument();

      await waitFor(() => expect(within(bar).getByRole("button", { name: "Enable" })).toBeEnabled());
      expect(within(bar).getByRole("button", { name: "Disable" })).toBeDisabled();
      await user.click(within(bar).getByRole("button", { name: "Enable" }));
      await waitFor(() => expect(backend.saves).toHaveLength(2));
      expect(backend.saves[1].items.map((item) => isOff(item, field))).toEqual([false, false, false]);
      expect(within(bar).getByText("2 selected")).toBeInTheDocument();
    });
  }

  test("批量删除：先确认，只删选中的，删完清空勾选", async () => {
    const user = userEvent.setup();
    await openPage(kind);
    const bar = await pick(user, "One", "Three");
    await user.click(within(bar).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("One")).toBeInTheDocument();
    expect(within(dialog).queryByText("Two")).not.toBeInTheDocument();
    expect(backend.saves).toHaveLength(0);

    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(backend.saves).toHaveLength(1));
    expect(backend.saves[0].items.map((item) => item.name)).toEqual(["Two"]);
    await waitFor(() =>
      expect(screen.queryByRole("toolbar", { name: "Bulk actions" })).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Two")).toBeInTheDocument();
    expect(screen.queryByText("One")).not.toBeInTheDocument();
  });
});

describe("供应商页批量刷新用量与测延迟", () => {
  test("Ollama Cloud：只查填了 Cookie 的，跳过的如实说明", async () => {
    delete backend.lists["ollama-cloud"][1].authCookie;
    const user = userEvent.setup();
    await openPage("ollama-cloud");
    // 进页面时会自动查一轮，等它结束再数批量的请求。
    await waitFor(() => expect(backend.usage).toHaveBeenCalledTimes(2));
    backend.usage.mockClear();

    const bar = await pick(user, "One", "Two", "Three");
    await user.click(within(bar).getByRole("button", { name: "Refresh usage" }));
    expect(
      await screen.findByText("Refreshed usage for 2 entries. Skipped 1 without a dashboard cookie."),
    ).toBeInTheDocument();
    expect(backend.usage.mock.calls.map(([kind, payload]) => [kind, payload.name, payload.index])).toEqual([
      ["ollama-cloud", "One", 0],
      ["ollama-cloud", "Three", 2],
    ]);
    expect(backend.saves).toHaveLength(0);
  });

  test("Command Code：列表变了以后，没查过的那几条会自动去查", async () => {
    const user = userEvent.setup();
    await openPage("commandcode");
    await waitFor(() => expect(backend.usage).toHaveBeenCalledTimes(3));
    backend.usage.mockClear();

    // 删掉第一条，后面两条的序号前移，用量按新序号重新归属，要自动补查。
    const bar = await pick(user, "One");
    await user.click(within(bar).getByRole("button", { name: "Delete" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Delete/ }));
    await waitFor(() => expect(backend.saves).toHaveLength(1));
    await waitFor(() => expect(backend.usage).toHaveBeenCalledTimes(2));
  });

  test("Command Code：有失败时报成功与失败各几条", async () => {
    const user = userEvent.setup();
    await openPage("commandcode");
    await waitFor(() => expect(backend.usage).toHaveBeenCalledTimes(3));
    backend.usage.mockClear();
    backend.usage.mockRejectedValueOnce(new Error("upstream 401"));

    const bar = await pick(user, "One", "Two");
    await user.click(within(bar).getByRole("button", { name: "Refresh usage" }));
    expect(
      await screen.findByText(/Usage refresh finished: 1 succeeded, 1 failed\./),
    ).toBeInTheDocument();
  });

  test("一条都查不了用量时按钮置灰并说明原因", async () => {
    for (const item of backend.lists.cline) delete item.authCookie;
    const user = userEvent.setup();
    await openPage("cline");
    const bar = await pick(user, "One");
    const button = within(bar).getByRole("button", { name: "Refresh usage" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", expect.stringContaining("dashboard cookie"));
  });
});

describe("供应商页批量测延迟", () => {
  test("Claude：逐条探测填了 Base URL 的，结果留在卡片上，不写配置", async () => {
    delete backend.lists.claude[2].baseUrl;
    const user = userEvent.setup();
    await openPage("claude");
    const bar = await pick(user, "One", "Two", "Three");
    await user.click(within(bar).getByRole("button", { name: "Test latency" }));
    expect(
      await screen.findByText("Tested latency for 2 entries. Skipped 1 without a base URL."),
    ).toBeInTheDocument();
    expect(backend.apiPost.mock.calls.map(([path, body]) => [path, (body as { url: string }).url])).toEqual([
      ["/api-call", "https://One.test"],
      ["/api-call", "https://Two.test"],
    ]);
    expect(backend.saves).toHaveLength(0);
  });
});

describe("供应商页批量保存的边界", () => {
  test("以最新列表为底：别人刚加的配置不会被旧页面冲掉，已被删的如实说明", async () => {
    const user = userEvent.setup();
    await openPage("codex");
    const bar = await pick(user, "One", "Three");
    const [one, two] = backend.lists.codex;
    backend.lists.codex = [
      { id: "id-9", name: "Added elsewhere", apiKey: "sk-new-elsewhere", baseUrl: "https://n.test" },
      one,
      two,
    ];

    await user.click(within(bar).getByRole("button", { name: "Disable" }));
    await waitFor(() => expect(backend.saves).toHaveLength(1));
    expect(
      backend.saves[0].items.map((item) => [item.name, isOff(item, "excluded")]),
    ).toEqual([
      ["Added elsewhere", false],
      ["One", true],
      ["Two", false],
    ]);
    expect(
      await screen.findByText("Disabled 1 entry. Skipped 1 that someone else already deleted."),
    ).toBeInTheDocument();
  });

  test("保存失败时提示原因，卡片保持原样", async () => {
    const user = userEvent.setup();
    await openPage("gemini");
    backend.saveError = new Error("invalid proxy url");
    const bar = await pick(user, "One");
    await user.click(within(bar).getByRole("button", { name: "Disable" }));
    expect(await screen.findByText("invalid proxy url")).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Disable" })).toBeEnabled();
    expect(within(bar).getByRole("button", { name: "Enable" })).toBeDisabled();
  });

  test("切换供应商后勾选清空", async () => {
    const user = userEvent.setup();
    await openPage("gemini");
    await pick(user, "One");
    await user.click(screen.getByRole("tab", { name: /Claude/ }));
    await waitFor(() =>
      expect(screen.queryByRole("toolbar", { name: "Bulk actions" })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("tab", { name: /Gemini/ }));
    expect(screen.queryByRole("toolbar", { name: "Bulk actions" })).not.toBeInTheDocument();
  });

  test("删除还没跑完就切走：跑完不清掉另一类供应商的勾选", async () => {
    const user = userEvent.setup();
    await openPage("gemini");
    const bar = await pick(user, "One");
    let release = () => {};
    backend.saveGate = new Promise<void>((resolve) => (release = resolve));
    await user.click(within(bar).getByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }),
    );

    await user.click(screen.getByRole("tab", { name: /Claude/ }));
    const claudeBar = await pick(user, "Two");
    release();
    await waitFor(() => expect(backend.saves).toHaveLength(1));
    expect(await screen.findByText("Deleted 1 entry.")).toBeInTheDocument();
    expect(within(claudeBar).getByText("1 selected")).toBeInTheDocument();
  });
});
