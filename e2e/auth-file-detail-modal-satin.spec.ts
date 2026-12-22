import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * AI 账号详情弹窗纯正 Satin 全 4 Tab 重构回归守卫（Item #334）：
 * 1. 字段 Tab 骨架屏：首次加载展示同构骨架屏，无裸文字「加载中...」，底栏不突兀挂出禁用「保存」；
 * 2. 身份 Tab：通透分栏无左栏大灰底、小圆点+纯文本状态、去重同名副行、砍掉「分组」列与厚灰表头、
 *    超长 user-agent 完整换行无横向截断；
 * 3. 字段 Tab：零灰卡片套娃、零重复「已启用/已禁用」胶囊、定宽紧凑下拉框（<= 360px，消灭 920px 面条条）、
 *    保留 PR #1146 ProxyPoolSelect 多行自适应零重叠；
 * 4. 模型 Tab：按 provider 分组头仅出现 1 次（消灭 15 个重复 openai 胶囊）、自动去重大小写重复模型名、
 *    3 列通透网格、局部「刷新模型」位于 Tab 右上角；
 * 5. 底栏稳定：跨 Tab 切换全局「下载 / 关闭」按钮锚定零跳动；
 * 6. 暗色主题：深丝绒石墨底色无白砖无脏灰。
 */

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const expiresAt = new Date(now + 10 * DAY).toISOString();
const checkedAt = new Date(now - 20 * 60 * 1000).toISOString();

const LONG_DESKTOP_USER_AGENT =
  "Codex Desktop/0.171.0-alpha.13.2 (Windows 10.0.26100; x86_64) Electron/35.2.0 Chrome/134.0.6998.179 Safari/537.36 (Codex Desktop; 26.804.11902)";

const desktopProfile = {
  selectable: true,
  summary: {
    provider: "codex",
    account_key: "acc-pro-20x",
    auth_subject_id: "sub-pro-20x",
    profile_key: "codex_desktop",
    profile_family: "desktop",
    enabled: true,
    primary_source: "learned",
    learned: true,
    learned_fields: 5,
    effective_fields: 5,
    source_counts: { learned: 5, preset: 0, builtin_default: 0 },
    client_product: "codex",
    client_variant: "Codex Desktop",
    version: "0.171.0",
    updated_at: "2026-12-01T06:22:26Z",
    last_seen_at: "2026-12-01T06:22:26Z",
  },
  effective: {
    provider: "codex",
    account_key: "acc-pro-20x",
    profile_key: "codex_desktop",
    enabled: true,
    fields: {
      originator: { value: "Codex Desktop", source: "learned" },
      "user-agent": { value: LONG_DESKTOP_USER_AGENT, source: "learned" },
      version: { value: "0.171.0", source: "learned" },
      "websocket-beta": { value: "responses_websockets=2026-02-06", source: "learned" },
      "x-codex-beta-features": { value: "remote_compaction_v2", source: "learned" },
    },
  },
  learned: {
    provider: "codex",
    account_key: "acc-pro-20x",
    profile_key: "codex_desktop",
    client_product: "codex",
    client_variant: "Codex Desktop",
    version: "0.171.0",
    fields: {
      originator: "Codex Desktop",
      "user-agent": LONG_DESKTOP_USER_AGENT,
      version: "0.171.0",
      "websocket-beta": "responses_websockets=2026-02-06",
      "x-codex-beta-features": "remote_compaction_v2",
    },
    observed_headers: {
      Originator: "Codex Desktop",
      "User-Agent": LONG_DESKTOP_USER_AGENT,
      "OpenAI-Beta": "responses_websockets=2026-02-06",
    },
    updated_at: "2026-12-01T06:22:26Z",
    last_seen_at: "2026-12-01T06:22:26Z",
  },
};

const tuiProfile = {
  ...desktopProfile,
  selectable: false,
  summary: {
    ...desktopProfile.summary,
    profile_key: "codex-tui",
    profile_family: "cli",
    client_product: "codex-tui",
    client_variant: "codex-tui",
    version: "0.172.0",
    last_seen_at: "2026-12-01T04:58:27Z",
  },
};

const workDesktopProfile = {
  ...desktopProfile,
  selectable: false,
  summary: {
    ...desktopProfile.summary,
    profile_key: "codex_work_desktop",
    client_product: "codex",
    client_variant: "codex_work_desktop",
    version: "0.171.0",
    last_seen_at: "2026-12-01T02:40:57Z",
  },
};

const vscodeProfile = {
  ...desktopProfile,
  selectable: true,
  summary: {
    ...desktopProfile.summary,
    profile_key: "codex_vscode",
    client_product: "codex_vscode",
    client_variant: "codex_vscode",
    version: "0.171.0",
    last_seen_at: "2026-11-30T23:34:53Z",
  },
};

const execProfile = {
  ...desktopProfile,
  selectable: true,
  summary: {
    ...desktopProfile.summary,
    profile_key: "codex_exec",
    client_product: "codex_exec",
    client_variant: "codex_exec",
    version: "0.171.0",
    last_seen_at: "2026-11-30T21:10:00Z",
  },
};

const identityDetail = {
  summary: desktopProfile.summary,
  effective: desktopProfile.effective,
  learned: desktopProfile.learned,
  preset: {},
  builtin_default: {},
  profiles: [desktopProfile, tuiProfile, workDesktopProfile, vscodeProfile, execProfile],
  policy: {
    provider: "codex",
    account_key: "acc-pro-20x",
    strategy: "active_profile",
    active_profile_key: "codex_desktop",
    revision: 2,
  },
  selected_profile_key: "codex_desktop",
  selection_reason: "active_profile",
};

const sampleModels = [
  { id: "gpt-6.2-sol", display_name: "GPT-6.2-Sol", owned_by: "openai" },
  { id: "gpt-6.2-astra", display_name: "GPT-6.2-Astra", owned_by: "openai" },
  { id: "gpt-6.1-terra", display_name: "GPT-6.1 Terra", owned_by: "openai" },
  { id: "gpt-reserve", display_name: "GPT-Reserve", owned_by: "openai" },
  { id: "gpt-6.1-sol", display_name: "GPT-6.1-Sol", owned_by: "openai" },
  { id: "gpt-6-astra", display_name: "GPT-6 Astra", owned_by: "openai" },
  { id: "gpt-6-sol", display_name: "GPT-6-Sol", owned_by: "openai" },
  { id: "gpt-6-luna", display_name: "GPT-6-Luna", owned_by: "openai" },
  { id: "gpt-5.4-codex", display_name: "GPT-5.4-Codex", owned_by: "openai" },
  { id: "gpt-5.3-codex", display_name: "GPT-5.3 Codex", owned_by: "openai" },
  { id: "gpt-5.3-codex-spark", display_name: "GPT-5.3-Codex-Spark", owned_by: "openai" },
  { id: "gpt-5.2", display_name: "GPT-5.2", owned_by: "openai" },
  { id: "gpt-5.1-codex-max", display_name: "GPT-5.1 Codex Max", owned_by: "openai" },
  { id: "gpt-5.1-codex-mini", display_name: "GPT-5.1-Codex-Mini", owned_by: "openai" },
  { id: "gpt-image-2.5-flare", display_name: "GPT Image 2.5 Flare", owned_by: "openai" },
];

const proxyEntries = [
  {
    id: "proxy-130-12-40-222-443",
    name: "新加坡 ip",
    url: "socks5://user:pass@130.12.40.222:443",
    masked_url: "socks5://130.12.40.222:443",
    description: "Codex专用出口ip",
    enabled: true,
  },
  {
    id: "proxy-204-1-126-176-443",
    name: "美西住宅ip1",
    url: "socks5://user:pass@204.1.126.176:443",
    masked_url: "socks5://204.1.126.176:443",
    description: "Codex专用出口ip",
    enabled: true,
  },
];

const authFiles = [
  {
    id: "codex-rojasteresita717@gmail.com-pro.json",
    name: "codex-rojasteresita717@gmail.com-pro.json",
    label: "rojasteresita717@gmail.com",
    type: "codex",
    provider: "codex",
    account_type: "oauth",
    auth_index: "idx-pro-20x",
    auth_subject_id: "sub-pro-20x",
    plan_type: "pro_20x",
    disabled: false,
    size: 2048,
    modified: now - DAY,
    proxy_id: "proxy-204-1-126-176-443",
    identity_fingerprint_summary: desktopProfile.summary,
    codex_image_generation_bridge: {
      enabled: true,
      model: "",
      available_models: [
        { id: "gpt-image-2" },
        { id: "gpt-image-2.5-flare", display_name: "GPT Image 2.5 Flare" },
      ],
    },
    codex_oauth_admission: {
      enabled: false,
      allowed_clients: [],
      available_allowed_clients: [
        {
          id: "claude_code",
          label: "Claude Code",
          description: "仅在同时匹配 Originator 和 User-Agent 时放行 Claude Code 插件。",
        },
      ],
    },
    codex_cli_only: false,
    codex_cli_only_allowed_clients: [],
  },
];

const statusItems = [
  {
    auth_index: "idx-pro-20x",
    auth_subject_id: "sub-pro-20x",
    provider: "codex",
    status_scope: "shared_subject",
    subject_scope: "shared",
    share_eligible: true,
    current_tenant_binding_count: 1,
    refresh_state: "success",
    health_status: "ok",
    plan_type: "pro_20x",
    subscription_expires_at: expiresAt,
    subscription_renews_at: expiresAt,
    subscription_source: "probe",
    subscription_state: "active",
    subscription_period: "monthly",
    subscription_checked_at: checkedAt,
    quotas: [
      {
        quota_key: "code_week",
        quota_label: "m_quota.code_weekly",
        percent: 46,
        reset_at: expiresAt,
        window_seconds: 604800,
        observed_at: checkedAt,
      },
    ],
    usage: {
      request_total: 12381,
      success_total: 12350,
      failure_total: 31,
      cycle_request_total: 12381,
      cycle_cost_total: 589.16,
      cycle_known: true,
      updated_at: checkedAt,
    },
    version: 5,
    upstream_checked_at: checkedAt,
    quota_observed_at: checkedAt,
    updated_at: checkedAt,
  },
];

const maybeSaveScreenshot = async (page: Page, filename: string) => {
  const dir = process.env.QA_SCREENSHOT_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, filename) });
};

const setupMockPage = async (
  page: Page,
  theme: "light" | "dark",
  options?: { holdDownload?: () => Promise<void> },
) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript((mode) => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("authFilesPage.filesViewMode.v1", JSON.stringify("cards"));
    localStorage.setItem("authFilesPage.quotaAutoRefreshMs.v1", JSON.stringify(0));
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
    localStorage.setItem("code-proxy-admin-theme", mode);
  }, theme);

  await page.route("**/v0/management/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

    if (pathname.endsWith("/ai-accounts/status")) return json({ items: statusItems });
    if (pathname.includes("/ai-accounts/status-refresh")) {
      return json({ job_id: "j", state: "completed", total: 1, completed: 1, failed: 0, results: [] });
    }
    if (pathname.endsWith("/identity-fingerprint/account")) return json(identityDetail);
    if (pathname.endsWith("/auth-files/download")) {
      if (options?.holdDownload) {
        await options.holdDownload();
      }
      return json({
        type: "codex",
        account_type: "oauth",
        label: "rojasteresita717@gmail.com",
        prefix: "",
        proxy_id: "proxy-204-1-126-176-443",
        concurrency_limit: 8,
        codex_convergence_mode: "device",
        codex_service_tier: "priority",
      });
    }
    if (pathname.endsWith("/auth-files/models")) {
      return json({ models: sampleModels, source: "upstream" });
    }
    if (pathname.endsWith("/auth-files")) return json({ files: authFiles });
    if (pathname.endsWith("/proxy-pool/check")) {
      const body = JSON.parse(request.postData() ?? "{}") as { id?: string };
      if (body.id === "proxy-204-1-126-176-443") {
        return json({
          ok: false,
          latency_ms: 456,
          message: "通过代理连接上游服务失败：EOF（请检查代理可用性、认证信息与目标连通性）",
        });
      }
      return json({ ok: true, latency_ms: 396 });
    }
    if (pathname.endsWith("/proxy-pool")) {
      return json({ items: proxyEntries, shared_items: [], sharing: { supported: false } });
    }
    if (pathname.endsWith("/content-moderation/profiles")) {
      return json({ items: [{ id: "mod-strict", name: "默认严格审核" }] });
    }
    if (pathname.endsWith("/content-moderation/channels")) {
      return json({ items: [] });
    }
    if (pathname.endsWith("/usage/auth-file-trend")) {
      return json({
        auth_index: "idx-pro-20x",
        days: 7,
        hours: 5,
        request_total: 12381,
        cycle_request_total: 12381,
        cycle_cost_total: 589.16,
        cycle_total_tokens: 48291000,
        weekly_quota_used_percent: 54,
        cycle_known: true,
        cycle_start: "2026-11-26T00:00:00Z",
        daily_usage: [
          { date: "2026-11-27", requests: 1800, cost: 82.4 },
          { date: "2026-11-28", requests: 2100, cost: 96.1 },
          { date: "2026-11-29", requests: 2600, cost: 120.5 },
          { date: "2026-11-30", requests: 3100, cost: 145.2 },
          { date: "2026-12-01", requests: 2781, cost: 144.96 },
        ],
        hourly_usage: [
          { hour: "2026-12-01 10:00", requests: 240, cost: 11.2 },
          { hour: "2026-12-01 11:00", requests: 310, cost: 14.8 },
          { hour: "2026-12-01 12:00", requests: 280, cost: 13.4 },
          { hour: "2026-12-01 13:00", requests: 350, cost: 16.9 },
          { hour: "2026-12-01 14:00", requests: 290, cost: 14.1 },
        ],
        quota_series: [],
      });
    }
    if (pathname.endsWith("/usage/entity-stats")) return json({ source: [], auth_index: [] });
    if (pathname.endsWith("/usage")) return json({ apis: {} });
    if (pathname.endsWith("/model-configs") || pathname.endsWith("/model-owner-presets")) {
      return json([]);
    }
    if (pathname.endsWith("/config")) return json({});
    if (pathname.endsWith("/update/check")) return json({ update_available: false });
    return json({ items: [] });
  });

  await page.goto("/#/access/ai-accounts");
  await expect(page.getByTestId("auth-files-cards")).toBeVisible();
};

const openAccountDetailModal = async (page: Page) => {
  const card = page.locator('[class*="group/card"]', { hasText: "rojasteresita717@gmail.com" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: /详情|Details/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(260);
  return dialog;
};

test.describe("AI 账号详情弹窗纯正 Satin 全 4 Tab 重构（Item #334）", () => {
  test("浅色模式：全 4 Tab 无大片灰块、无面条下拉、无重复胶囊与底栏零跳动", async ({ page }) => {
    await setupMockPage(page, "light");
    const dialog = await openAccountDetailModal(page);

    // 1. 顶栏 PRO 20X 为克制细描边微标（无皇冠图标）
    const planBadge = dialog.getByTestId("auth-file-plan-badge");
    await expect(planBadge).toHaveText("PRO 20X");
    await expect(planBadge).toHaveAttribute("data-plan-variant", "subtle");
    await expect(planBadge.locator('[data-icon="crown"]')).toHaveCount(0);

    // 记录「用量」Tab 时全局底栏「下载」与「关闭」按钮位置
    const footer = dialog.getByTestId("auth-file-detail-footer");
    const downloadBtn = footer.getByRole("button", { name: /下载|Download/i });
    const closeBtn = footer.getByRole("button", { name: /关闭|Close/i });
    const usageDownloadBox = await downloadBtn.boundingBox();
    const usageCloseBox = await closeBtn.boundingBox();
    expect(usageDownloadBox).not.toBeNull();
    expect(usageCloseBox).not.toBeNull();

    // 2. 身份 Tab
    await dialog.getByRole("tab", { name: /身份|Identity/i }).click();
    const identityPanel = dialog.getByTestId("auth-file-identity-fingerprint");
    const identitySummary = identityPanel.getByTestId("auth-file-identity-summary");
    const identityFields = identityPanel.getByTestId("auth-file-identity-fields");
    await expect(identityFields).toContainText(LONG_DESKTOP_USER_AGENT);
    // 砍掉「分组」列和鸡肋「共 13 条」灰胶囊
    await expect(identityFields).not.toContainText("分组");
    await expect(identityFields).not.toContainText("共 13 条");
    // 左栏三行出站概览标点一致（无多余英文冒号）
    await expect(identitySummary).not.toContainText("当前出站身份:");
    await expect(identitySummary).not.toContainText("选择原因:");
    await expect(identitySummary).toContainText("当前出站身份");
    await expect(identitySummary).toContainText("选择原因");
    // 同名档案去重：codex-tui 只显示一次，不拼 codex-tui / codex-tui
    const tuiCard = identitySummary.getByTestId("identity-profile-codex-tui");
    await expect(tuiCard).not.toContainText("codex-tui / codex-tui");
    // 右栏底部不紧贴分割线露出 2-3px 下一分组残影（「观测请求头」应完全位于首屏可视边界下方）
    const identityBottomClip = await identityFields.evaluate((el) => {
      const scroller = el.querySelector<HTMLElement>('[data-testid="auth-file-identity-kv-scroll"]');
      const observed = el.querySelector<HTMLElement>(
        '[data-testid="identity-fields-section-observed"]',
      );
      if (!scroller || !observed) return null;
      return {
        scrollerBottom: scroller.getBoundingClientRect().bottom,
        observedTop: observed.getBoundingClientRect().top,
      };
    });
    expect(identityBottomClip).not.toBeNull();
    expect(identityBottomClip?.observedTop ?? 0).toBeGreaterThanOrEqual(
      (identityBottomClip?.scrollerBottom ?? 0) - 0.5,
    );
    // 超长 user-agent 完整换行无横向截断
    const uaMetrics = await identityFields
      .locator('[data-identity-field-value="user-agent"]')
      .first()
      .evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        height: el.getBoundingClientRect().height,
      }));
    expect(uaMetrics.scrollWidth).toBeLessThanOrEqual(uaMetrics.clientWidth + 1);
    expect(uaMetrics.height).toBeGreaterThan(24);
    await page.waitForTimeout(180);
    await maybeSaveScreenshot(page, "01-identity-tab-light.png");

    // 3. 字段 Tab
    await dialog.getByRole("tab", { name: /字段|Fields/i }).click();
    const fieldsGrid = dialog.getByTestId("auth-file-fields-grid");
    await expect(fieldsGrid).toBeVisible();
    await expect(dialog).not.toContainText("加载中…");
    // 零重复「已启用 / 已禁用」状态胶囊
    await expect(fieldsGrid.getByText("已启用", { exact: true })).toHaveCount(0);
    await expect(fieldsGrid.getByText("已禁用", { exact: true })).toHaveCount(0);
    // 彻底终结 800-920px 面条下拉框：所有 combobox 宽度严格受控 <= 360px
    const selectWidths = await fieldsGrid
      .getByRole("combobox")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
    expect(selectWidths.length).toBeGreaterThanOrEqual(3);
    for (const width of selectWidths) {
      expect(width, "dropdown trigger must not stretch into a full-width noodle").toBeLessThanOrEqual(
        360,
      );
      expect(width).toBeGreaterThanOrEqual(200);
    }
    // 帮助图标统一使用精巧 `?`（不回退为 ⓘ）
    expect(await fieldsGrid.locator('[data-icon="help-circle"]').count()).toBeGreaterThanOrEqual(2);
    expect(await fieldsGrid.locator('[data-icon="info"]').count()).toBe(0);
    // 代理地址与 prefix 按 spec §9 统一使用独立的灰色「可选」标注，且右侧控件列与 prefix 输入框水平齐平无空洞
    const proxyUrlRow = fieldsGrid.getByTestId("auth-file-proxy-url-row");
    await expect(proxyUrlRow).toContainText("代理地址");
    await expect(proxyUrlRow).not.toContainText("（可选）");
    await expect(proxyUrlRow.getByText("可选", { exact: true })).toHaveCount(1);
    const prefixInputBox = await fieldsGrid.locator("#auth-file-prefix").boundingBox();
    const proxyUrlTrigger = proxyUrlRow.getByTestId("proxy-url-inline-trigger");
    await expect(proxyUrlTrigger).toBeVisible();
    const proxyUrlTriggerBox = await proxyUrlTrigger.boundingBox();
    expect(prefixInputBox).not.toBeNull();
    expect(proxyUrlTriggerBox).not.toBeNull();
    expect(
      Math.abs((proxyUrlTriggerBox?.x ?? 0) - (prefixInputBox?.x ?? 0)),
      "proxy_url right control must align horizontally with prefix input",
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs((proxyUrlTriggerBox?.width ?? 0) - (prefixInputBox?.width ?? 0)),
      "proxy_url right control must match the 21rem control column width",
    ).toBeLessThanOrEqual(1);
    // proxy_id 触发框端点摘要与右侧下拉箭头保留舒适呼吸间距，且名称不被截断
    const proxyTrigger = fieldsGrid.getByRole("combobox", { name: /proxy_id/i });
    const proxyTriggerSpacing = await proxyTrigger.evaluate((el) => {
      const svgs = Array.from(el.querySelectorAll<SVGElement>("svg"));
      const chevron = svgs[svgs.length - 1];
      const spans = Array.from(el.querySelectorAll<HTMLElement>("span"));
      const nameSpan = spans.find(
        (node) => node.children.length === 0 && node.textContent?.trim() === "美西住宅ip1",
      );
      const endpointSpan = spans.find(
        (node) => node.children.length === 0 && node.textContent?.includes("SOCKS5 ·"),
      );
      if (!chevron || !nameSpan || !endpointSpan) return null;
      const endpointPadRight = parseFloat(getComputedStyle(endpointSpan).paddingRight || "0");
      return {
        nameOverflow: nameSpan.scrollWidth - nameSpan.clientWidth,
        // pr-2 加在外层 endpointSpan 上，比较文字视觉右界到箭头左缘的间距
        gapToChevron:
          chevron.getBoundingClientRect().left -
          (endpointSpan.getBoundingClientRect().right - endpointPadRight),
      };
    });
    expect(proxyTriggerSpacing).not.toBeNull();
    expect(proxyTriggerSpacing?.nameOverflow ?? 99).toBeLessThanOrEqual(1);
    expect(proxyTriggerSpacing?.gapToChevron ?? 0).toBeGreaterThanOrEqual(10);
    await page.waitForTimeout(180);
    await maybeSaveScreenshot(page, "02-fields-tab-light.png");

    // 交互检查：点击「填写代理地址」展开结构化输入，点击「移除」平滑收起
    await proxyUrlTrigger.scrollIntoViewIfNeeded();
    await proxyUrlTrigger.click();
    await expect(proxyUrlRow.getByRole("radio", { name: "HTTP", exact: true })).toBeVisible();
    await proxyUrlRow.getByRole("button", { name: /移除|Remove/i }).click();
    await expect(proxyUrlTrigger).toBeVisible();

    // PR #1146 ProxyPoolSelect 多行自适应无裁切回归验证
    await proxyTrigger.scrollIntoViewIfNeeded();
    await proxyTrigger.click();
    const proxyListbox = page.getByRole("listbox", { name: /proxy_id/i });
    await expect(proxyListbox).toBeVisible();
    await expect(proxyListbox.getByTestId("proxy-pool-option-error")).toBeVisible();
    const proxyOptionOverflow = await proxyListbox
      .getByRole("option")
      .evaluateAll((els) =>
        els.map((el) => ({
          overflow: el.scrollHeight - el.clientHeight,
          y: el.getBoundingClientRect().y,
          bottom: el.getBoundingClientRect().bottom,
        })),
      );
    for (let i = 0; i < proxyOptionOverflow.length; i++) {
      expect(proxyOptionOverflow[i].overflow).toBeLessThanOrEqual(1);
      if (i > 0) {
        expect(proxyOptionOverflow[i].y).toBeGreaterThanOrEqual(
          proxyOptionOverflow[i - 1].bottom - 0.5,
        );
      }
    }
    await page.keyboard.press("Escape");
    await expect(proxyListbox).toBeHidden();

    // 4. 模型 Tab
    await dialog.getByRole("tab", { name: /模型|Models/i }).click();
    const modelsList = dialog.getByTestId("auth-file-models-list");
    await expect(modelsList).toBeVisible();
    // provider 只在分组头出现一次，绝不每行贴重复 openai 胶囊
    await expect(modelsList.getByText("openai", { exact: true })).toHaveCount(1);
    // 大小写重复模型名自动去重
    await expect(modelsList.getByText("GPT-6.2-Sol", { exact: true })).toHaveCount(0);
    await expect(modelsList.getByText("GPT-6.1 Terra", { exact: true })).toHaveCount(0);
    await expect(modelsList.getByText("gpt-6.2-sol", { exact: true })).toBeVisible();
    // 紧凑 3 列网格验证
    const firstThreeX = await modelsList
      .locator("button[data-model-id]")
      .evaluateAll((els) => els.slice(0, 3).map((el) => Math.round(el.getBoundingClientRect().x)));
    expect(firstThreeX[1]).toBeGreaterThan(firstThreeX[0] + 150);
    expect(firstThreeX[2]).toBeGreaterThan(firstThreeX[1] + 150);
    // 「刷新模型」位于 Tab 局部顶栏而非底栏
    await expect(footer.getByRole("button", { name: /刷新模型|Refresh models/i })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /刷新模型|Refresh models/i })).toBeVisible();
    await page.waitForTimeout(180);
    await maybeSaveScreenshot(page, "03-models-tab-light.png");

    // 5. 底栏全局按钮跨 Tab 零跳动
    const modelsDownloadBox = await downloadBtn.boundingBox();
    const modelsCloseBox = await closeBtn.boundingBox();
    expect(Math.abs((modelsDownloadBox?.x ?? 0) - (usageDownloadBox?.x ?? 0))).toBeLessThanOrEqual(
      1,
    );
    expect(Math.abs((modelsCloseBox?.x ?? 0) - (usageCloseBox?.x ?? 0))).toBeLessThanOrEqual(1);
  });

  test("浅色模式：字段 Tab 加载态展示同构骨架屏而非裸字「加载中...」", async ({ page }) => {
    let releaseDownload: (() => void) | null = null;
    const downloadGate = new Promise<void>((resolve) => {
      releaseDownload = resolve;
    });

    await setupMockPage(page, "light", { holdDownload: () => downloadGate });
    const dialog = await openAccountDetailModal(page);

    await dialog.getByRole("tab", { name: /字段|Fields/i }).click();
    const skeleton = dialog.getByTestId("auth-file-fields-loading");
    await expect(skeleton).toBeVisible();
    await expect(dialog).not.toContainText("加载中…");
    await expect(
      dialog.getByTestId("auth-file-detail-footer").getByRole("button", { name: /^保存$|^Save$/ }),
    ).toHaveCount(0);
    await page.waitForTimeout(180);
    await maybeSaveScreenshot(page, "05-fields-skeleton-light.png");

    releaseDownload?.();
    await expect(dialog.getByTestId("auth-file-fields-grid")).toBeVisible();
  });

  test("暗色模式：温润深丝绒石墨表面无白砖无脏灰", async ({ page }) => {
    await setupMockPage(page, "dark");
    const dialog = await openAccountDetailModal(page);

    await dialog.getByRole("tab", { name: /字段|Fields/i }).click();
    const fieldsGrid = dialog.getByTestId("auth-file-fields-grid");
    await expect(fieldsGrid).toBeVisible();
    const proxyUrlRow = fieldsGrid.getByTestId("auth-file-proxy-url-row");
    const proxyUrlTrigger = proxyUrlRow.getByTestId("proxy-url-inline-trigger");
    await expect(proxyUrlTrigger).toBeVisible();
    await page.waitForTimeout(220);

    // 验证暗色模式下「代理地址（可选）」行与右侧 21rem 控件齐平且完整落在可视区内（不被底部裁切）
    const darkProxyLayout = await dialog.evaluate((root) => {
      const scroller = root.querySelector<HTMLElement>('[data-testid="auth-file-detail-scroll"]');
      const row = root.querySelector<HTMLElement>('[data-testid="auth-file-proxy-url-row"]');
      const trigger = root.querySelector<HTMLElement>('[data-testid="proxy-url-inline-trigger"]');
      const prefix = root.querySelector<HTMLElement>("#auth-file-prefix");
      if (!scroller || !row || !trigger || !prefix) return null;
      const scrollerRect = scroller.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const triggerRect = trigger.getBoundingClientRect();
      const prefixRect = prefix.getBoundingClientRect();
      return {
        xDiff: Math.abs(triggerRect.x - prefixRect.x),
        widthDiff: Math.abs(triggerRect.width - prefixRect.width),
        triggerVisibleAboveBottom: scrollerRect.bottom - triggerRect.bottom,
        rowOverflowBottom: rowRect.bottom - scrollerRect.bottom,
      };
    });
    expect(darkProxyLayout).not.toBeNull();
    expect(darkProxyLayout?.xDiff ?? 99).toBeLessThanOrEqual(1);
    expect(darkProxyLayout?.widthDiff ?? 99).toBeLessThanOrEqual(1);
    expect(darkProxyLayout?.triggerVisibleAboveBottom ?? -99).toBeGreaterThanOrEqual(0);

    const surfaceRgb = await dialog.evaluate((el) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    });
    const mean = (surfaceRgb[0] + surfaceRgb[1] + surfaceRgb[2]) / 3;
    expect(mean, `dark modal surface should be deep velvet graphite (${surfaceRgb.join(",")})`).toBeLessThan(
      55,
    );

    await maybeSaveScreenshot(page, "04-account-modal-dark.png");
  });
});
