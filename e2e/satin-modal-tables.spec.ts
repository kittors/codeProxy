import { expect, test, type Page } from "@playwright/test";

const SCREENSHOT_DIR = process.env.SATIN_AUDIT_SCREENSHOT_DIR ?? "";

const EMPTY_LIMITS = {
  requests: { "5h": 0, day: 0, week: 0, month: 0, lifetime: 0 },
  tokens: { "5h": 0, day: 0, week: 0, month: 0, lifetime: 0 },
  cost: { "5h": 0, day: 0, week: 0, month: 0, lifetime: 0 },
  concurrency: 0,
  rpm: 0,
  tpm: 0,
};

const END_USERS = [
  {
    id: "eu-yuanwei2",
    tenant_id: "tenant-1",
    username: "yuanwei2",
    display_name: "袁蔚",
    status: "active",
    must_change_password: false,
    created_at: "2026-05-13T15:32:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    version: 1,
    api_key_count: 7,
    "quota-limits": EMPTY_LIMITS,
    "lifetime-spending-used": 14954.83,
  },
];

const OWNED_KEYS = [
  {
    id: "k-1",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "袁蔚",
    key_masked: "sk-h3•••••••••••••••eeq",
    is_default: true,
    disabled: false,
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 8684.41,
  },
  {
    id: "k-2",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "proxy",
    key_masked: "sk-8p•••••••••••••••ntx",
    is_default: false,
    disabled: false,
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 710.96,
  },
  {
    id: "k-3",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "hyq",
    key_masked: "sk-i5•••••••••••••••7i9",
    is_default: false,
    disabled: false,
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 1969.65,
  },
  {
    id: "k-4",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "曹俊涛",
    key_masked: "sk-b1•••••••••••••••8o1",
    is_default: false,
    disabled: false,
    expires_at: "2027-02-24T15:59:00Z",
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 1743.8,
  },
  {
    id: "k-5",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "yr",
    key_masked: "sk-35•••••••••••••••pjb",
    is_default: false,
    disabled: false,
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 1446.83,
  },
  {
    id: "k-6",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "tepkey",
    key_masked: "sk-mb•••••••••••••••qj4",
    is_default: false,
    disabled: false,
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 75.25,
  },
  {
    id: "k-7",
    tenant_id: "tenant-1",
    end_user_id: "eu-yuanwei2",
    name: "proxy1",
    key_masked: "sk-9g•••••••••••••••m67",
    is_default: false,
    disabled: false,
    "quota-limits": EMPTY_LIMITS,
    "model-rules": [],
    "lifetime-spending-used": 224.54,
  },
];

async function setupEndUsersPage(page: Page, { dark = true } = {}) {
  await page.addInitScript(
    ([isDark]) => {
      localStorage.removeItem("cp-grid:end-user-owned-keys:v1");
      localStorage.removeItem("cp-grid:end-users:v1");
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

  await page.route("**/v0/management/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/v0/management/end-users")) {
      await route.fulfill(
        json({
          items: END_USERS,
          capabilities: { "access-policy": true, "owned-key-admin": true },
        }),
      );
      return;
    }
    if (pathname.endsWith("/v0/management/end-users/eu-yuanwei2/api-keys")) {
      await route.fulfill(
        json({
          items: OWNED_KEYS,
          capabilities: { "access-policy": true, "owned-key-admin": true },
        }),
      );
      return;
    }
    if (pathname.endsWith("/v0/management/config")) {
      await route.fulfill(json({ capabilities: { billing: true }, "api-keys": [], "routing-groups": [] }));
      return;
    }
    if (pathname.endsWith("/v0/management/capabilities")) {
      await route.fulfill(json({ billing: true }));
      return;
    }
    if (pathname.endsWith("/v0/management/api-key-permission-profiles")) {
      await route.fulfill(json({ items: [] }));
      return;
    }
    await route.fulfill(json({}));
  });
}

async function waitForSettled(locator: ReturnType<Page["locator"]>) {
  await expect(locator).toBeVisible();
  await locator.evaluate(async (el) => {
    const anims = el.getAnimations({ subtree: true });
    await Promise.all(anims.map((a) => a.finished.catch(() => undefined)));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

test.describe("Satin modal tables & anti-AI geometry", () => {
  for (const theme of [
    { name: "dark", dark: true },
    { name: "light", dark: false },
  ]) {
    test(`EndUserKeysModal (${theme.name}): framed Satin table has safe edge padding, zero overflow, unclipped spending, and no AI icon-box`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await setupEndUsersPage(page, { dark: theme.dark });
      await page.goto("/#/access/end-users");

      await expect(page.getByText("袁蔚")).toBeVisible();
      await page.getByRole("button", { name: "管理 API Key" }).first().click();

      const dialog = page.locator('dialog[role="dialog"][open]');
      await waitForSettled(dialog);
      await expect(dialog.getByText("$8,684.41")).toBeVisible();
      await expect(dialog.getByText(/2027\/2\/24|2\/24\/2027/)).toBeVisible();

      const metrics = await dialog.evaluate((dlg) => {
        const wrap = dlg.querySelector<HTMLElement>(".sn-tbl-wrap");
        const scroller = dlg.querySelector<HTMLElement>(".sn-tbl-sc");
        const firstHead = dlg.querySelector<HTMLElement>('thead th[data-col="name"]');
        const firstCell = dlg.querySelector<HTMLElement>('tbody td[data-col="name"]');
        const firstInner = firstCell?.querySelector<HTMLElement>("[data-cell-inner]");
        const spendCells = [...dlg.querySelectorAll<HTMLElement>('tbody td[data-col="lifetimeSpending"]')];
        const actionCells = [...dlg.querySelectorAll<HTMLElement>('tbody td[data-col="actions"]')];
        const actionHeader = dlg.querySelector<HTMLElement>('thead th[data-col="actions"]');
        const heading = dlg.querySelector<HTMLElement>(".sn-hd h2");

        const wrapRect = wrap?.getBoundingClientRect();
        const innerRect = firstInner?.getBoundingClientRect();
        const headingRect = heading?.getBoundingClientRect();

        const clippedSpending = spendCells.filter((cell, idx) => {
          const cellRect = cell.getBoundingClientRect();
          const actRect = actionCells[idx]?.getBoundingClientRect();
          const inner = cell.querySelector<HTMLElement>("span");
          const textClipped = inner ? inner.scrollWidth > inner.clientWidth + 1 : false;
          const coveredByActions = actRect ? cellRect.right > actRect.left + 0.5 : false;
          return textClipped || coveredByActions;
        });

        const pinShadowOpacity = actionHeader
          ? getComputedStyle(actionHeader, "::before").opacity
          : "";

        // 弹窗标题不应嵌套 40×40 灰底图标方盒。
        const headerBoxes = [...dlg.querySelectorAll<HTMLElement>(".sn-hd span")].filter((el) => {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return (
            rect.width >= 32 &&
            rect.height >= 32 &&
            style.backgroundColor !== "rgba(0, 0, 0, 0)" &&
            style.backgroundColor !== "transparent"
          );
        });

        return {
          hasPlainClass: wrap?.classList.contains("sn-plain") ?? true,
          borderRadius: wrap ? Number.parseFloat(getComputedStyle(wrap).borderTopLeftRadius) : 0,
          overflowX: scroller ? scroller.scrollWidth - scroller.clientWidth : 999,
          firstHeadPadLeft: firstHead ? Number.parseFloat(getComputedStyle(firstHead).paddingLeft) : 0,
          firstCellPadLeft: firstCell ? Number.parseFloat(getComputedStyle(firstCell).paddingLeft) : 0,
          firstTextInsetFromFrame:
            wrapRect && innerRect ? innerRect.left - wrapRect.left : -1,
          clippedSpendingCount: clippedSpending.length,
          pinShadowOpacity,
          headerIconBoxCount: headerBoxes.length,
          headingToWrapLeftDelta:
            headingRect && wrapRect ? Math.abs(headingRect.left - wrapRect.left) : 999,
        };
      });

      expect(metrics.hasPlainClass).toBe(false);
      expect(metrics.borderRadius).toBeGreaterThanOrEqual(10);
      expect(metrics.overflowX).toBeLessThanOrEqual(1);
      expect(metrics.firstHeadPadLeft).toBeGreaterThanOrEqual(15);
      expect(metrics.firstCellPadLeft).toBeGreaterThanOrEqual(15);
      expect(metrics.firstTextInsetFromFrame).toBeGreaterThanOrEqual(15);
      expect(metrics.clippedSpendingCount).toBe(0);
      expect(metrics.pinShadowOpacity).toBe("0");
      expect(metrics.headerIconBoxCount).toBe(0);
      expect(metrics.headingToWrapLeftDelta).toBeLessThanOrEqual(1.5);

      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/end-user-keys-modal-${theme.name}.png` });
      }
    });
  }
});
