import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

test.use({ headless: true });

const SCREENSHOT_DIR = process.env.ITEM_318_SCREENSHOT_DIR || "";

const maybeSaveScreenshot = async (page: Page, filename: string) => {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SCREENSHOT_DIR, filename), fullPage: false });
};

const setAuthed = async (page: Page) => {
  await page.addInitScript(() => {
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
    localStorage.setItem("authFilesPage.cardColumns.v1", JSON.stringify(3));
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
    sessionStorage.clear();
  });
};

const observedAt = new Date().toISOString();

const mockAuthFiles = [
  {
    id: "auth-proxy-err",
    name: "codex-hk-proxy@example.com.json",
    label: "codex-hk-proxy@example.com",
    type: "codex",
    provider: "codex",
    account_type: "oauth",
    auth_index: "idx-proxy-err",
    auth_subject_id: "sub-proxy-err",
    disabled: false,
    size: 1024,
    modified: 1784534400001,
  },
  {
    id: "auth-401",
    name: "claude-expired@example.com.json",
    label: "claude-expired@example.com",
    type: "claude",
    provider: "claude",
    account_type: "oauth",
    auth_index: "idx-401",
    auth_subject_id: "sub-401",
    disabled: false,
    size: 1024,
    modified: 1784534400002,
  },
  {
    id: "auth-429",
    name: "codex-limited@example.com.json",
    label: "codex-limited@example.com",
    type: "codex",
    provider: "codex",
    account_type: "oauth",
    auth_index: "idx-429",
    auth_subject_id: "sub-429",
    disabled: false,
    size: 1024,
    modified: 1784534400003,
  },
];

const mockStatusItems = [
  {
    auth_index: "idx-proxy-err",
    auth_subject_id: "sub-proxy-err",
    provider: "codex",
    refresh_state: "error",
    health_status: "error",
    plan_type: "pro_20x",
    error_code: "proxy_auth_failed",
    error_summary: "出站代理 HK-Res-01（proxy-hk）认证失败：用户名或密码被代理拒绝",
    error_message: "出站代理 HK-Res-01（proxy-hk）认证失败：用户名或密码被代理拒绝",
    error_detail: "socks5://alice:SuperSecret99@203.0.113.9:1080: username/password authentication failed",
    quotas: [
      {
        quota_key: "code_5h",
        quota_label: "m_quota.code_5h",
        percent: 42,
        reset_at: "2026-12-08T06:00:00Z",
        window_seconds: 18000,
        observed_at: observedAt,
      },
    ],
    usage: {
      request_total: 120,
      success_total: 112,
      failure_total: 8,
      success_rate: 0.933,
      cycle_request_total: 120,
      cycle_known: true,
      updated_at: observedAt,
    },
    version: 3,
    upstream_checked_at: observedAt,
    quota_observed_at: observedAt,
    updated_at: observedAt,
  },
  {
    auth_index: "idx-401",
    auth_subject_id: "sub-401",
    provider: "claude",
    refresh_state: "error",
    health_status: "error",
    plan_type: "max_5x",
    error_code: "upstream_unauthorized",
    error_summary: "上游返回 401：账号凭据已失效，请重新授权",
    error_message: "upstream HTTP 401",
    quotas: [],
    version: 3,
    upstream_checked_at: observedAt,
    updated_at: observedAt,
  },
  {
    auth_index: "idx-429",
    auth_subject_id: "sub-429",
    provider: "codex",
    refresh_state: "error",
    health_status: "error",
    plan_type: "plus",
    error_code: "upstream_rate_limited",
    error_summary: "上游返回 429：触发限流或额度耗尽",
    error_message: "upstream HTTP 429",
    quotas: [],
    version: 3,
    upstream_checked_at: observedAt,
    updated_at: observedAt,
  },
];

const mockProxies = [
  {
    id: "proxy-hk",
    name: "HK-Res-01",
    url: "socks5://alice:SuperSecret99@203.0.113.9:1080",
    masked_url: "socks5://203.0.113.9:1080",
    enabled: true,
    description: "Codex 香港住宅代理",
  },
  {
    id: "proxy-us",
    name: "US-Edge-02",
    url: "http://198.51.100.12:8080",
    masked_url: "http://198.51.100.12:8080",
    enabled: true,
    description: "Claude 美国备用代理",
  },
  {
    id: "proxy-jp",
    name: "JP-Relay-03",
    url: "socks5h://192.0.2.33:1080",
    masked_url: "socks5h://192.0.2.33:1080",
    enabled: true,
    description: "Gemini 东京节点",
  },
];

const routeMocks = async (page: Page) => {
  await page.route("**/v0/management/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

    if (path.endsWith("/ai-accounts/status")) return json({ items: mockStatusItems });
    if (path.includes("/ai-accounts/status-refresh")) {
      return json({ job_id: "j-1", state: "completed", total: 0, completed: 0, failed: 0, results: [] });
    }
    if (path.endsWith("/auth-files")) return json({ files: mockAuthFiles });
    if (path.endsWith("/auth-files/download")) {
      return json({
        type: "codex",
        email: "codex-hk-proxy@example.com",
        proxy_id: "proxy-hk",
      });
    }
    if (path.endsWith("/auth-files/models")) return json({ models: [] });
    if (path.endsWith("/usage/entity-stats")) return json({ source: [], auth_index: [] });
    if (path.endsWith("/usage/auth-file-trend")) return json({ points: [] });
    if (path.endsWith("/config")) return json({ config: {} });
    if (path.endsWith("/model-configs")) return json({ items: [] });
    if (path.endsWith("/model-owner-presets")) return json({ items: [] });
    if (path.endsWith("/proxy-pool/egress-status")) {
      return json({ supported: true, enabled: true, items: [] });
    }
    if (path.endsWith("/proxy-pool/check") && req.method() === "POST") {
      const payload = req.postDataJSON() as { id?: string } | null;
      if (payload?.id === "proxy-hk") {
        return json({
          ok: false,
          code: "proxy_auth_failed",
          status_code: 407,
          latency_ms: 48,
          error_summary: "出站代理 HK-Res-01 认证被拒（HTTP 407）",
          error_detail: "socks5://alice:SuperSecret99@203.0.113.9:1080: username/password authentication failed",
          suggestion: "请核对代理用户名和密码后保存并重新探测",
          message: "出站代理 HK-Res-01 认证被拒（HTTP 407）",
        });
      }
      if (payload?.id === "proxy-us") {
        return json({
          ok: false,
          code: "proxy_connection_refused",
          status_code: 0,
          latency_ms: 14,
          error_summary: "出站代理 US-Edge-02 端口拒绝连接",
          error_detail: "dial tcp 198.51.100.12:8080: connect: connection refused",
          message: "出站代理 US-Edge-02 端口拒绝连接",
        });
      }
      return json({
        ok: false,
        code: "proxy_breaker_open",
        status_code: 503,
        latency_ms: 2,
        error_summary: "出站代理 JP-Relay-03 连续失败已触发熔断",
        error_detail: "egress circuit breaker open",
        message: "出站代理 JP-Relay-03 连续失败已触发熔断",
      });
    }
    if (path.endsWith("/proxy-pool")) return json({ items: mockProxies });
    if (path.endsWith("/update/check")) return json({ has_update: false });
    return json({});
  });
};

test.describe("structured actionable errors across AI accounts, proxies, and URL forms", () => {
  test("AI accounts cards and detail modal show categorized actionable errors without leaking credentials", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setAuthed(page);
    await routeMocks(page);

    await page.goto("/#/access/ai-accounts");
    await expect(page.getByTestId("auth-files-cards")).toBeVisible();
    await expect(page.getByText("代理认证失败")).toBeVisible();
    await expect(page.getByText("授权失效 401")).toBeVisible();
    await expect(page.getByText("触发限流 429")).toBeVisible();
    await expect(page.getByText("upstream status probe failed")).toHaveCount(0);

    // 打开带代理认证失败的账号详情弹窗，验证结构化错误诊断条及凭据脱敏
    const proxyCard = page
      .getByTestId("auth-files-cards")
      .locator("section")
      .filter({ hasText: "codex-hk-proxy@example.com" });
    await proxyCard.getByRole("button", { name: /详情|查看/i }).click();
    const alert = page.getByTestId("auth-file-detail-status-alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("代理认证失败");
    await expect(alert).toContainText("HK-Res-01");
    await expect(alert).toContainText("排查建议");
    await expect(alert).toContainText("socks5://***@203.0.113.9:1080");
    await expect(alert).not.toContainText("SuperSecret99");

    await maybeSaveScreenshot(page, "01-ai-accounts-structured-errors.png");
  });

  test("proxy pool probe shows precise category badges and actionable tooltip details", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setAuthed(page);
    await routeMocks(page);

    await page.goto("/#/models/proxies");
    await expect(page.getByText("HK-Res-01")).toBeVisible();

    const authBadge = page.locator('[data-error-code="proxy_auth_failed"]');
    const refusedBadge = page.locator('[data-error-code="proxy_connection_refused"]');
    const breakerBadge = page.locator('[data-error-code="proxy_breaker_open"]');
    await expect(authBadge).toHaveText("代理认证失败");
    await expect(refusedBadge).toHaveText("代理拒绝连接");
    await expect(breakerBadge).toHaveText("代理已熔断");
    await expect(page.getByText("探测失败")).toHaveCount(0);

    await authBadge.hover();
    const tooltip = page.getByRole("tooltip").last();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("HK-Res-01");
    await expect(tooltip).toContainText("排查建议");
    await expect(tooltip).toContainText("socks5://***@203.0.113.9:1080");
    await expect(tooltip).not.toContainText("SuperSecret99");
    // 等待 HoverTooltip 淡入过渡结束，确保截图实底清晰
    await page.waitForTimeout(300);

    await maybeSaveScreenshot(page, "02-proxies-probe-structured-errors.png");
  });

  test("proxy URL form shows precise validation reason instead of generic bad url", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setAuthed(page);
    await routeMocks(page);

    await page.goto("/#/models/proxies");
    await expect(page.getByRole("button", { name: "添加代理" })).toBeVisible();
    await page.getByRole("button", { name: "添加代理" }).click();

    const dialog = page.getByRole("dialog", { name: "添加代理" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "粘贴完整地址" }).click();

    const pasteInput = dialog.getByRole("textbox", { name: "粘贴代理地址" });
    await pasteInput.fill("socks5://203.0.113.7:99999");
    await pasteInput.press("Enter");
    const alert = dialog.getByRole("alert");
    await expect(alert).toContainText("1–65535");
    await expect(alert).not.toContainText("bad url");

    await maybeSaveScreenshot(page, "03-url-form-precise-validation.png");
  });
});
