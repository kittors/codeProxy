import { expect, test, type Page } from "@playwright/test";
import { mockEmptyAdminApi } from "./fixtures/emptyAdminPage";

const days = Array.from({ length: 14 }, (_, index) =>
  new Date(Date.UTC(2026, 11, 16 + index)).toISOString().slice(0, 10),
);
const consumers = Array.from({ length: 24 }, (_, index) => ({
  key: `eu:${index}`,
  label: `user-${index + 1}@example.com`,
  kind: "user",
}));
const account = {
  subject: "codex:1",
  name: "main@example.com",
  provider: "codex",
  daily: {
    requests: days.map(() => 9000),
    failures: days.map(() => 3),
    tokens: days.map(() => 9e8),
    cost: days.map(() => 900),
  },
  windows: [],
};
const rows = days.flatMap((day) =>
  consumers.map((consumer, index) => ({
    day,
    consumer: consumer.key,
    account: account.subject,
    requests: 1200 - index * 31,
    failures: 0,
    tokens: 82_345_678 - index * 1_234_567,
    cost: 112.34 - index * 3.21,
  })),
);

const openWhoDialog = async (page: Page) => {
  await page.setViewportSize({ width: 1470, height: 836 });
  await mockEmptyAdminApi(page);
  const generated_at = `${days[days.length - 1]}T12:00:00+08:00`;
  await page.route("**/ai-accounts/usage-board*", (route) =>
    route.fulfill({ json: { generated_at, days, accounts: [account] } }),
  );
  await page.route("**/usage/daily-consumers*", (route) =>
    route.fulfill({ json: { generated_at, days, consumers, rows } }),
  );
  await page.goto("/#/runtime/usage-board");
  await page.getByRole("button", { name: /完整名单|Full list/ }).click();
  const scroller = page.locator("dialog[open] .sn-tbl-sc");
  await expect(scroller.locator("tbody tr").first()).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveClass(/sn-shown/);
  return scroller;
};

test("scrolling the who-is-using list never shifts its columns", async ({ page }) => {
  const scroller = await openWhoDialog(page);

  // 每帧记一次版面：抖动只在滚动中出现，停下来再量是量不到的
  await scroller.evaluate((node) => {
    const seen = new Set<string>();
    (window as unknown as { __seen: Set<string> }).__seen = seen;
    const tick = () => {
      const cells = [...node.querySelectorAll<HTMLElement>("thead th, tbody tr:first-child td")];
      seen.add(
        JSON.stringify({
          overflowX: node.scrollWidth - node.clientWidth,
          cells: cells.map((cell) => {
            const style = getComputedStyle(cell);
            return [cell.offsetLeft, cell.offsetWidth, style.paddingLeft, style.paddingRight];
          }),
        }),
      );
      requestAnimationFrame(tick);
    };
    tick();
  });

  const box = (await scroller.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (const step of [60, -40, 90, -60]) {
    for (let index = 0; index < 10; index += 1) {
      await page.mouse.wheel(0, step);
      await page.waitForTimeout(16);
    }
  }
  expect(await scroller.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);

  const seen = await page.evaluate(() => [
    ...(window as unknown as { __seen: Set<string> }).__seen,
  ]);
  expect(seen).toHaveLength(1);
  expect(JSON.parse(seen[0]).overflowX).toBe(0);
});

test("the scrollbar has its own strip and the cut-off row fades out", async ({ page }) => {
  const scroller = await openWhoDialog(page);
  const layout = await scroller.evaluate((node) => {
    const thumb = node.parentElement!.querySelector<HTMLElement>(".sn-sa-bar.sn-y .sn-sa-thumb")!;
    const range = document.createRange();
    range.selectNodeContents(node.querySelector("tbody tr td:last-child")!);
    return {
      textRight: range.getBoundingClientRect().right,
      thumbLeft: thumb.getBoundingClientRect().left,
      horizontalBarHidden: node.parentElement!.querySelector<HTMLElement>(".sn-sa-bar.sn-x")!
        .hidden,
      fade: getComputedStyle(node).getPropertyValue("--sn-sa-b"),
    };
  });
  expect(layout.textRight).toBeLessThanOrEqual(layout.thumbLeft);
  expect(layout.horizontalBarHidden).toBe(true);
  expect(Number.parseFloat(layout.fade)).toBeGreaterThan(0);

  await scroller.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
  await expect
    .poll(() => scroller.evaluate((node) => getComputedStyle(node).getPropertyValue("--sn-sa-b")))
    .toBe("0px");
});
