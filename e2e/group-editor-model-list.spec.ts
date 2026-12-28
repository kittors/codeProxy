import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const SHOTS_DIR = path.resolve(process.cwd(), ".agy/shots/model-list-2");

if (process.env.PLAYWRIGHT_CHROME_CHANNEL) {
  test.use({ channel: process.env.PLAYWRIGHT_CHROME_CHANNEL });
}

type MockModel = {
  id: string;
  owned_by: string;
  description?: string;
  pricing?: {
    mode: "token";
    input_price_per_million: number;
    output_price_per_million: number;
    cached_price_per_million?: number;
  };
};

const MODEL_CATALOG: MockModel[] = [
  {
    id: "claude-opus-4-6",
    owned_by: "anthropic",
    description: "Flagship reasoning model",
    pricing: { mode: "token", input_price_per_million: 15, output_price_per_million: 75 },
  },
  {
    id: "claude-sonnet-4-5",
    owned_by: "anthropic",
    description: "Balanced coding model",
    pricing: { mode: "token", input_price_per_million: 3, output_price_per_million: 15 },
  },
  {
    id: "claude-haiku-4-5",
    owned_by: "anthropic",
    pricing: { mode: "token", input_price_per_million: 0.8, output_price_per_million: 4 },
  },
  {
    id: "claude-3-7-sonnet-latest",
    owned_by: "anthropic",
    pricing: { mode: "token", input_price_per_million: 3, output_price_per_million: 15 },
  },
  {
    id: "gemini-2.5-pro",
    owned_by: "google",
    description: "Multimodal long context",
    pricing: { mode: "token", input_price_per_million: 1.25, output_price_per_million: 10 },
  },
  {
    id: "gemini-2.5-flash",
    owned_by: "google",
    pricing: { mode: "token", input_price_per_million: 0.15, output_price_per_million: 0.6 },
  },
  {
    id: "gpt-5",
    owned_by: "openai",
    description: "General flagship model",
    pricing: { mode: "token", input_price_per_million: 1.25, output_price_per_million: 10 },
  },
  {
    id: "gpt-5-mini",
    owned_by: "openai",
    pricing: { mode: "token", input_price_per_million: 0.25, output_price_per_million: 2 },
  },
  {
    id: "gpt-5.1-codex",
    owned_by: "openai",
    pricing: { mode: "token", input_price_per_million: 1.5, output_price_per_million: 12 },
  },
  {
    id: "o1-pro",
    owned_by: "openai",
    pricing: { mode: "token", input_price_per_million: 150, output_price_per_million: 600 },
  },
  {
    id: "o3",
    owned_by: "openai",
    pricing: { mode: "token", input_price_per_million: 2, output_price_per_million: 8 },
  },
  {
    id: "o4-mini",
    owned_by: "openai",
    pricing: { mode: "token", input_price_per_million: 1.1, output_price_per_million: 4.4 },
  },
  {
    id: "o5-preview",
    owned_by: "openai",
    pricing: { mode: "token", input_price_per_million: 3, output_price_per_million: 12 },
  },
  {
    id: "grok-4",
    owned_by: "xai",
    pricing: { mode: "token", input_price_per_million: 3, output_price_per_million: 15 },
  },
  {
    id: "grok-3-mini",
    owned_by: "xai",
    pricing: { mode: "token", input_price_per_million: 0.3, output_price_per_million: 0.5 },
  },
  {
    id: "grok-imagine-video-1.5",
    owned_by: "xai",
    pricing: { mode: "token", input_price_per_million: 1.5, output_price_per_million: 6 },
  },
  {
    id: "grok-imagine-image-1",
    owned_by: "xai",
    pricing: { mode: "token", input_price_per_million: 0.8, output_price_per_million: 3 },
  },
  {
    id: "kimi-k2",
    owned_by: "moonshot",
    pricing: { mode: "token", input_price_per_million: 0.6, output_price_per_million: 2.5 },
  },
  {
    id: "glm-4.6",
    owned_by: "zhipu",
    pricing: { mode: "token", input_price_per_million: 0.5, output_price_per_million: 2 },
  },
  {
    id: "qwen3-coder-plus",
    owned_by: "alibaba",
    pricing: { mode: "token", input_price_per_million: 0.4, output_price_per_million: 1.6 },
  },
  {
    id: "deepseek-r1",
    owned_by: "deepseek",
    pricing: { mode: "token", input_price_per_million: 0.55, output_price_per_million: 2.19 },
  },
  {
    id: "minimax-m2",
    owned_by: "minimax",
    pricing: { mode: "token", input_price_per_million: 0.3, output_price_per_million: 1.2 },
  },
  {
    id: "acme-custom-1",
    owned_by: "acme",
    description: "Unknown vendor fallback test",
  },
  ...Array.from({ length: 45 }, (_, idx) => {
    const n = idx + 1;
    const families = [
      { prefix: "claude-legacy-4", owner: "anthropic" },
      { prefix: "gemini-preview-2", owner: "google" },
      { prefix: "gpt-4o-snap", owner: "openai" },
      { prefix: "o3-batch", owner: "openai" },
      { prefix: "grok-code", owner: "xai" },
      { prefix: "kimi-thinking", owner: "moonshot" },
      { prefix: "glm-air", owner: "zhipu" },
      { prefix: "qwen-max", owner: "alibaba" },
      { prefix: "deepseek-v3", owner: "deepseek" },
      { prefix: "minimax-text", owner: "minimax" },
      { prefix: "internal-relay", owner: "custom" },
    ];
    const family = families[idx % families.length];
    return {
      id: `${family.prefix}-${String(n).padStart(2, "0")}`,
      owned_by: family.owner,
      pricing: {
        mode: "token" as const,
        input_price_per_million: 0.5 + (idx % 5) * 0.25,
        output_price_per_million: 2 + (idx % 5),
      },
    };
  }),
];

const UNLISTED_ALLOWED = [
  "claude-3-5-sonnet-20240620",
  "claude-3-opus-20240229",
  "gemini-1.5-pro-001",
  "gemini-2.0-flash-exp",
  "gpt-4-turbo-2024-04-09",
  "gpt-4o-2024-05-13",
  "o1-preview-2024-09-12",
  "o5-alpha",
  "grok-2-1212",
  "grok-3-beta",
  "kimi-k1.5-long",
  "glm-4-plus-0111",
  "qwen2.5-coder-32b",
  "deepseek-chat-v2.5",
  "minimax-abab6.5s",
  "custom/acme-archived-model-with-a-very-long-identifier",
];

const UNLISTED_EXCLUDED = [
  "grok-imagine-*",
  "qwen-retired-*",
  "gpt-3.5-turbo-0301",
  "claude-2.1",
  "gemini-1.0-pro",
  "deepseek-coder-v2",
  "qwen-vl-max-0809",
  "legacy-unknown-model",
];

const ALLOWED_ACTIVE = [
  "claude-opus-4-6",
  "claude-sonnet-4-5",
  "gemini-2.5-pro",
  "gpt-5",
  "gpt-5-mini",
  "o3",
  "o4-mini",
  "o5-preview",
  "grok-4",
  "kimi-k2",
  "glm-4.6",
  "qwen3-coder-plus",
  "deepseek-r1",
  "minimax-m2",
  "acme-custom-1",
];

const CHANNELS = [
  { name: "Team Claude", source: "claude" },
  { name: "Main Codex", source: "codex" },
  { name: "Gemini Vertex", source: "vertex" },
  { name: "DeepSeek Pool", source: "deepseek" },
  { name: "Custom Relay", source: "custom-relay" },
];

type SetupOptions = {
  theme?: "light" | "dark";
  language?: "zh-CN" | "en" | "ru";
  withUnlisted?: boolean;
  withChannels?: boolean;
  initialPath?: string;
};

async function setupChannelGroupsMock(page: Page, options: SetupOptions = {}) {
  const {
    theme = "light",
    language = "zh-CN",
    withUnlisted = true,
    withChannels = true,
    initialPath = "/#/models/channel-groups",
  } = options;

  await page.addInitScript(
    ({ mode, lang }) => {
      localStorage.setItem(
        "code-proxy-admin-auth",
        JSON.stringify({
          apiBase: "http://127.0.0.1:8317",
          managementKey: "test-management-key",
          rememberPassword: true,
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        }),
      );
      localStorage.setItem("cli-proxy-language", JSON.stringify(lang));
      localStorage.setItem("code-proxy-admin-theme", mode);
      if (mode === "dark") document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
    },
    { mode: theme, lang: language },
  );

  const allowedModels = withUnlisted ? [...ALLOWED_ACTIVE, ...UNLISTED_ALLOWED] : ALLOWED_ACTIVE;
  const excludedModels = withUnlisted ? UNLISTED_EXCLUDED : [];
  const groupChannels = withChannels ? CHANNELS.map((c) => c.name) : [];

  await page.route("**/v0/**", async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    const reqPath = url.pathname.replace(/^.*\/v0\/management/, "");

    if (reqPath === "/config") return json({ config: {} });
    if (reqPath === "/update/check") return json({ has_update: false });
    if (reqPath === "/auth-group-model-owner-mappings") return json({ items: [] });
    if (reqPath === "/auth-files") {
      return json({
        files: CHANNELS.map((c, idx) => ({
          name: `${c.source}-${idx}.json`,
          type: c.source,
          disabled: false,
        })),
      });
    }
    if (reqPath === "/routing-config") {
      return json({
        strategy: "round-robin",
        "include-default-group": true,
        "channel-groups": [
          {
            name: "production-pool",
            description: "主力多厂商分组",
            strategy: "round-robin",
            match: { channels: groupChannels },
            "allowed-models": allowedModels,
            "excluded-models": excludedModels,
            "follow-upstream-models": true,
          },
        ],
        "path-routes": [{ path: "/prod", group: "production-pool" }],
        "virtual-models": [
          {
            name: "auto-coding",
            description: "编码自动回退链",
            strategy: "ordered",
            members: [
              { model: "claude-opus-4-6" },
              { model: "gpt-5.1-codex" },
              { model: "grok-4" },
              { model: "acme-custom-1" },
            ],
          },
        ],
        capabilities: {
          "channel-group-excluded-models": true,
          "channel-group-follow-upstream-models": true,
          "routing-simulation": true,
          "virtual-models": true,
        },
      });
    }
    if (reqPath === "/channel-groups") {
      return json({
        items: [
          {
            name: "production-pool",
            description: "主力多厂商分组",
            channels: CHANNELS.map((c) => c.name),
            "channel-details": CHANNELS,
            "allowed-models": allowedModels,
            "excluded-models": excludedModels,
            "follow-upstream-models": true,
            "discovered-models": ["grok-4.7", "gpt-5.4-mini"],
          },
        ],
      });
    }
    if (reqPath === "/models/configured-availability") {
      return json({ scoped: true, data: MODEL_CATALOG });
    }
    if (reqPath === "/models") {
      return json({ data: MODEL_CATALOG.map(({ id }) => ({ id })) });
    }
    if (reqPath === "/routing-config/virtual-models") {
      return json({
        "virtual-models": [
          {
            name: "auto-coding",
            description: "编码自动回退链",
            strategy: "ordered",
            members: [
              { model: "claude-opus-4-6" },
              { model: "gpt-5.1-codex" },
              { model: "grok-4" },
              { model: "acme-custom-1" },
            ],
          },
        ],
        version: 1,
      });
    }
    return json({ items: [], files: [], data: [], total: 0, config: {} });
  });

  await page.goto(initialPath);
}

async function openProductionGroupModelsTab(page: Page, language: "zh-CN" | "ru" = "zh-CN") {
  const row = page.getByRole("row", { name: /production-pool/ });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /编辑|Edit|Редактировать|Изменить/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const modelsTabName = language === "ru" ? "Список моделей" : "模型列表";
  const autoAllowName =
    language === "ru" ? "Автоматически разрешать новые модели" : "自动允许新模型";
  await dialog.getByRole("tab", { name: modelsTabName }).click();
  await expect(dialog.getByRole("switch", { name: autoAllowName })).toBeVisible();
  return dialog;
}

function saveShot(fileName: string) {
  mkdirSync(SHOTS_DIR, { recursive: true });
  return path.join(SHOTS_DIR, fileName);
}

for (const cfg of [
  { width: 1280, theme: "light" as const },
  { width: 1470, theme: "light" as const },
  { width: 1280, theme: "dark" as const },
]) {
  test(`models tab scrolls, separates active wildcards, and renders vendor icons (${cfg.width} ${cfg.theme})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: cfg.width, height: 720 });
    await setupChannelGroupsMock(page, { theme: cfg.theme });
    const dialog = await openProductionGroupModelsTab(page);

    const scrollArea = dialog.getByTestId("group-editor-models-scroll-area");
    const viewport = scrollArea
      .locator("[data-slot='scroll-area-viewport'], .overflow-auto, .overflow-y-auto")
      .first();
    await expect(dialog.getByRole("checkbox", { name: "claude-opus-4-6" })).toBeVisible();

    // 确认没有横向滚动（页面与滚动容器）
    const metricsTop = await page.evaluate(() => {
      const scroller = document.querySelector("[data-testid='group-editor-models-scroll-area']");
      const inner =
        scroller?.querySelector(".overflow-y-auto, .overflow-auto") ??
        scroller?.firstElementChild ??
        scroller;
      const tblScroller = document.querySelector("[data-testid='group-editor-model-list'] .sn-tbl-sc");
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        scrollOverflowX: inner ? inner.scrollWidth - inner.clientWidth : 0,
        tblOverflowX: tblScroller ? tblScroller.scrollWidth - tblScroller.clientWidth : 0,
        canScrollY: inner ? inner.scrollHeight > inner.clientHeight : false,
      };
    });
    expect(metricsTop.pageOverflow).toBeLessThanOrEqual(0);
    expect(metricsTop.scrollOverflowX).toBeLessThanOrEqual(0);
    expect(metricsTop.tblOverflowX).toBeLessThanOrEqual(0);
    expect(metricsTop.canScrollY).toBe(true);

    // 列表一次画 50 行，模型更多时分页；换成 100 行一页，一次看全。
    await dialog.getByRole("combobox", { name: "每页" }).click();
    await page.getByRole("option", { name: /^100/ }).click();

    // 已知厂商必须命中官方图标，未知厂商必须使用中性回退图标
    for (const modelId of [
      "claude-opus-4-6",
      "gemini-2.5-pro",
      "gpt-5",
      "o3",
      "o5-preview",
      "grok-4",
      "kimi-k2",
      "glm-4.6",
      "qwen3-coder-plus",
      "deepseek-r1",
      "minimax-m2",
    ]) {
      const row = dialog.locator("tr", { hasText: modelId }).first();
      const icon = row.getByTestId("model-icon");
      await expect(icon).toBeVisible();
      await expect(icon).toHaveAttribute("data-vendor", "known");
    }
    const fallbackIcon = dialog.locator("tr", { hasText: "acme-custom-1" }).first().getByTestId("model-icon");
    await expect(fallbackIcon).toBeVisible();
    await expect(fallbackIcon).toHaveAttribute("data-vendor", "fallback");

    // 两个顶部开关左边界应严格对齐在同一条垂直线上
    const autoSwitchBox = await dialog.getByRole("switch", { name: "自动允许新模型" }).boundingBox();
    const followSwitchBox = await dialog.getByRole("switch", { name: "跟随上游新模型" }).boundingBox();
    expect(autoSwitchBox).not.toBeNull();
    expect(followSwitchBox).not.toBeNull();
    expect(Math.abs((autoSwitchBox?.x ?? 0) - (followSwitchBox?.x ?? 0))).toBeLessThanOrEqual(1);

    // 默认收起，汇总行单独计出生效通配规则
    await expect(dialog.getByTestId("model-rules-outside-list")).toBeVisible();
    const toggleUnlisted = dialog.getByTestId("unlisted-rules-toggle");
    await expect(toggleUnlisted).toHaveAttribute("aria-expanded", "false");
    await expect(toggleUnlisted).toContainText("23 个条目当前没有渠道提供，1 条通配规则生效中");

    // 滚到底，展开通配规则与未提供条目区，验证分组、二次确认取消与确认全部移除保留生效规则
    await toggleUnlisted.scrollIntoViewIfNeeded();
    await expect(toggleUnlisted).toBeVisible();
    await toggleUnlisted.click();
    await expect(toggleUnlisted).toHaveAttribute("aria-expanded", "true");
    const unlistedPanel = dialog.getByTestId("unlisted-rules-panel");
    await expect(unlistedPanel).toBeVisible();
    const wildcardGroup = unlistedPanel.getByTestId("unlisted-rules-group-wildcard");
    const allowedGroup = unlistedPanel.getByTestId("unlisted-rules-group-allowed");
    const excludedGroup = unlistedPanel.getByTestId("unlisted-rules-group-excluded");

    await expect(wildcardGroup).toBeVisible();
    await expect(wildcardGroup.getByText("通配规则（已排除）")).toBeVisible();
    await expect(wildcardGroup.getByText("grok-imagine-*")).toBeVisible();
    await expect(wildcardGroup.getByText("匹配 2 个")).toBeVisible();
    await expect(wildcardGroup.getByRole("button", { name: "全部移除" })).toHaveCount(0);

    await expect(allowedGroup).toBeVisible();
    await expect(allowedGroup.getByText("已允许")).toBeVisible();
    await expect(excludedGroup).toBeVisible();
    await expect(excludedGroup.getByText("已排除")).toBeVisible();
    await expect(excludedGroup.getByText("qwen-retired-*")).toBeVisible();
    await expect(excludedGroup.getByText("grok-imagine-*")).toHaveCount(0);
    await expect(unlistedPanel.getByRole("button", { name: "全部移除" })).toHaveCount(2);

    if (cfg.width === 1280 && cfg.theme === "light") {
      await toggleUnlisted.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.waitForTimeout(150);
      await page.screenshot({ path: saveShot("wildcard-expanded-1280-light.png") });

      const removeAllExcluded = excludedGroup.getByTestId("unlisted-rules-remove-all-excluded");
      await removeAllExcluded.click();
      const confirmDialog = page.getByRole("dialog").filter({ hasText: "移除全部未提供的已排除条目？" });
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole("button", { name: "取消" }).click();
      await expect(excludedGroup.getByText("qwen-retired-*")).toBeVisible();

      await removeAllExcluded.click();
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole("button", { name: "全部移除" }).click();
      await expect(excludedGroup).toHaveCount(0);
      await expect(unlistedPanel.getByText("qwen-retired-*")).toHaveCount(0);
      // 生效中的通配规则不受「全部移除」影响，被拦住的模型依然禁用未勾选
      await expect(wildcardGroup.getByText("grok-imagine-*")).toBeVisible();
      await expect(allowedGroup).toBeVisible();
      const blockedCheckbox = dialog.getByRole("checkbox", { name: "grok-imagine-video-1.5" });
      await expect(blockedCheckbox).not.toBeChecked();
      await expect(blockedCheckbox).toBeDisabled();
    }

    // 收起后滚动到表格底部，验证最后一行完整露出并能勾选
    await toggleUnlisted.click();
    await expect(toggleUnlisted).toHaveAttribute("aria-expanded", "false");
    const lastRow = dialog.getByRole("table", { name: "允许模型" }).getByRole("row").last();
    await expect(lastRow).toContainText("qwen3-coder-plus");
    const lastCheckbox = lastRow.getByRole("checkbox");
    await viewport.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await lastCheckbox.scrollIntoViewIfNeeded();
    await expect(lastCheckbox).toBeVisible();
    const beforeChecked = await lastCheckbox.isChecked();
    await lastCheckbox.click();
    expect(await lastCheckbox.isChecked()).toBe(!beforeChecked);
    await lastCheckbox.click();

    // 底部取消/保存按钮始终在弹窗底栏可见
    await expect(dialog.getByRole("button", { name: "取消" })).toBeVisible();
    await expect(dialog.getByTestId("group-editor-save-button")).toBeVisible();
  });
}

test("renders Russian follow-upstream switch label on a single line (1280 light)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupChannelGroupsMock(page, { theme: "light", language: "ru" });
  const dialog = await openProductionGroupModelsTab(page, "ru");

  const label = dialog.locator("label", { hasText: "Следовать за новыми моделями апстрима" });
  await expect(label).toBeVisible();
  const lineCount = await label.evaluate((el) => {
    const textNode = el.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return 0;
    const range = document.createRange();
    range.selectNodeContents(textNode);
    return range.getClientRects().length;
  });
  expect(lineCount).toBe(1);

  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflowX).toBeLessThanOrEqual(0);
  await page.waitForTimeout(150);
  await page.screenshot({ path: saveShot("russian-1280-light.png") });
});

test("verifies empty unlisted rules and basic tab member icons", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupChannelGroupsMock(page, { theme: "light", withUnlisted: false, withChannels: true });
  const dialogNoUnlisted = await openProductionGroupModelsTab(page);
  await expect(dialogNoUnlisted.getByTestId("unlisted-rules-toggle")).toHaveCount(0);

  // 基础配置页签成员表图标
  await dialogNoUnlisted.getByRole("tab", { name: "基础配置" }).click();
  await expect(dialogNoUnlisted.getByTestId("model-icon").first()).toBeVisible();
});

test("verifies empty channel hint in models tab", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupChannelGroupsMock(page, { theme: "light", withUnlisted: false, withChannels: false });
  const dialogNoChannels = await openProductionGroupModelsTab(page);
  await expect(dialogNoChannels.getByText(/请先在基础配置中选择渠道/)).toBeVisible();
});

test("verifies virtual model list and editor dropdown icons", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupChannelGroupsMock(page, {
    theme: "light",
    withUnlisted: false,
    withChannels: true,
    initialPath: "/#/models",
  });
  await page.getByRole("tab", { name: "虚拟模型" }).click();
  await expect(page.getByText("auto-coding")).toBeVisible();
  await expect(page.getByTestId("model-icon").first()).toBeVisible();

  const vmRow = page.getByRole("row", { name: /auto-coding/ });
  await vmRow.getByRole("button", { name: /编辑|Edit/ }).click();
  const vmDialog = page.getByRole("dialog");
  await expect(vmDialog).toBeVisible();
  await vmDialog.getByRole("combobox", { name: /第 1 个成员的模型|Model of member 1/ }).click();
  await expect(page.getByRole("listbox").getByTestId("model-icon").first()).toBeVisible();
});
