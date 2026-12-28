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

const MOCK_BILLING_TARGETS_KEYS = [
  {
    target_kind: "api_key",
    target_id: "key-1",
    end_user_id: "u1",
    label: "曹俊涛",
    subtitle: "袁蔚",
    username: "yuanwei2",
    key_masked: "sk-b1•••••••••••••••8o1",
    active: true,
  },
  {
    target_kind: "api_key",
    target_id: "key-long",
    end_user_id: "u1",
    label: "超长名称测试密钥用于验证弹窗内触发器与下拉面板绝不横向溢出",
    subtitle: "袁蔚超长企业账号名称展示",
    username: "yuanwei_enterprise_long",
    key_masked: "sk-lg•••••••••••••••uyx",
    active: true,
  },
  ...Array.from({ length: 258 }, (_, idx) => ({
    target_kind: "api_key",
    target_id: `key-bulk-${idx + 1}`,
    end_user_id: `u-bulk-${(idx % 40) + 1}`,
    label: `批量测试密钥-${String(idx + 1).padStart(3, "0")}`,
    subtitle: `客户账号-${String((idx % 40) + 1).padStart(2, "0")}`,
    username: `client_${String((idx % 40) + 1).padStart(2, "0")}`,
    key_masked: `sk-bk${String(idx + 1).padStart(2, "0")}•••••••••••${String(100 + idx).slice(-3)}`,
    active: true,
  })),
];

const MOCK_BILLING_TARGETS_USERS = Array.from({ length: 80 }, (_, idx) => ({
  target_kind: "end_user",
  target_id: idx === 0 ? "u1" : `u-bulk-${idx}`,
  end_user_id: idx === 0 ? "u1" : `u-bulk-${idx}`,
  label: idx === 0 ? "袁蔚" : `门户客户账号-${String(idx).padStart(2, "0")}`,
  subtitle: idx === 0 ? "yuanwei2" : `portal_user_${idx}`,
  username: idx === 0 ? "yuanwei2" : `portal_user_${idx}`,
  active: true,
}));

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
  await page.route("**/v0/management/billing/targets*", (route) => {
    const url = new URL(route.request().url());
    const kind = url.searchParams.get("kind") === "end_user" ? "end_user" : "api_key";
    const targetId = (url.searchParams.get("target_id") ?? "").trim();
    const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();
    const pageNum = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
    const size = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("size") ?? "50", 10) || 50));
    const source = kind === "end_user" ? MOCK_BILLING_TARGETS_USERS : MOCK_BILLING_TARGETS_KEYS;
    if (targetId) {
      const exact = source.find((item) => item.target_id === targetId);
      return route.fulfill(
        json({ items: exact ? [exact] : [], total: exact ? 1 : 0, page: 1, size, has_more: false }),
      );
    }
    const tokens = search ? search.split(/\s+/).filter(Boolean) : [];
    const filtered = tokens.length
      ? source.filter((item) => {
          const hay = `${item.label} ${item.subtitle} ${item.username} ${"key_masked" in item ? item.key_masked : ""} ${item.target_id}`.toLowerCase();
          return tokens.every((tok) => hay.includes(tok));
        })
      : source;
    const start = (pageNum - 1) * size;
    const items = filtered.slice(start, start + size);
    return route.fulfill(
      json({
        items,
        total: filtered.length,
        page: pageNum,
        size,
        has_more: start + items.length < filtered.length,
      }),
    );
  });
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
        cancelIsSecondary: Boolean(cancelBtn?.classList.contains("sn-secondary")),
      };
    });

    expect(modalCheck.width).toBeGreaterThanOrEqual(500);
    expect(modalCheck.nativeDates).toBe(0);
    expect(modalCheck.ghostSpacers).toBe(0);
    expect(modalCheck.topDelta).toBeLessThanOrEqual(1.5);
    expect(modalCheck.cancelIsSecondary).toBe(true);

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
    const adjustCancelIsSecondary = await dialog.evaluate((dlg) => {
      const btn = [...dlg.querySelectorAll("button")].find((b) => b.textContent?.includes("取消"));
      return Boolean(btn?.classList.contains("sn-secondary"));
    });
    expect(adjustCancelIsSecondary).toBe(true);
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

  for (const theme of ["light", "dark"] as const) {
    test(`Binding modal keeps long target trigger & virtualized searchable dropdown within dialog (${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      let endUsersFanOutCalls = 0;
      await setupBillingPage(page, { dark: theme === "dark" });
      await page.route("**/v0/management/end-users**", (route) => {
        endUsersFanOutCalls += 1;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ items: [] }),
        });
      });

      await page.goto("/#/access/billing?tab=bindings");
      await expect(page.getByText("曹俊涛 (sk-b****78o1)")).toBeVisible();
      expect(endUsersFanOutCalls).toBe(0);

      await page.getByRole("button", { name: "新建绑定" }).click();
      const dialog = page.locator('dialog[role="dialog"][open]');
      await waitForSettled(dialog);

      // No duplicate "可选 可选" copy in binding note label.
      await expect(dialog.getByText(/收款页展示备注（可选）/)).toHaveCount(0);

      // Open target searchable dropdown, verify virtualized rendering & dialog boundary containment.
      const targetTrigger = dialog.getByRole("combobox", { name: "选择具体账号或 API Key" });
      await expect(targetTrigger).toContainText("曹俊涛");
      await targetTrigger.click();

      const listbox = dialog.locator('[role="listbox"]');
      await waitForSettled(listbox);

      const openCheck = await page.evaluate(() => {
        const dlg = document.querySelector<HTMLElement>('dialog[role="dialog"][open]');
        const trigger = dlg?.querySelector<HTMLElement>('[role="combobox"][aria-label="选择具体账号或 API Key"]');
        const panel = dlg?.querySelector<HTMLElement>('[role="listbox"]');
        const options = panel?.querySelectorAll('[role="option"]') ?? [];
        const dlgRect = dlg?.getBoundingClientRect();
        const trigRect = trigger?.getBoundingClientRect();
        const panelRect = panel?.getBoundingClientRect();
        return {
          dialogHorizontalOverflow: dlg ? dlg.scrollWidth > dlg.clientWidth + 1 : true,
          triggerInsideDialog: Boolean(
            dlgRect && trigRect && trigRect.left >= dlgRect.left && trigRect.right <= dlgRect.right - 12,
          ),
          panelInsideDialog: Boolean(
            dlgRect && panelRect && panelRect.left >= dlgRect.left - 1 && panelRect.right <= dlgRect.right + 1,
          ),
          renderedOptionCount: options.length,
        };
      });

      expect(openCheck.dialogHorizontalOverflow).toBe(false);
      expect(openCheck.triggerInsideDialog).toBe(true);
      expect(openCheck.panelInsideDialog).toBe(true);
      // 50 items loaded on page 1 -> virtualizer only mounts visible window + overscan.
      expect(openCheck.renderedOptionCount).toBeGreaterThan(3);
      expect(openCheck.renderedOptionCount).toBeLessThan(35);
      await expect(listbox.getByText("已显示 50 / 共 260 项")).toBeVisible();

      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/binding-dropdown-open-${theme}.png` });
      }

      // Remote search finds an item beyond page 1 and selects a very long label without overflowing the modal.
      const searchInput = listbox.locator("input");
      await searchInput.fill("超长名称测试密钥");
      const longOpt = listbox.getByRole("option", { name: /超长名称测试密钥/ });
      await expect(longOpt).toBeVisible();
      await longOpt.click();

      await expect(listbox).toBeHidden();
      const postSelectCheck = await page.evaluate(() => {
        const dlg = document.querySelector<HTMLElement>('dialog[role="dialog"][open]');
        const trigger = dlg?.querySelector<HTMLElement>('[role="combobox"][aria-label="选择具体账号或 API Key"]');
        const dlgRect = dlg?.getBoundingClientRect();
        const trigRect = trigger?.getBoundingClientRect();
        return {
          dialogHorizontalOverflow: dlg ? dlg.scrollWidth > dlg.clientWidth + 1 : true,
          triggerInsideDialog: Boolean(
            dlgRect && trigRect && trigRect.left >= dlgRect.left && trigRect.right <= dlgRect.right - 12,
          ),
          triggerTitle: trigger?.getAttribute("title") ?? "",
        };
      });

      expect(postSelectCheck.dialogHorizontalOverflow).toBe(false);
      expect(postSelectCheck.triggerInsideDialog).toBe(true);
      expect(postSelectCheck.triggerTitle).toContain("超长名称测试密钥");

      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/binding-modal-long-label-${theme}.png` });
      }
      expect(endUsersFanOutCalls).toBe(0);
    });

    test(`Switching across all four billing tabs keeps tablist and toolbar vertically steady with intact board border (${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await setupBillingPage(page, { dark: theme === "dark" });
      await page.goto("/#/access/billing?tab=bindings");
      await expect(page.getByText("曹俊涛 (sk-b****78o1)")).toBeVisible();

      const measureTab = async (tabName: string, actionButtonName?: string) => {
        await page.getByRole("tab", { name: tabName }).click();
        if (actionButtonName) {
          await expect(page.getByRole("button", { name: actionButtonName })).toBeVisible();
        }
        await waitForSettled(page.locator('[role="tablist"]').first());
        return page.evaluate((btnName) => {
          const board = document.querySelector<HTMLElement>(".cp-work-board");
          const tablist = document.querySelector<HTMLElement>('[role="tablist"]');
          const activeTab = tablist?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
          const thumb = tablist?.querySelector<HTMLElement>(".sn-thumb");
          const boardRect = board?.getBoundingClientRect();
          const tabRect = tablist?.getBoundingClientRect();
          const activeRect = activeTab?.getBoundingClientRect();
          const thumbRect = thumb?.getBoundingClientRect();
          const boardStyle = board ? getComputedStyle(board) : null;
          const tabWrapper = tablist?.parentElement;
          const wrapperRect = tabWrapper?.getBoundingClientRect();
          const actionBtn = btnName
            ? [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
                b.textContent?.includes(btnName),
              )
            : null;
          const actionRect = actionBtn?.getBoundingClientRect();
          return {
            tabTop: tabRect?.top ?? -1,
            tabLeft: tabRect?.left ?? -1,
            actionTop: actionRect?.top ?? null,
            boardBorderLeft: boardStyle?.borderLeftWidth ?? "",
            boardBorderTop: boardStyle?.borderTopWidth ?? "",
            wrapperClearsLeftBorder: Boolean(
              boardRect && wrapperRect && wrapperRect.left >= boardRect.left + 0.5,
            ),
            thumbMatchesActive: Boolean(
              activeRect &&
                thumbRect &&
                Math.abs(thumbRect.left - activeRect.left) <= 1.5 &&
                Math.abs(thumbRect.right - activeRect.right) <= 1.5,
            ),
          };
        }, actionButtonName ?? "");
      };

      const mBindings = await measureTab("绑定与收款码", "新建绑定");
      const mPlans = await measureTab("付费套餐", "新建套餐");
      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/billing-plans-steady-${theme}.png` });
      }
      const mGateway = await measureTab("支付通道配置");
      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/billing-gateway-steady-${theme}.png` });
      }
      const mOrders = await measureTab("支付订单", "录入线下收款");
      const mBindingsBack = await measureTab("绑定与收款码", "新建绑定");
      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/billing-bindings-steady-${theme}.png` });
      }

      const all = [mBindings, mPlans, mGateway, mOrders, mBindingsBack];
      const tabTops = all.map((m) => m.tabTop);
      const tabTopSpread = Math.max(...tabTops) - Math.min(...tabTops);
      expect(tabTopSpread).toBeLessThanOrEqual(0.5);

      const actionTops = [mBindings.actionTop, mPlans.actionTop, mOrders.actionTop, mBindingsBack.actionTop].filter(
        (v): v is number => v !== null,
      );
      expect(actionTops).toHaveLength(4);
      const actionTopSpread = Math.max(...actionTops) - Math.min(...actionTops);
      expect(actionTopSpread).toBeLessThanOrEqual(1);

      for (const m of all) {
        expect(m.boardBorderLeft).toBe("1px");
        expect(m.boardBorderTop).toBe("1px");
        expect(m.wrapperClearsLeftBorder).toBe(true);
        expect(m.thumbMatchesActive).toBe(true);
      }
    });
  }

  test("Warmup policy modal replaces native time & datetime-local inputs with Satin pickers", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBillingPage(page, { dark: true });
    await page.goto("/#/access/ai-accounts");

    // 不常用的设置收在页头的「更多」菜单里。
    await page.getByRole("button", { name: /^更多/ }).first().click();
    await page.getByRole("menuitem", { name: "额度预热与错峰策略" }).click();

    const dialog = page.locator('dialog[role="dialog"][open]');
    await waitForSettled(dialog);

    const check = await dialog.evaluate((dlg) => {
      const nativeTimeInputs = dlg.querySelectorAll(
        'input[type="time"], input[type="datetime-local"], input[type="date"]',
      ).length;
      const cancelBtn = [...dlg.querySelectorAll("button")].find((b) => b.textContent?.includes("取消"));
      return {
        nativeTimeInputs,
        cancelIsSecondary: Boolean(cancelBtn?.classList.contains("sn-secondary")),
      };
    });
    expect(check.nativeTimeInputs).toBe(0);
    expect(check.cancelIsSecondary).toBe(true);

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
