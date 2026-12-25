import { expect, test, type Page } from "@playwright/test";
import { mockEmptyAdminApi } from "./fixtures/emptyAdminPage";

/**
 * 登录成功到仪表盘出现之间逐帧（requestAnimationFrame）检查画面，不许出现整屏空白。
 *
 * 12-25 发现：登录页和登录后的页面各包一个 AuthProvider，登录一跳转就从头恢复登录态、再问一次
 * /auth/me、再下仪表盘代码，这期间 Suspense 的回退是空的，慢链路上白屏一秒左右。
 */

type Frame = { t: number; covered: string };

const installSampler = (page: Page) =>
  page.addInitScript(() => {
    const frames: Frame[] = [];
    (window as unknown as { __frames: Frame[] }).__frames = frames;
    const visible = (selector: string) =>
      Boolean(
        document
          .querySelector(selector)
          ?.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      );
    const sample = () => {
      const covered = [
        visible("#app-loader") && "loader",
        visible('#root input[type="password"]') && "login",
        visible("#root aside") && visible("#main-content") && "shell",
      ].filter(Boolean);
      frames.push({ t: Math.round(performance.now()), covered: covered.join("+") });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

for (const colorScheme of ["light", "dark"] as const) {
  test(`signing in never blanks the screen, even when the dashboard code is slow (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockEmptyAdminApi(page);
    // 后注册的脚本后执行：去掉上面写好的登录态，从登录页开始。
    await page.addInitScript(() => localStorage.removeItem("code-proxy-admin-auth"));
    let meRequests = 0;
    await page.route("**/v0/auth/me", async (route) => {
      meRequests += 1;
      await route.fallback();
    });
    await page.route("**/v0/auth/login", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          access_token: "cps_test",
          token_type: "Bearer",
          expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
          principal: {
            kind: "user_session",
            user: { id: "u1", username: "admin", display_name: "Admin", must_change_password: false },
            home_tenant: { id: "t1", name: "System", slug: "system", type: "system" },
            effective_tenant: { id: "t1", name: "System", slug: "system", type: "system" },
            roles: [],
            permissions: ["*", "dashboard.read"],
            menus: [],
            platform_admin: true,
          },
        }),
      }),
    );
    // 仪表盘代码比登录接口晚到得多。
    await page.route(/\/dashboard\/DashboardPage\.tsx/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_500));
      await route.continue();
    });
    await installSampler(page);

    await page.goto("/#/login");
    await page.locator('input[autocomplete="username"]').fill("admin");
    await page.locator('input[type="password"]').fill("correct-password");
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/#\/dashboard$/);

    const frames = await page.evaluate(() =>
      (window as unknown as { __frames: Frame[] }).__frames.slice(),
    );
    const start = frames.findIndex((frame) => frame.covered !== "");
    expect(start, "never saw the app loader or the login form").toBeGreaterThanOrEqual(0);
    expect(
      frames.slice(start).filter((frame) => frame.covered === ""),
      `${frames.length - start} frames sampled`,
    ).toEqual([]);
    // 登录接口已经给了账号信息，不该再为它多等一次往返。
    expect(meRequests).toBe(0);
  });
}
