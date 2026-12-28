import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * 控件表面状态回归：禁用态必须仍有可见填充，鼠标点击不得把触发器刷成白底加描边。
 *
 * 两个问题都出在共享的 controlSurface / selectTriggerDisabled 上，所以只要选一个
 * 同时挂着「禁用 Select」和「可交互 Select」的页面即可覆盖全部下拉控件。
 */

const observedAt = new Date().toISOString();
const futureExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
const futureReset = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

// 3 个同状态（全部启用）的账号：让「状态」筛选只剩一个选项，从而触发 Select 的禁用态。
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
  subscription_expires_at: futureExpiry,
  subscription_source: "signed_claims",
  quotas: [
    {
      quota_key: "code_week",
      quota_label: "m_quota.code_weekly",
      percent: 12,
      reset_at: futureReset,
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

const signIn = (page: Page) =>
  page.addInitScript(() => {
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

/** 告警页：没有设置库时整页只读，「消息语言」是一个禁用的下拉框。 */
const openAlerts = async (page: Page, persistent: boolean) => {
  await signIn(page);
  await page.route("**/v0/management/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/config")) return json({ config: {}, capabilities: { alerts: true } });
    if (path.endsWith("/alerts/settings")) {
      return json({
        enabled: true,
        language: "zh-CN",
        cooldown_minutes: 360,
        channels: [],
        rules: {},
        updated_at: "2026-11-01T08:00:00Z",
        persistent,
        limits: { max_channels: 8 },
      });
    }
    return json({ items: [] });
  });
  await page.goto("/#/system/alerts");
  const language = page.getByRole("combobox", { name: "消息语言" });
  await expect(language).toBeVisible();
  return language;
};

const openPage = async (page: Page) => {
  await signIn(page);
  await page.route("**/v0/management/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/ai-accounts/status")) return json({ items: statusItems });
    if (path.includes("/ai-accounts/status-refresh")) {
      return json({
        job_id: "j",
        state: "completed",
        total: 0,
        completed: 0,
        failed: 0,
        results: [],
      });
    }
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

/**
 * Tailwind v4 输出的是 `oklab(...)`，直接正则取数会拿到 0-1 的分量而不是 sRGB 通道。
 * 借页面内的 canvas 走一遍浏览器自己的颜色解析，再把控件底色合成到白色面板上——
 * 这里要判的本来就是「叠在白卡片上还看不看得见」，所以必须比较合成后的结果。
 */
const compositedOnWhite = async (locator: Locator): Promise<[number, number, number]> =>
  locator.evaluate((el) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = getComputedStyle(el).backgroundColor;
    ctx.globalAlpha = Number(getComputedStyle(el).opacity);
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b] as [number, number, number];
  });

test.describe("下拉控件表面状态", () => {
  test("禁用的 Select 仍保留可见填充，不会退化成白底", async ({ page }) => {
    const locked = await openAlerts(page, false);
    await expect(locked).toBeDisabled();
    const disabledFill = await compositedOnWhite(locked);

    await page.unrouteAll();
    const usable = await openAlerts(page, true);
    await page.reload();
    await expect(usable).toBeEnabled();
    const enabledFill = await compositedOnWhite(usable);
    const mean = (fill: [number, number, number]) => (fill[0] + fill[1] + fill[2]) / 3;

    // 禁用态叠在白面板上必须仍然可辨（旧实现是 bg-white/70 + opacity-70，合成后就是纯白，控件消失）。
    expect(mean(disabledFill)).toBeLessThan(252);
    // 而且不该比可用态更浅——否则「不可用」读起来反而像「这里是空的」。
    expect(mean(disabledFill)).toBeLessThanOrEqual(mean(enabledFill) + 1);
  });

  test("鼠标点击 Select 不会把触发器刷成白底加描边", async ({ page }) => {
    const select = await openAlerts(page, true);
    await expect(select).toBeEnabled();
    const idleFill = await compositedOnWhite(select);

    await select.click();
    await expect(page.getByRole("listbox")).toBeVisible();

    // 展开态只允许比静止态更深（hover/open 同色），一旦变亮就是用户看到的「闪一下白」。
    const openFill = await compositedOnWhite(select);
    expect(Math.max(...openFill)).toBeLessThanOrEqual(Math.max(...idleFill));

    // 焦点仍在按钮上，但鼠标交互不该留下键盘聚焦光晕。Satin 触发器使用 1px 内部实线边框，
    // 鼠标展开态不应有外扩聚焦光环。
    const surfaceStyle = await select.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { borderWidth: cs.borderTopWidth, boxShadow: cs.boxShadow };
    });
    expect(surfaceStyle.borderWidth).toBe("1px");
    expect(surfaceStyle.boxShadow).not.toMatch(/0px 0px 0px [2-9]px/);

    await page.keyboard.press("Escape");
    const closedFill = await compositedOnWhite(select);
    expect(Math.max(...closedFill)).toBeLessThanOrEqual(Math.max(...idleFill));
  });

  test("筛选面板的选项：图标、计数和勾各占一小格，标签不被提前截断", async ({ page }) => {
    await openPage(page);

    await page.getByRole("button", { name: "筛选", exact: true }).click();
    const listbox = page.getByRole("listbox", { name: "文件分组" });
    await expect(listbox).toBeVisible();

    const codexOption = listbox.getByRole("option", { name: /codex/i });
    await expect(codexOption).toBeVisible();
    const layout = await codexOption.evaluate((option) => {
      const [iconEl, labelEl, trailingEl, checkEl] = Array.from(option.children) as HTMLElement[];
      const iconRect = iconEl?.getBoundingClientRect();
      const labelRect = labelEl?.getBoundingClientRect();
      const trailingRect = trailingEl?.getBoundingClientRect();
      const checkRect = checkEl?.getBoundingClientRect();
      return {
        slots: option.childElementCount,
        iconWidth: iconRect?.width ?? 0,
        labelWidth: labelRect?.width ?? 0,
        trailingWidth: trailingRect?.width ?? 0,
        checkWidth: checkRect?.width ?? 0,
        iconToLabelGap: iconRect && labelRect ? labelRect.left - iconRect.right : 0,
        labelTruncated: labelEl ? labelEl.scrollWidth > labelEl.clientWidth : false,
      };
    });
    expect(layout.slots).toBe(4);
    expect(layout.iconWidth).toBeLessThanOrEqual(24);
    expect(layout.trailingWidth).toBeLessThanOrEqual(48);
    expect(layout.checkWidth).toBeLessThanOrEqual(24);
    expect(layout.iconToLabelGap).toBeLessThanOrEqual(16);
    expect(layout.labelWidth).toBeGreaterThanOrEqual(140);
    expect(layout.labelTruncated).toBe(false);
  });
});
