import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  PROVIDER_TABS,
  mockProvidersBackend,
  openProvidersTab,
  type ProviderKind,
  type ProviderRow,
} from "./fixtures/providersBackend";

/** 供应商页批量操作：十类供应商在真实浏览器里各走一遍，请求体按后端真实字段核对。 */

const USAGE_KINDS: ProviderKind[] = ["opencode-go", "cline", "ollama-cloud", "commandcode"];
const DISABLED_FIELD_KINDS: ProviderKind[] = [...USAGE_KINDS, "openai"];

const expectedActions = (kind: ProviderKind) => [
  ...(USAGE_KINDS.includes(kind) ? ["刷新用量"] : kind === "openai" ? [] : ["测延迟"]),
  ...(kind === "vertex" ? [] : ["启用", "禁用"]),
  "导出",
  "删除",
  "清空",
];

const isOff = (kind: ProviderKind, row: ProviderRow) =>
  DISABLED_FIELD_KINDS.includes(kind)
    ? row.disabled === true
    : ((row["excluded-models"] as string[] | undefined) ?? []).includes("*");

const bar = (page: Page) => page.getByRole("toolbar", { name: "批量操作" });
const card = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(name) });
/** 「全选」收在页头的「更多」菜单里。 */
const selectAll = async (page: Page) => {
  await page.getByTestId("providers-batch-actions").getByRole("button", { name: /^更多/ }).click();
  await page.getByRole("menuitem", { name: "全选", exact: true }).click();
};

for (const { kind, path } of PROVIDER_TABS) {
  test(`${kind}：批量条只给支持的操作，停用、启用、导出、删除都对`, async ({ page }) => {
    const backend = await mockProvidersBackend(page);
    await openProvidersTab(page, kind);
    await card(page, "备用一号").check();
    await card(page, "团队共享").check();
    await expect(bar(page)).toContainText("已选 2 项");
    expect(await bar(page).getByRole("button").allInnerTexts()).toEqual(expectedActions(kind));

    if (kind !== "vertex") {
      await bar(page).getByRole("button", { name: "禁用" }).click();
      await expect(page.getByText("已禁用 2 条配置。")).toBeVisible();
      expect(backend.saves).toHaveLength(1);
      expect(backend.saves[0].path).toBe(path);
      expect(backend.saves[0].rows.map((row) => isOff(kind, row))).toEqual([
        false, true, false, true, false, false, false,
      ]);
      // 面板没建模的字段原样写回，没选中的行也不能少东西。
      expect(backend.saves[0].rows.map((row) => row.priority)).toEqual([1, 2, 3, 4, 5, 6, 7]);

      await bar(page).getByRole("button", { name: "启用" }).click();
      await expect(page.getByText("已启用 2 条配置。")).toBeVisible();
      expect(backend.saves[1].rows.some((row) => isOff(kind, row))).toBe(false);
    }

    const before = backend.saves.length;
    const downloading = page.waitForEvent("download");
    await bar(page).getByRole("button", { name: "导出" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(`${kind}-providers-selected.json`);
    const exported = await readFile(await download.path(), "utf8");
    expect(exported).toContain(`备用一号-${kind}`);
    expect(exported).toContain(`团队共享-${kind}`);
    expect(exported).not.toContain(`备用二号-${kind}`);

    await bar(page).getByRole("button", { name: "删除" }).click();
    const dialog = page.getByRole("dialog", { name: "删除选中的配置" });
    await expect(dialog).toContainText(`备用一号-${kind}`);
    await dialog.getByRole("button", { name: "删除" }).click();
    await expect(page.getByText("已删除 2 条配置。")).toBeVisible();
    expect(backend.saves).toHaveLength(before + 1);
    expect(backend.saves[before].rows.map((row) => row.priority)).toEqual([1, 3, 5, 6, 7]);
    await expect(bar(page)).toBeHidden();
  });
}

test("勾了一张之后，其余卡片的勾选框一直看得见", async ({ page }) => {
  await mockProvidersBackend(page);
  await openProvidersTab(page, "gemini");
  // 显隐由外层控制，没勾选时要悬停才出现；原生勾选框自己一直是透明的，不算它。
  const visibility = () =>
    card(page, "夜间专用").evaluate((el) => {
      let opacity = 1;
      for (let node = el.parentElement; node; node = node.parentElement) {
        opacity = Math.min(opacity, Number(getComputedStyle(node).opacity));
      }
      return opacity;
    });
  await page.mouse.move(0, 0);
  await expect.poll(visibility).toBe(0);
  await card(page, "主力").check();
  await page.mouse.move(0, 0);
  await expect.poll(visibility).toBe(1);
});

test("Ollama Cloud：全选后批量刷新用量，没填 Cookie 的两条跳过", async ({ page }) => {
  const backend = await mockProvidersBackend(page);
  await openProvidersTab(page, "ollama-cloud");
  await expect.poll(() => backend.usageQueries.length).toBe(5); // 进页面自动查的一轮
  backend.usageQueries.length = 0;

  await selectAll(page);
  await bar(page).getByRole("button", { name: "刷新用量" }).click();
  await expect(
    page.getByText("已刷新 5 条配置的用量。另有 2 条没填控制台 Cookie，已跳过。"),
  ).toBeVisible();
  expect(backend.usageQueries).toHaveLength(5);
  expect(backend.saves).toHaveLength(0);
});

test("Claude：批量测延迟只发探测请求，不改配置", async ({ page }) => {
  const backend = await mockProvidersBackend(page);
  await openProvidersTab(page, "claude");
  await card(page, "主力").check();
  await card(page, "备用二号").check();
  await bar(page).getByRole("button", { name: "测延迟" }).click();
  await expect(page.getByText("已测完 2 条配置的延迟。")).toBeVisible();
  expect(backend.latencyProbes).toEqual([
    "https://claude-0.example.com",
    "https://claude-2.example.com",
  ]);
  expect(backend.saves).toHaveLength(0);
});

for (const viewport of [
  { name: "桌面", width: 1280, height: 720 },
  { name: "手机", width: 390, height: 844 },
]) {
  test(`${viewport.name}：批量条整条可见，滚到底最后一张卡片不被它挡住`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockProvidersBackend(page);
    await openProvidersTab(page, "ollama-cloud");
    await selectAll(page);
    await expect(bar(page)).toBeVisible();
    await page
      .getByTestId("providers-tab-scroll")
      .evaluate((el) => el.scrollTo({ top: el.scrollHeight }));

    // 批量条有入场动画，位置停稳了再比。
    await expect
      .poll(async () => {
        const box = (await bar(page).boundingBox())!;
        const lastCardBottom = await page
          .getByTestId("providers-tab-scroll")
          .evaluate((el) => (el.lastElementChild as HTMLElement).getBoundingClientRect().bottom);
        return {
          insideX: box.x >= 0 && box.x + box.width <= viewport.width,
          insideY: box.y + box.height <= viewport.height,
          clearsLastCard: lastCardBottom <= box.y,
        };
      })
      .toEqual({ insideX: true, insideY: true, clearsLastCard: true });
    // 所有按钮都不用横滚就够得着。
    const overflow = await bar(page).evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
