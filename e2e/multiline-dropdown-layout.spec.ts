import fs from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * 多行富内容下拉菜单几何回归守卫（Item #319）：
 * 1. 复现 AI 账号编辑弹窗 → 「字段」Tab → `proxy_id（代理池）` 展开态（含单行「不绑定代理池」、
 *    多条 2 行正常代理项、以及 3 行含红色探测失败说明的选中项）；
 * 2. 硬断言：每一项 `scrollHeight <= clientHeight`（零垂直裁切）、相邻选项 `boundingBox` 零垂直重叠、
 *    最后一项红色探测失败说明完整可见且未被列表容器裁切；
 * 3. 单行防回归硬断言：普通单行选项（如「不绑定代理池」、工具栏「自动刷新」、顶栏语言菜单）高度仍紧凑保持 ~32px；
 * 4. 暗色主题下同样零叠字、零裁切、深色丝绒面板无白砖。
 */

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const expiresAt = new Date(now + 10 * DAY).toISOString();
const checkedAt = new Date(now - 30 * 60 * 1000).toISOString();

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
    id: "proxy-162-141-102-60-443",
    name: "美西住宅ip2",
    url: "http://user:pass@162.141.102.60:443",
    masked_url: "http://162.141.102.60:443",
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

const proxyCheckResults: Record<string, { ok: boolean; latency_ms: number; message?: string }> = {
  "proxy-130-12-40-222-443": { ok: true, latency_ms: 396 },
  "proxy-162-141-102-60-443": { ok: true, latency_ms: 1256 },
  "proxy-204-1-126-176-443": {
    ok: false,
    latency_ms: 456,
    message: "通过代理连接上游服务失败：EOF（请检查代理可用性、认证信息与目标连通性）",
  },
};

const authFiles = [
  {
    id: "codex-rojasteresita717@gmail.com-pro.json",
    name: "codex-rojasteresita717@gmail.com-pro.json",
    label: "rojasteresita717@gmail.com",
    type: "codex",
    provider: "codex",
    account_type: "oauth",
    auth_index: "idx-pro-1",
    auth_subject_id: "sub-pro-1",
    disabled: false,
    size: 2048,
    modified: now - DAY,
    proxy_id: "proxy-204-1-126-176-443",
  },
];

const statusItems = [
  {
    auth_index: "idx-pro-1",
    auth_subject_id: "sub-pro-1",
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
        percent: 54,
        reset_at: expiresAt,
        window_seconds: 604800,
        observed_at: checkedAt,
      },
    ],
    usage: {
      request_total: 12310,
      success_total: 12280,
      failure_total: 30,
      cycle_request_total: 12310,
      cycle_cost_total: 587.37,
      cycle_known: true,
      updated_at: checkedAt,
    },
    version: 4,
    upstream_checked_at: checkedAt,
    quota_observed_at: checkedAt,
    updated_at: checkedAt,
  },
];

const openAiAccounts = async (page: Page, theme: "light" | "dark") => {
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
    if (pathname.endsWith("/auth-files/download")) {
      return json({
        type: "codex",
        account_type: "oauth",
        label: "rojasteresita717@gmail.com",
        proxy_id: "proxy-204-1-126-176-443",
        max_concurrency: 5,
      });
    }
    if (pathname.endsWith("/auth-files/models")) return json({ models: [] });
    if (pathname.endsWith("/auth-files")) return json({ files: authFiles });
    if (pathname.endsWith("/proxy-pool/check")) {
      const body = JSON.parse(request.postData() ?? "{}") as { id?: string };
      const reply = body.id ? proxyCheckResults[body.id] : undefined;
      return json(reply ?? { ok: true, latency_ms: 100 });
    }
    if (pathname.endsWith("/proxy-pool")) {
      return json({ items: proxyEntries, shared_items: [], sharing: { supported: false } });
    }
    if (pathname.endsWith("/model-configs") || pathname.endsWith("/model-owner-presets")) {
      return json([]);
    }
    if (pathname.endsWith("/usage/entity-stats")) return json({ source: [], auth_index: [] });
    if (pathname.endsWith("/usage/auth-file-trend")) {
      return json({
        auth_index: "idx-pro-1",
        days: 7,
        hours: 5,
        request_total: 0,
        cycle_request_total: 0,
        cycle_cost_total: 0,
        weekly_quota_used_percent: null,
        cycle_start: "",
        daily_usage: [],
        hourly_usage: [],
        quota_series: [],
      });
    }
    if (pathname.endsWith("/usage")) return json({ apis: {} });
    if (pathname.endsWith("/config")) return json({});
    if (pathname.endsWith("/update/check")) return json({ update_available: false });
    return json({ items: [] });
  });

  await page.goto("/#/access/ai-accounts");
  await expect(page.getByTestId("auth-files-cards")).toBeVisible();
};

const openProxyPoolDropdownInModal = async (page: Page) => {
  const card = page.locator('[class*="group/card"]', { hasText: "rojasteresita717@gmail.com" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: /Details|详情/i }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: /Fields|字段/i }).click();

  const proxyTrigger = dialog.getByRole("combobox", { name: /proxy_id/i });
  await expect(proxyTrigger).toBeVisible();
  await proxyTrigger.scrollIntoViewIfNeeded();
  await proxyTrigger.click();

  const listbox = page.getByRole("listbox", { name: /proxy_id/i });
  await expect(listbox).toBeVisible();

  // Wait for async proxy checks to populate the red error line on the failed proxy.
  const errorLine = listbox.getByTestId("proxy-pool-option-error");
  await expect(errorLine).toBeVisible();
  await expect(errorLine).toContainText("通过代理连接上游服务失败");
  // Let the Satin open transition settle so bounding boxes reflect resting geometry.
  await page.waitForTimeout(260);
  return { dialog, listbox, errorLine };
};

const assertMultilineDropdownGeometry = async (listbox: Locator, errorLine: Locator) => {
  const options = listbox.getByRole("option");
  await expect(options).toHaveCount(4);

  const metrics = await listbox.evaluate((panel) => {
    const scroller = panel.firstElementChild as HTMLElement;
    const scrollerRect = scroller.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const items = Array.from(panel.querySelectorAll<HTMLElement>('[role="option"]')).map((el) => {
      const rect = el.getBoundingClientRect();
      const multiline = Boolean(el.querySelector("[data-option-multiline]"));
      const checkEl = el.querySelector<HTMLElement>(".sn-option-check");
      const checkRect = checkEl ? checkEl.getBoundingClientRect() : null;
      return {
        text: (el.textContent ?? "").trim(),
        multiline,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        y: rect.y,
        height: rect.height,
        bottom: rect.bottom,
        checkTopOffset: checkRect ? checkRect.top - rect.top : null,
      };
    });
    const bg = getComputedStyle(panel).backgroundColor;
    return {
      panelRect: {
        top: panelRect.top,
        bottom: panelRect.bottom,
        left: panelRect.left,
        right: panelRect.right,
      },
      scrollerRect: {
        top: scrollerRect.top,
        bottom: scrollerRect.bottom,
        scrollHeight: scroller.scrollHeight,
        clientHeight: scroller.clientHeight,
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      panelBg: bg,
      items,
    };
  });

  // 1) Panel stays completely inside viewport.
  expect(metrics.panelRect.top).toBeGreaterThanOrEqual(0);
  expect(metrics.panelRect.bottom).toBeLessThanOrEqual(metrics.viewport.height);

  // 2) Single-line "不绑定代理池" stays compact at ~32px.
  const noneItem = metrics.items[0];
  expect(noneItem.multiline).toBe(false);
  expect(noneItem.height).toBeGreaterThanOrEqual(30);
  expect(noneItem.height).toBeLessThanOrEqual(34);

  // 3) Every option has zero vertical clipping (scrollHeight <= clientHeight) and zero overlap.
  for (let i = 0; i < metrics.items.length; i++) {
    const cur = metrics.items[i];
    expect(cur.scrollHeight, `option ${i} vertical clipping`).toBeLessThanOrEqual(
      cur.clientHeight + 1,
    );
    if (cur.multiline) {
      expect(cur.height, `multiline option ${i} should expand past single-line 32px`).toBeGreaterThan(
        44,
      );
    }
    if (i > 0) {
      const prev = metrics.items[i - 1];
      expect(cur.y, `option ${i} overlaps option ${i - 1}`).toBeGreaterThanOrEqual(
        prev.y + prev.height - 0.5,
      );
    }
  }

  // 4) Selected 3-line option (index 3) is taller than 2-line options and aligns checkmark to first row.
  const twoLineItem = metrics.items[1];
  const failedItem = metrics.items[3];
  expect(failedItem.height).toBeGreaterThan(twoLineItem.height + 12);
  expect(failedItem.checkTopOffset).not.toBeNull();
  expect(failedItem.checkTopOffset ?? 999).toBeLessThan(20);

  // 5) The red error explanation on the last item is completely visible and unclipped.
  const errorMetrics = await errorLine.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return {
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      height: rect.height,
      top: rect.top,
      bottom: rect.bottom,
      color: getComputedStyle(el).color,
    };
  });
  expect(errorMetrics.scrollHeight).toBeLessThanOrEqual(errorMetrics.clientHeight + 1);
  expect(errorMetrics.height).toBeGreaterThanOrEqual(14);
  expect(errorMetrics.bottom).toBeLessThanOrEqual(metrics.scrollerRect.bottom + 1);
  expect(errorMetrics.bottom).toBeLessThanOrEqual(metrics.viewport.height);

  return { metrics, errorMetrics };
};

const maybeSaveScreenshot = async (page: Page, filename: string) => {
  const dir = process.env.QA_SCREENSHOT_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, filename) });
};

test.describe("多行富内容下拉菜单几何与单行防回归", () => {
  test("浅色模式：ProxyPoolSelect 零重叠零裁切，普通单行菜单稳守 32px", async ({ page }) => {
    await openAiAccounts(page, "light");

    // Single-line regression check on toolbar Select ("自动刷新") before opening modal.
    const refreshTrigger = page.getByRole("combobox", { name: "自动刷新" });
    await refreshTrigger.click();
    const refreshList = page.getByRole("listbox", { name: "自动刷新" });
    await expect(refreshList).toBeVisible();
    const singleLineHeights = await refreshList
      .getByRole("option")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(singleLineHeights.length).toBeGreaterThan(1);
    for (const h of singleLineHeights) {
      expect(h).toBeGreaterThanOrEqual(30);
      expect(h).toBeLessThanOrEqual(34);
    }
    await page.keyboard.press("Escape");
    await expect(refreshList).toBeHidden();

    // Single-line regression check on topbar LanguageSelector (.sn-menu .sn-item without Select wrapper).
    const langTrigger = page.getByRole("button", { name: /^语言$|^Language$/i });
    await langTrigger.click();
    const langList = page.getByRole("listbox", { name: /^语言$|^Language$/i });
    await expect(langList).toBeVisible();
    const langHeights = await langList
      .getByRole("option")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(langHeights.length).toBeGreaterThan(1);
    for (const h of langHeights) {
      expect(h).toBeGreaterThanOrEqual(30);
      expect(h).toBeLessThanOrEqual(34);
    }
    await page.keyboard.press("Escape");
    await expect(langList).toBeHidden();

    // Multiline ProxyPoolSelect inside AuthFileDetailModal.
    const { listbox, errorLine } = await openProxyPoolDropdownInModal(page);
    await assertMultilineDropdownGeometry(listbox, errorLine);
    await maybeSaveScreenshot(page, "01-proxy-pool-select-modal-light.png");
  });

  test("暗色模式：ProxyPoolSelect 零重叠零裁切、深色丝绒面板无白砖", async ({ page }) => {
    await openAiAccounts(page, "dark");

    const { listbox, errorLine } = await openProxyPoolDropdownInModal(page);
    const { metrics } = await assertMultilineDropdownGeometry(listbox, errorLine);

    // Verify dark surface has no white-brick background.
    const rgb = await listbox.evaluate((el) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    });
    const mean = (rgb[0] + rgb[1] + rgb[2]) / 3;
    expect(mean, `dark menu background should stay dark velvet (${metrics.panelBg})`).toBeLessThan(
      70,
    );

    await maybeSaveScreenshot(page, "02-proxy-pool-select-dark-or-multiline.png");
  });

  test("超长报错文案自动多行折行且列表滚动到底后最后一项零裁切", async ({ page }) => {
    await openAiAccounts(page, "light");

    const longFailure =
      "通过代理连接上游服务失败：dial tcp 204.1.126.176:443: i/o timeout；同时 TLS 握手在 10s 超时后中断，请核对代理端口、认证信息与上游出口连通性";
    await page.route("**/v0/management/proxy-pool/check", async (route) => {
      const body = JSON.parse(route.request().postData() ?? "{}") as { id?: string };
      const reply =
        body.id === "proxy-204-1-126-176-443"
          ? { ok: false, latency_ms: 10012, message: longFailure }
          : (proxyCheckResults[body.id ?? ""] ?? { ok: true, latency_ms: 210 });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(reply),
      });
    });
    await page.route("**/v0/management/proxy-pool", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            ...proxyEntries.slice(0, 2),
            {
              id: "proxy-jp-1",
              name: "东京原生ip",
              url: "socks5://user:pass@45.77.10.22:443",
              masked_url: "socks5://45.77.10.22:443",
              description: "Tokyo 备用线路",
              enabled: true,
            },
            {
              id: "proxy-uk-1",
              name: "伦敦住宅ip",
              url: "http://user:pass@51.15.88.12:8080",
              masked_url: "http://51.15.88.12:8080",
              description: "UK 专用出口",
              enabled: true,
            },
            proxyEntries[2],
          ],
          shared_items: [],
          sharing: { supported: false },
        }),
      });
    });

    await page.reload();
    await expect(page.getByTestId("auth-files-cards")).toBeVisible();

    const { listbox, errorLine } = await openProxyPoolDropdownInModal(page);
    await expect(listbox.getByRole("option")).toHaveCount(6);
    await expect(errorLine).toContainText("TLS 握手");

    // Scroll list to bottom and verify every option has zero overlap/clipping and wrapped error fits completely.
    const result = await listbox.evaluate((panel) => {
      const scroller = panel.firstElementChild as HTMLElement;
      scroller.scrollTop = scroller.scrollHeight;
      const scrollerRect = scroller.getBoundingClientRect();
      const items = Array.from(panel.querySelectorAll<HTMLElement>('[role="option"]')).map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          y: rect.y,
          height: rect.height,
        };
      });
      const err = panel.querySelector<HTMLElement>('[data-testid="proxy-pool-option-error"]');
      const errRect = err ? err.getBoundingClientRect() : null;
      return {
        scrollable: scroller.scrollHeight > scroller.clientHeight,
        scrollerBottom: scrollerRect.bottom,
        viewportHeight: window.innerHeight,
        items,
        errScrollHeight: err?.scrollHeight ?? 0,
        errClientHeight: err?.clientHeight ?? 0,
        errHeight: errRect?.height ?? 0,
        errBottom: errRect?.bottom ?? 0,
      };
    });

    expect(result.scrollable).toBe(true);
    for (let i = 0; i < result.items.length; i++) {
      expect(result.items[i].scrollHeight).toBeLessThanOrEqual(result.items[i].clientHeight + 1);
      if (i > 0) {
        const prev = result.items[i - 1];
        expect(result.items[i].y).toBeGreaterThanOrEqual(prev.y + prev.height - 0.5);
      }
    }
    // Wrapped multi-line red error (> 1 line) stays completely unclipped inside the scroll container.
    expect(result.errHeight).toBeGreaterThanOrEqual(28);
    expect(result.errScrollHeight).toBeLessThanOrEqual(result.errClientHeight + 1);
    expect(result.errBottom).toBeLessThanOrEqual(result.scrollerBottom + 1);
    expect(result.errBottom).toBeLessThanOrEqual(result.viewportHeight);
  });
});
