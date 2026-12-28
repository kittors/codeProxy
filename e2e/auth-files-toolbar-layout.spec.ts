import { expect, test, type Page } from "@playwright/test";

const observedAt = new Date().toISOString();

const authFiles = ["alias-a", "alias-b", "alias-c"].map((idx, i) => ({
  id: `auth-${idx}`,
  name: `account-${i}@example.com.json`,
  label: `account-${i}@example.com`,
  type: "codex",
  provider: "codex",
  account_type: "oauth",
  auth_index: idx,
  auth_subject_id: `sub-${idx}`,
  disabled: false,
  size: 1024,
  modified: 1784534400000 + i,
}));

const statusItems = authFiles.map((f) => ({
  auth_index: f.auth_index,
  auth_subject_id: f.auth_subject_id,
  provider: "codex",
  status_scope: "shared_subject",
  subject_scope: "shared",
  share_eligible: true,
  current_tenant_binding_count: 1,
  refresh_state: "success",
  health_status: "ok",
  plan_type: "pro_20x",
  subscription_expires_at: "2026-08-27T00:00:00Z",
  subscription_source: "signed_claims",
  quotas: [
    {
      quota_key: "code_week",
      quota_label: "m_quota.code_weekly",
      percent: 12,
      reset_at: "2026-08-09T06:38:11Z",
      window_seconds: 604800,
      observed_at: observedAt,
    },
  ],
  usage: {
    request_total: 30568,
    success_total: 30507,
    failure_total: 61,
    success_rate: 0.998,
    cycle_request_total: 30568,
    cycle_total_tokens: 3_900_000_000,
    cycle_known: true,
    updated_at: observedAt,
  },
  version: 4,
  upstream_checked_at: observedAt,
  quota_observed_at: observedAt,
  updated_at: observedAt,
}));

const openPage = async (page: Page) => {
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
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
  });
  await page.route("**/v0/management/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/ai-accounts/status")) return json({ items: statusItems });
    if (path.includes("/ai-accounts/status-refresh"))
      return json({
        job_id: "j",
        state: "completed",
        total: 0,
        completed: 0,
        failed: 0,
        results: [],
      });
    if (path.endsWith("/auth-files")) return json({ files: authFiles });
    if (path.endsWith("/usage/entity-stats")) return json({ source: [], auth_index: [] });
    if (path.endsWith("/usage/auth-file-trend")) return json({ points: [] });
    if (path.endsWith("/config")) return json({ config: {} });
    if (path.endsWith("/update/check")) return json({ has_update: false });
    return json({ items: [] });
  });
  await page.goto("/#/access/ai-accounts");
  await expect(page.getByTestId("auth-files-cards")).toBeVisible();
};

/** 筛选条（搜索、「筛选」、条件标签、视图设置）和卡片区的位置。 */
const layoutOf = (page: Page) =>
  page.evaluate(() => {
    const box = (node: Element | null) => node?.getBoundingClientRect();
    const bar = box(document.querySelector('[role="search"]'))!;
    const cards = box(document.querySelector('[data-testid="auth-files-cards"]'))!;
    // 滚动区四周给卡片投影留了内边距，卡片真正排到哪儿要扣掉它。
    const grid = document.querySelector('[data-testid="auth-files-cards"] section')!.parentElement!;
    const gridRight = box(grid)!.right - Number.parseFloat(getComputedStyle(grid).paddingRight);
    return {
      barHeight: Math.round(bar.height),
      barRight: Math.round(bar.right),
      cardsTop: Math.round(cards.top),
      cardsRight: Math.round(gridRight),
    };
  });

// 工具栏以前是筛选一行、按钮一行，两行右边对不齐。现在只有一行，和卡片区同宽。
for (const width of [1280, 1440, 1920, 2560]) {
  test(`the filter bar is one row, flush with the cards, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openPage(page);

    const layout = await layoutOf(page);
    expect(layout.barHeight).toBeLessThanOrEqual(36);
    expect(Math.abs(layout.barRight - layout.cardsRight)).toBeLessThanOrEqual(1);
  });
}

// 选中文件、加上条件时，工具栏不能长高把卡片往下推。
test("selecting files and picking a filter leave the cards where they are", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await openPage(page);
  const before = await layoutOf(page);

  const firstCard = page.getByTestId("auth-files-cards").locator("section").first();
  await firstCard.hover();
  await firstCard.getByRole("checkbox").first().check();
  await expect(page.getByText(/已选/)).toBeVisible();
  expect(await layoutOf(page)).toEqual(before);

  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await page.getByRole("option").nth(1).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("search").getByRole("listitem")).toHaveCount(1);
  const after = await layoutOf(page);
  expect(after.barHeight).toBe(before.barHeight);
  expect(after.cardsTop).toBe(before.cardsTop);
});
