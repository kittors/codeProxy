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

test("API Key Lookup: a phone shows the page without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPortal(page, {
    "/usage/chart-data": usageOn(latestSundayDateKey()),
    "/models": MODELS,
  });
  await expect(page.getByTestId("portal-year")).toBeVisible();
  for (const name of ["Requests", "Models"]) {
    await page.getByRole("tab", { name }).first().click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});
