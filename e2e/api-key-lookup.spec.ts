import { expect, test, type Page } from "@playwright/test";

const TEST_API_KEY = "sk-e2e-lookup";

const setQueriedLookupKey = async (page: Page) => {
  // Pre-seed sessionStorage so the lookup page mounts with a queried key and
  // renders the results toolbar + tabs without
  // requiring a click through the search form.
  await page.addInitScript((key) => {
    try {
      window.sessionStorage.setItem("apiKeyLookup.lastApiKey.v1", key);
    } catch {
      // ignore
    }
  }, TEST_API_KEY);
};

const mockLookupApisForModelCards = async (page: Page) => {
  await page.route("**/v0/management/public/usage/logs", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0 }),
    });
  });

  await page.route("**/v0/management/public/usage/chart-data", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        daily_series: [],
        heatmap_series: [],
        model_distribution: [],
        stats: { total: 0, success_rate: 0, total_tokens: 0, total_sessions: 0, total_cost: 0 },
      }),
    });
  });

  await page.route("**/v1/models", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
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
      }),
    });
  });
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

const mockLookupApisForHeatmap = async (page: Page, date: string) => {
  await page.route("**/v0/management/public/usage/chart-data", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        daily_series: [],
        heatmap_series: [
          {
            date,
            requests: 382,
            sessions: 8,
            tokens: 26890848,
            cost: 36.5432,
          },
        ],
        model_distribution: [],
        api_key_name: "Heatmap key",
        stats: {
          total: 382,
          success_rate: 100,
          total_tokens: 26890848,
          total_sessions: 8,
          total_cost: 36.5432,
        },
      }),
    });
  });
};

test("API Key Lookup: model description clamps to two complete lines", async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 1100 });
  await setQueriedLookupKey(page);
  await mockLookupApisForModelCards(page);

  await page.goto("/#/apikey-lookup");
  await page.getByRole("tab", { name: /模型广场|Model Plaza/i }).click();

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

test("API Key Lookup: Heatmap tooltip stays inside the heatmap card when hovering the top row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await setQueriedLookupKey(page);
  const date = latestSundayDateKey();
  await mockLookupApisForHeatmap(page, date);

  await page.goto("/#/apikey-lookup");

  const heatmapCard = page
    .getByRole("heading", { name: /Request Heatmap|请求热力图/i })
    .locator("xpath=ancestor::section[1]");
  await expect(heatmapCard).toBeVisible();

  const heatmapGrid = page
    .locator('[aria-label="Request Heatmap"], [aria-label="请求热力图"]')
    .first();
  const hoveredCell = page.locator(`[aria-label^="${date}: 382 "]`);

  await hoveredCell.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();

  const positions = await Promise.all([
    heatmapCard.boundingBox(),
    heatmapGrid.boundingBox(),
    hoveredCell.boundingBox(),
    tooltip.boundingBox(),
  ]);
  const [cardBox, gridBox, cellBox, tooltipBox] = positions;
  expect(cardBox).not.toBeNull();
  expect(gridBox).not.toBeNull();
  expect(cellBox).not.toBeNull();
  expect(tooltipBox).not.toBeNull();
  expect(cellBox!.y).toBeGreaterThanOrEqual(gridBox!.y);
  expect(tooltipBox!.y).toBeGreaterThanOrEqual(cardBox!.y);
});
