import { expect, test, type Page } from "@playwright/test";
import { openEmptyAdminPage } from "./fixtures/emptyAdminPage";

/**
 * 提示气泡里的内容必须上下居中：文字到上沿和到下沿的距离一样。
 *
 * 2027-01-03 修过一次：气泡有 28px 的最小高度，文字超过 20 个字就套上换行样式 `.sn-wrap`，那条样式又把
 * 内容改成顶部对齐。文字其实只占一行时，多出来的高度全落在下面，上 4 下 9。界面缩放或文字大小调小后，
 * 一行的富内容提示也一样偏。居中是布局结果，jsdom 量不出来，所以在真浏览器里量。
 *
 * 走真实的触发链路：鼠标移到带 data-tooltip 的按钮上，由全局提示桥接器弹出。
 */

/** 1px，外加半像素：界面缩放后行高是小数，浏览器会把字形对齐到整像素。 */
const TOLERANCE_PX = 1.5;

const SHORT = { en: "Refresh", zh: "刷新", ru: "Обновить" };
/** 超过 20 个字、但一行放得下：当初出问题的就是这一类。 */
const ONE_LINE = {
  en: "Copy the full request identifier",
  zh: "把这个账号的额度窗口立即重新读取一遍再显示出来",
  ru: "Скопировать полный идентификатор",
  mixed: "1,234 tokens · 缓存命中 98.2% · $0.42",
};
const WRAPPED = {
  en: Array(5).fill(ONE_LINE.en).join(" "),
  zh: Array(5).fill(ONE_LINE.zh).join("，"),
  ru: Array(5).fill(ONE_LINE.ru).join(" "),
  lines: "状态: 可用\n延迟: 123 ms\nHTTP: 200",
};
const SIDES = ["top", "right", "bottom", "left"] as const;

const PROFILES = [
  { label: "默认", theme: "light", uiScale: null, textScale: 1 },
  { label: "深色", theme: "dark", uiScale: null, textScale: 1 },
  { label: "界面 0.8、文字 0.9", theme: "light", uiScale: 0.8, textScale: 0.9 },
  { label: "界面 1.25、文字 1.2", theme: "light", uiScale: 1.25, textScale: 1.2 },
] as const;

async function openLab(page: Page, profile: (typeof PROFILES)[number]) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(({ theme, uiScale, textScale }) => {
    const vars: Record<string, string> = {};
    if (uiScale !== null) vars["--sn-pref-ui-scale"] = String(uiScale);
    if (textScale !== 1) vars["--sn-pref-text-scale"] = String(textScale);
    localStorage.setItem("code-proxy-admin-theme", theme);
    localStorage.setItem(
      "code-proxy-admin-appearance",
      JSON.stringify({ version: 2, settings: { uiScale, textScale }, attrs: {}, vars }),
    );
  }, profile);
  await openEmptyAdminPage(page, "/lab/data-grid");
  await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });
}

/** 正显示着的气泡：文字第一行上方、最后一行下方各留多少。入场动画带缩放，先等它走完。 */
const measureTip = (page: Page) =>
  page.evaluate(async () => {
    const tip = document.querySelector<HTMLElement>(".sn-tip.sn-on");
    if (!tip) return null;
    await Promise.all(tip.getAnimations().map((animation) => animation.finished.catch(() => null)));
    const box = tip.getBoundingClientRect();
    const lines: DOMRect[] = [];
    const walker = document.createTreeWalker(tip, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      lines.push(...[...range.getClientRects()].filter((rect) => rect.width > 0));
    }
    const top = Math.min(...lines.map((rect) => rect.top)) - box.top;
    const bottom = box.bottom - Math.max(...lines.map((rect) => rect.bottom));
    return { top, bottom, rows: new Set(lines.map((rect) => Math.round(rect.top))).size };
  });

/** 在页面中央放一个只有色块的触发按钮，把鼠标移上去。 */
async function hoverTrigger(page: Page, text: string, side: (typeof SIDES)[number]) {
  await page.mouse.move(0, 0);
  await page.evaluate(
    ([tooltip, placement]) => {
      document.getElementById("tip-trigger")?.remove();
      const button = document.createElement("button");
      button.id = "tip-trigger";
      button.dataset.tooltip = tooltip;
      button.dataset.tooltipPlacement = placement;
      button.style.cssText =
        "position:fixed;left:620px;top:388px;width:40px;height:24px;z-index:9999;background:#888";
      document.body.append(button);
    },
    [text, side] as const,
  );
  await page.mouse.move(640, 400);
  await expect(page.locator("#sn-tip.sn-on")).toHaveText(text);
}

for (const profile of PROFILES) {
  test(`提示气泡的文字上下居中（${profile.label}）`, async ({ page }) => {
    await openLab(page, profile);
    const off: string[] = [];
    const check = async (name: string, rows?: number) => {
      const tip = await measureTip(page);
      if (!tip) throw new Error(`${name}：没有弹出提示`);
      if (rows !== undefined) expect(tip.rows, `${name} 应该只占 ${rows} 行`).toBe(rows);
      if (Math.abs(tip.top - tip.bottom) > TOLERANCE_PX) {
        off.push(`${name}：上 ${tip.top.toFixed(1)} 下 ${tip.bottom.toFixed(1)}`);
      }
    };

    for (const [lang, text] of Object.entries(SHORT)) {
      await hoverTrigger(page, text, "bottom");
      await check(`短文字 ${lang}`, 1);
    }
    for (const side of SIDES) {
      for (const [lang, text] of Object.entries(ONE_LINE)) {
        await hoverTrigger(page, text, side);
        await check(`长单行 ${lang} ${side}`, 1);
      }
    }
    for (const [lang, text] of Object.entries(WRAPPED)) {
      await hoverTrigger(page, text, "top");
      await check(`多行 ${lang}`);
    }
    expect(off).toEqual([]);
  });
}
