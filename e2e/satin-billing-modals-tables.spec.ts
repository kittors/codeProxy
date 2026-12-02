import { expect, test, type Page } from "@playwright/test";

const SCREENSHOT_DIR = process.env.SATIN_AUDIT_SCREENSHOT_DIR ?? "";

const SETTINGS = {
  enabled: true,
  provider: "xunhupay",
  public_base_url: "https://relay.example.com",
  xunhu_gateway_url: "https://api.xunhupay.com/payment/do.html",
  xunhu_query_url: "https://api.xunhupay.com/payment/query.html",
  xunhu_wechat_enabled: true,
  xunhu_wechat_appid: "wx-app-1",
  xunhu_wechat_appsecret: "",
  xunhu_wechat_has_secret: true,
  xunhu_alipay_enabled: false,
  xunhu_alipay_appid: "",
  xunhu_alipay_appsecret: "",
  xunhu_alipay_has_secret: false,
  order_expire_minutes: 15,
  currency: "CNY",
  wechat_notify_url: "https://relay.example.com/v0/management/public/billing/notify/xunhupay/wechat",
  alipay_notify_url: "https://relay.example.com/v0/management/public/billing/notify/xunhupay/alipay",
  persistent: true,
};

const PLANS = [
  {
    id: "plan-1",
    tenant_id: "t1",
    name: "codex 套餐1",
    description: "按月续费",
    kind: "subscription",
    price_cents: 20400,
    duration_days: 30,
    quota_amount_usd: 0,
    quota_requests: 0,
    quota_tokens: 0,
    rate_usd_per_cny: 0,
    min_amount_cents: 0,
    max_amount_cents: 0,
    permission_profile_id: "",
    badge: "主推",
    sort_order: 0,
    enabled: true,
    created_at: "2026-11-22T00:00:00Z",
    updated_at: "2026-11-22T00:00:00Z",
  },
];

const BINDINGS = [
  {
    id: "bind-1",
    tenant_id: "t1",
    target_kind: "api_key",
    target_id: "key-1",
    end_user_id: "u1",
    enabled: true,
    plan_ids: ["plan-1"],
    price_overrides: {},
    public_code: "paycode99",
    allow_public_pay: true,
    note: "",
    created_at: "2026-11-22T00:00:00Z",
    updated_at: "2026-11-22T00:00:00Z",
    target_label: "曹俊涛 (sk-b****78o1)",
    target_subtitle: "caojuntao",
    key_masked: "sk-b****78o1",
    expires_at: "2027-02-24T15:59:00Z",
    lifetime_limit_usd: 0,
    public_pay_url: "https://relay.example.com/#/pay/paycode99",
  },
];

const ORDERS = [
  {
    id: "ord-1",
    order_no: "2026120108430029CC4426",
    provider_order_id: "manual",
    tenant_id: "t1",
    binding_id: "bind-1",
    target_kind: "api_key",
    target_id: "key-1",
    target_label: "曹俊涛 (sk-b****78o1)",
    end_user_id: "u1",
    plan_id: "plan-1",
    plan_name: "codex 套餐1",
    plan_kind: "subscription",
    plan_snapshot: PLANS[0],
    provider: "manual",
    pay_channel: "manual",
    amount_cents: 20000,
    currency: "CNY",
    status: "fulfilled",
    fulfillment_summary: "有效期顺延 +30 天（至 2027-02-24 23:59）",
    source: "admin_manual",
    paid_at: "2026-12-01T08:43:00Z",
    expires_at: "2026-12-01T09:00:00Z",
    created_at: "2026-12-01T08:43:00Z",
    updated_at: "2026-12-01T08:43:00Z",
  },
  {
    id: "ord-2",
    order_no: "20261122161818AB17F71D",
    provider_order_id: "20261122161818358",
    tenant_id: "t1",
    binding_id: "bind-1",
    target_kind: "api_key",
    target_id: "key-1",
    target_label: "曹俊涛 (sk-b****78o1)",
    end_user_id: "u1",
    plan_id: "plan-1",
    plan_name: "codex 套餐1",
    plan_kind: "subscription",
    plan_snapshot: PLANS[0],
    provider: "xunhupay",
    pay_channel: "wechat",
    amount_cents: 20400,
    currency: "CNY",
    status: "expired",
    source: "portal",
    paid_at: "2026-11-22T16:18:18Z",
    expires_at: "2026-11-22T16:33:18Z",
    created_at: "2026-11-22T16:18:18Z",
    updated_at: "2026-11-22T16:33:18Z",
  },
];

async function setupBillingPage(page: Page, { dark = true } = {}) {
  await page.addInitScript(
    ([isDark]) => {
      localStorage.setItem(
        "code-proxy-admin-auth",
        JSON.stringify({
          apiBase: "http://127.0.0.1:8317",
          managementKey: "test-management-key",
          rememberPassword: true,
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        }),
      );
      localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
      localStorage.setItem("code-proxy-admin-theme", isDark ? "dark" : "light");
      document.documentElement.dataset.theme = isDark ? "dark" : "light";
      document.documentElement.classList.toggle("dark", isDark);
    },
    [dark],
  );

  const json = (body: unknown) => ({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

  await page.route("**/v0/management/config", (route) =>
    route.fulfill(json({ capabilities: { billing: true }, "api-keys": [], "routing-groups": [] })),
  );
  await page.route("**/v0/management/capabilities*", (route) =>
    route.fulfill(json({ billing: true })),
  );
  await page.route("**/v0/management/billing/settings", (route) => route.fulfill(json(SETTINGS)));
  await page.route("**/v0/management/billing/plans", (route) =>
    route.fulfill(json({ items: PLANS })),
  );
  await page.route("**/v0/management/billing/bindings", (route) =>
    route.fulfill(json({ items: BINDINGS })),
  );
  await page.route("**/v0/management/billing/orders*", (route) =>
    route.fulfill(
      json({
        items: ORDERS,
        total: ORDERS.length,
        page: 1,
        size: 20,
        summary: {
          today_amount_cents: 0,
          month_amount_cents: 40000,
          total_amount_cents: 80000,
          paid_count: 3,
          pending_count: 0,
          failed_count: 0,
        },
      }),
    ),
  );
  await page.route("**/v0/management/end-users", (route) =>
    route.fulfill(
      json({
        items: [
          {
            id: "u1",
            tenant_id: "t1",
            username: "xiashupei",
            display_name: "夏淑培",
            status: "active",
            must_change_password: false,
            created_at: "2026-10-01T00:00:00Z",
            updated_at: "2026-10-01T00:00:00Z",
            version: 1,
          },
        ],
      }),
    ),
  );
  await page.route("**/v0/management/end-users/*/keys", (route) =>
    route.fulfill(
      json({
        items: [
          {
            id: "key-1",
            name: "夏淑培",
            key_masked: "sk-lg******************uyx",
            disabled: false,
          },
        ],
      }),
    ),
  );
  await page.route("**/v0/management/api-key-permission-profiles*", (route) =>
    route.fulfill(json({ items: [] })),
  );
  await page.route("**/v0/management/update/check*", (route) =>
    route.fulfill(json({ "update-available": false })),
  );
  await page.route("**/v0/management/auth-files", (route) =>
    route.fulfill(json({ files: [] })),
  );
  await page.route("**/v0/management/auth-files/warmup/policies*", (route) =>
    route.fulfill(
      json({
        policies: [
          {
            enabled: true,
            providers: ["codex"],
            daily_window: { enabled: true, start_hour: 7, start_minute: 0, end_hour: 23, end_minute: 0 },
          },
        ],
        metrics: {},
      }),
    ),
  );
}

async function waitForSettled(locator: ReturnType<Page["locator"]>) {
  await expect(locator).toBeVisible();
  await locator.evaluate(async (el) => {
    const anims = el.getAnimations({ subtree: true });
    await Promise.all(anims.map((a) => a.finished.catch(() => undefined)));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

test.describe("Satin billing tables & modals audit regressions", () => {
  test("Orders tab uses DataGrid with unclipped pinned actions and aligned manual order modal", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBillingPage(page, { dark: true });
    await page.goto("/#/access/billing?tab=orders");

    const table = page.locator(".sn-tbl-wrap").first();
    await expect(table).toBeVisible();
    await expect(page.getByText("2026120108430029CC4426")).toBeVisible();

    // 1. Orders table must keep pinned action column inside viewport with no primary button inside rows.
    const tableMetrics = await page.evaluate(() => {
      const wrap = document.querySelector<HTMLElement>(".sn-tbl-wrap");
      const wrapRect = wrap?.getBoundingClientRect();
      const firstCell = wrap?.querySelector<HTMLElement>("tbody tr td:first-child");
      const firstRect = firstCell?.getBoundingClientRect();
      const actionButtons = [...(wrap?.querySelectorAll<HTMLElement>("tbody button") ?? [])];
      const primaryInBody = actionButtons.filter((btn) => btn.classList.contains("sn-primary"));
      const clippedRight = actionButtons.filter(
        (btn) => wrapRect && btn.getBoundingClientRect().right > wrapRect.right + 1,
      );
      const timeCells = [...(wrap?.querySelectorAll<HTMLElement>('tbody td[data-col="paid_at"]') ?? [])];
      const clippedTimeCells = timeCells.filter((td) => td.scrollWidth > td.clientWidth + 1);
      return {
        firstLeftOk: Boolean(wrapRect && firstRect && firstRect.left >= wrapRect.left - 1),
        actionCount: actionButtons.length,
        primaryInBodyCount: primaryInBody.length,
        clippedRightCount: clippedRight.length,
        clippedTimeCount: clippedTimeCells.length,
      };
    });
    expect(tableMetrics.firstLeftOk).toBe(true);
    expect(tableMetrics.actionCount).toBeGreaterThanOrEqual(2);
    expect(tableMetrics.primaryInBodyCount).toBe(0);
    expect(tableMetrics.clippedRightCount).toBe(0);
    expect(tableMetrics.clippedTimeCount).toBe(0);

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/billing-orders-dark.png` });
    }

    // 2. Open "录入线下收款" modal and verify Satin alignment, no native date picker, compact spacing, ghost cancel.
    await page.getByRole("button", { name: "录入线下收款" }).click();
    const dialog = page.locator('dialog[role="dialog"][open]');
    await waitForSettled(dialog);
    await expect(dialog.getByText("登记线下收款并立即为所选账号或 API Key 发放对应套餐权益。")).toBeVisible();

    const modalCheck = await dialog.evaluate((dlg) => {
      const dlgRect = dlg.getBoundingClientRect();
      const nativeDates = dlg.querySelectorAll(
        'input[type="datetime-local"], input[type="date"], input[type="time"], select',
      ).length;
      const ghostSpacers = dlg.querySelectorAll("[data-slot='form-field-error-slot'].invisible").length;
      const inputs = [...dlg.querySelectorAll<HTMLInputElement>("input")];
      // Amount input (type=number) and PaidAt input (DateTimePicker text input) share the same two-column row.
      const amountInput = inputs.find((el) => el.type === "number");
      const paidAtInput = inputs.find((el) => el.placeholder === "YYYY-MM-DD HH:mm");
      const amountTop = amountInput?.getBoundingClientRect().top ?? -1;
      const paidAtTop = paidAtInput?.getBoundingClientRect().top ?? -1;
      const cancelBtn = [...dlg.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("取消"),
      );
      return {
        width: dlgRect.width,
        nativeDates,
        ghostSpacers,
        topDelta: Math.abs(amountTop - paidAtTop),
        cancelIsGhost: Boolean(cancelBtn?.classList.contains("sn-ghost")),
      };
    });

    expect(modalCheck.width).toBeGreaterThanOrEqual(500);
    expect(modalCheck.nativeDates).toBe(0);
    expect(modalCheck.ghostSpacers).toBe(0);
    expect(modalCheck.topDelta).toBeLessThanOrEqual(1.5);
    expect(modalCheck.cancelIsGhost).toBe(true);

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/manual-order-modal-dark.png` });
    }

    // Clicking DateTimePicker mounts Satin calendar popover inside modal Top Layer host.
    await dialog.getByPlaceholder("YYYY-MM-DD HH:mm").click();
    const portalPopover = dialog.locator("[data-modal-portal-host] .sn-pop");
    await expect(portalPopover).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // 3. Switch to Bindings tab and verify pinned GridRowActions + AdjustExpiryModal.
    await page.getByRole("tab", { name: "绑定与收款码" }).click();
    await expect(page.getByText("曹俊涛 (sk-b****78o1)")).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/billing-bindings-dark.png` });
    }

    await page.getByRole("button", { name: "调时长" }).click();
    await waitForSettled(dialog);

    await dialog.getByRole("radio", { name: "指定精确日期" }).click();
    await waitForSettled(dialog.locator(".sn-seg"));
    const segBounds = await dialog.locator(".sn-seg").evaluate((seg) => {
      const segRect = seg.getBoundingClientRect();
      const thumbRect = seg.querySelector<HTMLElement>(".sn-thumb")?.getBoundingClientRect();
      return {
        segLeft: segRect.left,
        segRight: segRect.right,
        thumbLeft: thumbRect?.left ?? -1,
        thumbRight: thumbRect?.right ?? 99999,
      };
    });
    expect(segBounds.thumbLeft).toBeGreaterThanOrEqual(segBounds.segLeft - 0.5);
    expect(segBounds.thumbRight).toBeLessThanOrEqual(segBounds.segRight + 0.5);
    expect(await dialog.locator('input[type="datetime-local"]').count()).toBe(0);
    await expect(dialog.getByPlaceholder("YYYY-MM-DD HH:mm")).toBeVisible();
    const adjustCancelIsGhost = await dialog.evaluate((dlg) => {
      const btn = [...dlg.querySelectorAll("button")].find((b) => b.textContent?.includes("取消"));
      return Boolean(btn?.classList.contains("sn-ghost"));
    });
    expect(adjustCancelIsGhost).toBe(true);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/adjust-expiry-modal-dark.png` });
    }
  });

  test("Orders tab and manual order modal remain clean in light theme", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBillingPage(page, { dark: false });
    await page.goto("/#/access/billing?tab=orders");

    await expect(page.getByText("2026120108430029CC4426")).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/billing-orders-light.png` });
    }

    await page.getByRole("button", { name: "录入线下收款" }).click();
    const dialog = page.locator('dialog[role="dialog"][open]');
    await waitForSettled(dialog);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/manual-order-modal-light.png` });
    }
  });

  test("Warmup policy modal replaces native time & datetime-local inputs with Satin pickers", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBillingPage(page, { dark: true });
    await page.goto("/#/access/ai-accounts");

    const openBtn = page.getByRole("button", { name: "额度预热与错峰策略" });
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    const dialog = page.locator('dialog[role="dialog"][open]');
    await waitForSettled(dialog);

    const check = await dialog.evaluate((dlg) => {
      const nativeTimeInputs = dlg.querySelectorAll(
        'input[type="time"], input[type="datetime-local"], input[type="date"]',
      ).length;
      const cancelBtn = [...dlg.querySelectorAll("button")].find((b) => b.textContent?.includes("取消"));
      return {
        nativeTimeInputs,
        cancelIsGhost: Boolean(cancelBtn?.classList.contains("sn-ghost")),
      };
    });
    expect(check.nativeTimeInputs).toBe(0);
    expect(check.cancelIsGhost).toBe(true);

    // Click TimePicker and verify Satin popover opens inside modal Top Layer host with full opacity.
    await dialog.getByPlaceholder("HH:mm").first().click();
    const timePop = dialog.locator("[data-modal-portal-host] .sn-pop");
    await waitForSettled(timePop);
    const popOpacity = await timePop.evaluate((el) => Number.parseFloat(getComputedStyle(el).opacity));
    expect(popOpacity).toBeGreaterThanOrEqual(0.99);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/warmup-policy-modal-dark.png` });
    }
  });
});
