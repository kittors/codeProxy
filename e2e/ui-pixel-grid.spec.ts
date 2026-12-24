import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_SCALE_METRICS,
  SCALED_METRICS,
  assertPixelGrid,
  measurePixelGrid,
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
  {
    label: "缩放 1.0",
    uiScale: null,
    expectedRootPx: 16,
    expectedVar: "",
    metrics: DEFAULT_SCALE_METRICS,
    exemptHscrollRoutes: new Set<string>(),
  },
  {
    label: "缩放 0.9",
    uiScale: 0.9,
    expectedRootPx: 14.4,
    expectedVar: "0.9",
    metrics: SCALED_METRICS,
    exemptHscrollRoutes: new Set<string>(),
  },
  {
    label: "缩放 1.25",
    uiScale: 1.25,
    expectedRootPx: 20,
    expectedVar: "1.25",
    metrics: SCALED_METRICS,
    // 1.25 缩放档仅对列特别多的请求日志、门户账号豁免 hscroll，hardClip 与 vClip 绝不豁免。
    exemptHscrollRoutes: new Set<string>(["/runtime/request-logs", "/access/end-users"]),
  },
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

        const activeMetrics = profile.exemptHscrollRoutes.has(target.route)
          ? profile.metrics.filter((metric) => metric !== "hscroll")
          : profile.metrics;
        await assertPixelGrid(page, activeMetrics, `${profile.label} ${target.route}`);
      });
    }
  });
}

test("守卫自证：NumberFlow 首位数字被 overflow-hidden 裁掉时必定报出 hardClip", async ({ page }) => {
  await page.setViewportSize(PIXEL_GRID_VIEWPORT);
  await setupPixelGridMocks(page, null);
  await page.goto("/#/runtime/monitor");
  await expect(page.locator('.sn-nf[data-nf-style="roll"]').first()).toBeVisible({ timeout: 15_000 });

  const geometry = await page.evaluate(() => {
    const box = document.createElement("div");
    box.id = "pixel-grid-self-test-clip";
    box.style.cssText =
      "position:fixed;top:16px;left:16px;width:30px;height:24px;overflow:hidden;display:flex;align-items:center;justify-content:flex-end;z-index:9999;";
    const nf = document.createElement("span");
    nf.className = "sn-nf";
    nf.style.cssText = "display:inline-flex;align-items:center;font-size:13px;line-height:20px;white-space:nowrap;flex:none;";
    const srEl = document.createElement("span");
    srEl.className = "sn-nf-sr";
    srEl.textContent = "99,999.46%";
    nf.appendChild(srEl);
    for (const ch of "99,999.46%") {
      const d = document.createElement("span");
      d.className = "sn-nf-d";
      d.textContent = ch;
      nf.appendChild(d);
    }
    box.appendChild(nf);
    document.body.appendChild(box);
    const boxRect = box.getBoundingClientRect();
    const nfRect = nf.getBoundingClientRect();
    return { boxLeft: boxRect.left, nfLeft: nfRect.left, nfWidth: nfRect.width };
  });

  expect(geometry.nfLeft).toBeLessThan(geometry.boxLeft - 4);
  const report = await measurePixelGrid(page);
  expect(report.counts.hardClip).toBeGreaterThan(0);
  expect(report.samples.hardClip.some((item) => item.includes("左"))).toBe(true);
});

test("守卫自证：进度条被 overflow-hidden 单元格垂直裁掉时必定报出 vClip", async ({ page }) => {
  await page.setViewportSize(PIXEL_GRID_VIEWPORT);
  await setupPixelGridMocks(page, null);
  await page.goto("/#/runtime/monitor");
  await expect(page.locator('.sn-nf[data-nf-style="roll"]').first()).toBeVisible({ timeout: 15_000 });

  await page.evaluate(() => {
    const cell = document.createElement("div");
    cell.id = "pixel-grid-self-test-bar-clip";
    cell.style.cssText =
      "position:fixed;top:64px;left:16px;width:160px;height:36px;overflow:hidden;z-index:9999;";
    const inner = document.createElement("div");
    inner.style.cssText = "position:relative;height:36px;";
    const bar = document.createElement("div");
    bar.style.cssText =
      "position:absolute;top:100%;left:0;right:0;height:4px;overflow:hidden;border-radius:9999px;background:rgba(0,0,0,0.1);";
    const fill = document.createElement("div");
    fill.style.cssText = "height:100%;width:40%;border-radius:9999px;background:rgb(16,185,129);";
    bar.appendChild(fill);
    inner.appendChild(bar);
    cell.appendChild(inner);
    document.body.appendChild(cell);
  });

  const report = await measurePixelGrid(page);
  expect(report.counts.vClip).toBeGreaterThan(0);
  expect(report.samples.vClip.some((item) => item.includes("进度条"))).toBe(true);
});

test("门户账号 1280×720：额度进度条不短于 45px 且左右缘对齐", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupPixelGridMocks(page, null);
  await page.goto("/#/access/end-users");
  await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });

  const bars = await page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>('[data-quota-layout] .h-1.rounded-full')];
    return els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    });
  });

  expect(bars.length).toBeGreaterThan(0);
  const minWidth = Math.min(...bars.map((b) => b.width));
  const leftSpread = Math.max(...bars.map((b) => b.left)) - Math.min(...bars.map((b) => b.left));
  const rightSpread = Math.max(...bars.map((b) => b.right)) - Math.min(...bars.map((b) => b.right));
  expect(minWidth).toBeGreaterThanOrEqual(45);
  expect(leftSpread).toBeLessThanOrEqual(0.5);
  expect(rightSpread).toBeLessThanOrEqual(0.5);
});

test("门户账号 1280×720：文字大小 1.2 时额度文字不裁且进度条对齐", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupPixelGridMocks(page, null, { textScale: 1.2 });
  await page.goto("/#/access/end-users");
  await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });

  const result = await page.evaluate(() => {
    const textEls = [...document.querySelectorAll<HTMLElement>("[data-quota-layout] span.truncate")];
    const clips = textEls
      .filter((el) => el.scrollWidth > el.clientWidth + 0.5)
      .map((el) => ({ text: el.textContent, sw: el.scrollWidth, cw: el.clientWidth }));
    const bars = [...document.querySelectorAll<HTMLElement>("[data-quota-layout] .h-1.rounded-full")].map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    });
    return {
      textCount: textEls.length,
      clips,
      barCount: bars.length,
      minWidth: bars.length ? Math.min(...bars.map((b) => b.width)) : 0,
      leftSpread: bars.length ? Math.max(...bars.map((b) => b.left)) - Math.min(...bars.map((b) => b.left)) : 0,
      rightSpread: bars.length ? Math.max(...bars.map((b) => b.right)) - Math.min(...bars.map((b) => b.right)) : 0,
    };
  });

  expect(result.textCount).toBeGreaterThan(0);
  expect(result.clips).toEqual([]);
  expect(result.barCount).toBeGreaterThan(0);
  expect(result.minWidth).toBeGreaterThanOrEqual(24);
  expect(result.leftSpread).toBeLessThanOrEqual(0.5);
  expect(result.rightSpread).toBeLessThanOrEqual(0.5);
});

test("门户账号 1280×720：文字大小 1.2 时消费列金额不裁", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setupPixelGridMocks(page, null, { textScale: 1.2 });
  await page.goto("/#/access/end-users");
  await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });

  const result = await page.evaluate(() => {
    const cells = [...document.querySelectorAll<HTMLElement>('tbody td[data-col="spend"]')];
    const clips: Array<{ text: string; overflow: number }> = [];
    for (const cell of cells) {
      const style = getComputedStyle(cell);
      const cellRect = cell.getBoundingClientRect();
      const rightEdge = cellRect.right - (Number.parseFloat(style.paddingRight) || 0) + 0.5;
      if (cell.scrollWidth > cell.clientWidth + 0.5) {
        clips.push({ text: cell.innerText.trim(), overflow: cell.scrollWidth - cell.clientWidth });
        continue;
      }
      for (const el of cell.querySelectorAll<HTMLElement>("span")) {
        if (el.scrollWidth > el.clientWidth + 0.5) {
          clips.push({ text: el.innerText.trim(), overflow: el.scrollWidth - el.clientWidth });
        }
      }
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rect = range.getBoundingClientRect();
        if (rect.width > 0 && rect.right > rightEdge) {
          clips.push({ text: node.textContent.trim(), overflow: rect.right - rightEdge });
        }
      }
    }
    return { cellCount: cells.length, clips };
  });

  expect(result.cellCount).toBeGreaterThan(0);
  expect(result.clips).toEqual([]);
});
