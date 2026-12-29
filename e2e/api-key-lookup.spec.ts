import { expect, test, type Page } from "@playwright/test";

type Json = Record<string, unknown>;

/** Signs a portal account in and answers every portal request, with `answers` taking precedence. */
const openPortal = async (page: Page, answers: Record<string, Json>) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "code-proxy-portal-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        accessToken: "portal-access-token",
        refreshToken: "portal-refresh-token",
        remember: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        user: { id: "u-alice", username: "alice", display_name: "Alice" },
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("en"));
  });
  const base: Record<string, Json> = {
    "/v0/portal/auth/me": {
      user: {
        id: "u-alice",
        tenant_id: "t1",
        username: "alice",
        display_name: "Alice",
        status: "active",
      },
      capabilities: { "access-policy": true },
    },
    "/v0/portal/api-keys": { items: [], capabilities: {} },
  };
  await page.route(/\/v[01]\/(management|portal|models)/, async (route) => {
    const { pathname } = new URL(route.request().url());
    const [, body] =
      Object.entries({ ...base, ...answers })
        .reverse()
        .find(([suffix]) => pathname.endsWith(suffix)) ?? [];
    await route.fulfill({ json: body ?? { items: [], total: 0, data: [] } });
  });
  await page.goto("/#/apikey-lookup");
};

// The model list is what one key may call, so reading it takes a key.
const ONE_KEY: Record<string, Json> = {
  "/v0/portal/api-keys": {
    items: [
      {
        id: "k1",
        end_user_id: "u-alice",
        name: "MacBook",
        key_masked: "sk-demo••••••0001",
        disabled: false,
        is_default: true,
        created_at: "2026-01-05T08:00:00Z",
      },
    ],
    capabilities: {},
  },
  "/v0/portal/api-keys/k1/secret": { key: "sk-demo" },
};

const MODELS: Json = {
  data: [
    {
      id: "gpt-5",
      owned_by: "openai",
      description:
        "GPT-5 is OpenAI’s most advanced model, offering major improvements in reasoning, code quality, and user experience. It is optimized for complex tasks that require step-by-step reasoning, instruction following, and reliable tool use.",
      input_modalities: ["text", "image"],
      pricing: {
        input_price_per_million: 1.25,
        output_price_per_million: 10,
        cache_read_price_per_million: 0.125,
      },
    },
  ],
};

const localDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const latestSundayDateKey = () => {
  const date = new Date();
  date.setDate(date.getDate() - date.getDay());
  return localDateKey(date);
};

const usageOn = (date: string): Json => ({
  daily_series: [],
  heatmap_series: [{ date, requests: 382, sessions: 8, tokens: 26890848, cost: 36.5432 }],
  model_distribution: [],
  stats: {
    total: 382,
    success_rate: 100,
    total_tokens: 26890848,
    total_sessions: 8,
    total_cost: 36.5432,
  },
});

test("API Key Lookup: model description clamps to two complete lines", async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 1100 });
  await openPortal(page, { ...ONE_KEY, "/models": MODELS });
  await page.getByRole("tab", { name: "Models" }).click();

  const description = page.getByTestId("model-description-clamp");
  await expect(description).toBeVisible();

  const metrics = await description.evaluate((element) => {
    const style = window.getComputedStyle(element);
    const lineHeight = Number.parseFloat(style.lineHeight);
    return {
      height: element.getBoundingClientRect().height,
      lineHeight,
      scrollHeight: element.scrollHeight,
      lineClamp: style.webkitLineClamp,
    };
  });

  expect(metrics.lineClamp).toBe("2");
  expect(metrics.height).toBeCloseTo(metrics.lineHeight * 2, 0);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.height);
});

/** The usage tab with one daily limit and these providers in the service card. */
const usageWith = (vendorIds: string[]): Record<string, Json> => {
  const now = Date.now();
  return {
    "/usage/summary": {
      found: true,
      range: "7d",
      stats: { total_calls: 0, quota_cost: 0 },
      limits: { "daily-limit": 2000, "daily-used": 0 },
    },
    "/service-status": {
      enabled: true,
      pools: true,
      generated_at: new Date(now).toISOString(),
      load_percent: 2,
      vendors: vendorIds.map((id) => ({
        id,
        state: "idle",
        window_minutes: 60,
        hours: Array.from({ length: 24 }, (_, index) => ({
          start: new Date(now - (24 - index) * 3_600_000).toISOString(),
          state: "operational",
          activity: 0.5,
        })),
        pools: [
          { window_key: "month", window_seconds: 2_592_000, remaining_percent: 100 },
          { window_key: "week", window_seconds: 604_800, remaining_percent: 86 },
        ],
      })),
    },
  };
};

const heroCards = (page: Page) => {
  const quota = page.getByTestId("portal-quota");
  const tank = quota.locator(".dk-tank");
  const service = page.getByTestId("portal-service-status");
  const height = async () => (await tank.boundingBox())!.height;
  /** How far apart the two cards end. */
  const offset = async () => {
    const [left, right] = [(await tank.boundingBox())!, (await service.boundingBox())!];
    return Math.abs(left.y + left.height - right.y - right.height);
  };
  return { quota, service, height, offset };
};

test("API Key Lookup: the tank and the service card end on the same line, open or closed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPortal(page, usageWith(["grok"]));
  const { quota, service, height, offset } = heroCards(page);

  await expect(quota).toContainText("2,000");
  // One limit leaves nothing to switch between, so nothing hangs below the tank.
  await expect(quota.locator(".dk-quota-bar")).toHaveCount(0);

  // A single provider has nothing to pick from, so it starts open.
  const only = service.getByRole("button", { name: /Grok/ });
  await expect(only).toHaveAttribute("aria-expanded", "true");
  await expect.poll(height).toBeGreaterThan(450);
  await expect.poll(offset).toBeLessThan(1);

  await only.click();
  await expect.poll(height).toBe(400);
  await expect.poll(offset).toBeLessThan(1);
});

test("API Key Lookup: many providers scroll inside the card and fade at its edges", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPortal(
    page,
    usageWith(["openai", "claude", "gemini", "grok", "kimi", "qwen", "deepseek", "zhipu"]),
  );
  const { service, height, offset } = heroCards(page);
  const list = service.locator(".dk-vendor-list [data-scroll-more-bottom]");

  await expect(list).toBeVisible();
  await expect.poll(height).toBeLessThan(620);
  await expect.poll(offset).toBeLessThan(1);

  // A provider opened further down comes into view by scrolling the list, not the page.
  const row = service.getByRole("button", { name: /DeepSeek/ });
  await row.click();
  const details = page.locator(`[id="${await row.getAttribute("aria-controls")}"]`);
  await expect
    .poll(async () => {
      const [card, box] = [(await service.boundingBox())!, (await details.boundingBox())!];
      return box.height > 200 && box.y + box.height < card.y + card.height;
    })
    .toBe(true);
  await expect(service.locator(".dk-vendor-list [data-scroll-more-top]")).toHaveCount(1);
  await expect.poll(height).toBeLessThan(620);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("API Key Lookup: pointing at a day in the year calendar reads that day out in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  const date = latestSundayDateKey();
  await openPortal(page, { "/usage/chart-data": usageOn(date) });

  const year = page.getByTestId("portal-year");
  await expect(year).toBeVisible();
  await expect(year).not.toContainText("382");
  const before = await year.boundingBox();

  // Sunday is the top row, the one whose floating tooltip used to leave the card.
  await year.locator(`[data-date="${date}"]`).hover();
  await expect(year).toContainText("382");
  await expect(year).toContainText("$36.54");

  const after = await year.boundingBox();
  expect(after!.height).toBeCloseTo(before!.height, 0);
});

const LOGS: Json = {
  items: [{ model: "gemini-3.1-pro-preview" }, { model: "gpt-6-astra", failed: true }].map((row, id) => ({
    id,
    timestamp: new Date(Date.now() - id * 60_000).toISOString(),
    failed: false,
    latency_ms: 62_400,
    input_tokens: 164_600,
    output_tokens: 3_200,
    cached_tokens: 0,
    total_tokens: 167_800,
    cost: 0.0967,
    ...row,
  })),
  total: 2,
  page: 1,
  size: 20,
  stats: { total: 2, success_rate: 50, total_tokens: 335_600, total_cost: 0.19 },
  filters: { models: ["gpt-6-astra"], channels: [], statuses: ["success", "failed"] },
};

// 360 is the common Android width, and the one where a request's cost used to slide off the edge.
for (const width of [360, 390]) {
  test(`API Key Lookup: a ${width}px phone shows the page without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openPortal(page, {
      ...ONE_KEY,
      "/usage/chart-data": usageOn(latestSundayDateKey()),
      "/usage/logs": LOGS,
      "/models": MODELS,
    });
    await expect(page.getByTestId("portal-year")).toBeVisible();
    for (const [tab, content] of [
      ["Requests", "$0.0967"],
      ["My keys", "MacBook"],
      ["Models", "gpt-5"],
    ]) {
      await page.getByRole("tab", { name: tab }).first().click();
      await expect(page.getByText(content).first()).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
  });
}

test("API Key Lookup: on a phone, pull down to read again and swipe the side sheet away", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await openPortal(page, { ...ONE_KEY, "/usage/chart-data": usageOn(latestSundayDateKey()) });
  await expect(page.getByTestId("portal-year")).toBeVisible();
  // No refresh key, no language or theme key: only the account sits in the top bar.
  await expect(page.getByTestId("apikey-lookup-header").getByRole("button")).toHaveCount(1);

  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y = 0, x = 200) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const again = page.waitForRequest((request) => request.url().includes("/usage/chart-data"));
  await touch("touchStart", 240);
  for (let y = 260; y <= 460; y += 20) await touch("touchMove", y);
  await touch("touchEnd");
  await again;
  await expect(page.locator(".dk-pull")).toHaveAttribute("data-phase", "done");
  await expect(page.locator(".dk-pull")).toHaveAttribute("data-phase", "idle");

  // Language, theme and sign-out are one tap behind the account, in a sheet that follows the finger out.
  await page.getByTestId("apikey-lookup-account-menu").tap();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Logout" })).toBeInViewport();
  await sheet.getByRole("button", { name: "Dark" }).tap();
  await expect(page.locator("html")).toHaveClass(/dark/);
  // The browser swallows gestures while the new theme sweeps across the page.
  await expect(page.locator("html")).not.toHaveAttribute("data-view-swap");
  await touch("touchStart", 600, 150);
  for (let x = 170; x <= 330; x += 20) await touch("touchMove", 600, x);
  await touch("touchEnd");
  await expect(sheet).toHaveCount(0);
  await context.close();
});
