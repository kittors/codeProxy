import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_SCALE_METRICS,
  SCALED_METRICS,
  assertPixelGrid,
} from "./fixtures/pixelGrid";
import { PIXEL_GRID_VIEWPORT, setupPixelGridMocks } from "./fixtures/pixelGridMocks";

interface GuardedPage {
  name: string;
  route: string;
  waitForReady: (page: Page) => Promise<void>;
}

const GUARDED_PAGES: readonly GuardedPage[] = [
  {
    name: "仪表盘",
    route: "/dashboard",
    waitForReady: async (page) => {
      await expect(page.locator('.sn-nf[data-nf-style="roll"]').first()).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('.sn-nf[aria-label="52.1K"]')).toBeVisible({ timeout: 10_000 });
    },
  },
  {
    name: "监控中心",
    route: "/runtime/monitor",
    waitForReady: async (page) => {
      await expect(page.locator('.sn-nf[data-nf-style="roll"]').first()).toBeVisible({ timeout: 15_000 });
      const modelCard = page.locator("section", { has: page.getByRole("heading", { name: /^模型性能/ }) }).first();
      await expect(modelCard.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 10_000 });
      const inFlightCard = page.locator("section", { has: page.getByRole("heading", { name: /^在途请求/ }) }).first();
      await expect(inFlightCard.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 10_000 });
    },
  },
  {
    name: "请求日志",
    route: "/runtime/request-logs",
    waitForReady: async (page) => {
      await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });
    },
  },
  {
    name: "AI 账号",
    route: "/access/ai-accounts",
    waitForReady: async (page) => {
      await expect(
        page.locator('[data-testid="auth-files-cards"] section, tr[data-row-key]').first(),
      ).toBeVisible({ timeout: 15_000 });
    },
  },
  {
    name: "门户账号",
    route: "/access/end-users",
    waitForReady: async (page) => {
      await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });
    },
  },
  {
    name: "配置面板",
    route: "/system/config",
    waitForReady: async (page) => {
      await expect(page.locator('#main-content [role="tab"]').first()).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('#main-content [data-config-section]').first()).toBeVisible({ timeout: 10_000 });
    },
  },
];

const SCALE_PROFILES = [
  { label: "缩放 1.0", uiScale: null, expectedRootPx: 16, expectedVar: "", metrics: DEFAULT_SCALE_METRICS },
  { label: "缩放 0.9", uiScale: 0.9, expectedRootPx: 14.4, expectedVar: "0.9", metrics: SCALED_METRICS },
  { label: "缩放 1.25", uiScale: 1.25, expectedRootPx: 20, expectedVar: "1.25", metrics: SCALED_METRICS },
] as const;

for (const profile of SCALE_PROFILES) {
  test.describe(`像素网格守卫（${profile.label}）`, () => {
    for (const target of GUARDED_PAGES) {
      test(`${target.name} ${target.route}`, async ({ page }) => {
        await page.setViewportSize(PIXEL_GRID_VIEWPORT);
        await setupPixelGridMocks(page, profile.uiScale);
        await page.goto(`/#${target.route}`);
        await target.waitForReady(page);

        const rootScale = await page.evaluate(() => ({
          fontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
          scaleVar: document.documentElement.style.getPropertyValue("--sn-pref-ui-scale").trim(),
        }));
        expect(rootScale.fontSize).toBeCloseTo(profile.expectedRootPx, 1);
        expect(rootScale.scaleVar).toBe(profile.expectedVar);

        await assertPixelGrid(page, profile.metrics, `${profile.label} ${target.route}`);
      });
    }
  });
}
