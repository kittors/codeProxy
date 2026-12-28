import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

/**
 * codeProxy 全局 Satin NumberFlow 视觉与交互 E2E 校验（严格无头模式）：
 * 1. 请求日志页：复现 7 天顶部 5 项汇总条（请求、成功率、总 Token、费用、缓存命中率）+ 分页总条数，
 *    校验 `.sn-nf` / `.sn-nf-d` 滚筒挂载、与中文标签垂直对齐零抖动、零截断，并切换时间范围验证联动更新。
 * 2. 仪表盘页：校验 KPI 卡片与系统监控数字挂载 `.sn-nf`，切换时间范围实时更新。
 * 3. 监控中心页：校验健康分、6 格黄金指标、环比 `fade` 胶囊、实时脉冲、耗时分位数 P50–P99 挂载 `.sn-nf`。
 */
test.use({ headless: true });

const SCREENSHOT_DIR = process.env.ITEM300_SCREENSHOT_DIR ?? "";

async function maybeScreenshot(page: Page, name: string) {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SCREENSHOT_DIR, name), fullPage: false });
}

const ADMIN_PRINCIPAL = {
  user_id: "u1",
  username: "admin",
  display_name: "Admin",
  tenant_id: "t1",
  tenant_slug: "system",
  is_super_admin: true,
  platform_admin: true,
  must_change_password: false,
  kind: "user",
  roles: [],
  permissions: ["*"],
  menus: [],
  effective_tenant: { id: "t1", name: "System", slug: "system", type: "system" },
  user: { display_name: "Admin", username: "admin", role_codes: ["platform_super_admin"] },
};

async function seedAdminSession(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: window.location.origin,
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
  });
}

function makeLogRows(prefix: number) {
  return Array.from({ length: 18 }, (_, index) => ({
    id: prefix + index,
    timestamp: new Date(Date.UTC(2026, 11, 1, 2, 59 - index)).toISOString(),
    api_key: "sk-key***prod",
    api_key_id: `key-${index % 2}`,
    api_key_name: index % 2 === 0 ? "主力编码" : "日常开发",
    model: index % 3 === 0 ? "claude-opus-4-6" : index % 3 === 1 ? "gpt-5.4" : "gemini-2.5-pro",
    source: index % 3 === 0 ? "claude" : "openai",
    channel_name: index % 2 === 0 ? "team-prod@example.com" : "codex-main@example.com",
    provider: index % 3 === 0 ? "claude" : "codex",
    auth_type: "oauth",
    auth_index: `auth-${index}`,
    failed: index === 5,
    streaming: true,
    latency_ms: 1_200 + index * 320,
    first_token_ms: 210 + index * 40,
    input_tokens: 18_400 + index * 1_120,
    output_tokens: 460 + index * 38,
    reasoning_tokens: 120,
    cached_tokens: 16_800 + index * 900,
    cache_read_tokens: 16_800 + index * 900,
    cache_write_tokens: 240,
    prompt_tokens: 18_400 + index * 1_120,
    total_tokens: 18_860 + index * 1_158,
    cost: 0.042 + index * 0.008,
    has_content: true,
    client_name: index % 2 === 0 ? "claude-code" : "codex-desktop",
    client_version: index % 2 === 0 ? "2.1.12" : "0.68.0",
    user_agent: index % 2 === 0 ? "claude-cli/2.1.12" : "codex_desktop/0.68.0",
  }));
}

test.describe("Satin NumberFlow across codeProxy", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1470, height: 860 });
  });

  test("请求日志页汇总条与分页总数使用 Satin NumberFlow 且基线对齐、切换时间范围实时滚动", async ({
    page,
  }) => {
    await seedAdminSession(page);

    let releaseFirstLoad: (() => void) | null = null;
    let firstLoadReleased = false;
    const firstLoadGate = new Promise<void>((resolve) => {
      releaseFirstLoad = () => {
        firstLoadReleased = true;
        resolve();
      };
    });

    await page.route("**/v0/management/**", async (route) => {
      const url = new URL(route.request().url());
      const json = (body: unknown) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

      if (url.pathname.endsWith("/auth/me")) return json({ principal: ADMIN_PRINCIPAL });
      if (url.pathname.endsWith("/config")) return json({ config: {} });
      if (url.pathname.endsWith("/update/check")) return json({ has_update: false });

      if (url.pathname.endsWith("/usage/logs")) {
        const days = Number(url.searchParams.get("days") ?? "7");
        const is30d = days >= 30;
        if (!firstLoadReleased) {
          await firstLoadGate;
        } else if (is30d) {
          await new Promise((r) => setTimeout(r, 260));
        }
        const total = is30d ? 182_410 : 50_059;
        return json({
          items: makeLogRows(is30d ? 9000 : 3000),
          total,
          page: 1,
          size: 50,
          capabilities: {
            "api-key-id-filters": true,
            "loop-guard": true,
            "request-log-clients": true,
          },
          filters: {
            api_key_ids: ["key-0", "key-1"],
            api_key_id_names: { "key-0": "主力编码", "key-1": "日常开发" },
            api_key_id_counts: { "key-0": 28000, "key-1": 22059 },
            models: ["claude-opus-4-6", "gpt-5.4", "gemini-2.5-pro"],
            channels: ["team-prod@example.com", "codex-main@example.com"],
            statuses: ["success", "failed"],
            guard_kinds: [],
            client_names: ["claude-code", "codex-desktop"],
            client_name_counts: { "claude-code": 32000, "codex-desktop": 18059 },
          },
          stats: is30d
            ? {
                total,
                success_rate: 99.3,
                total_tokens: 24_850_000_000,
                total_cost: 9_124.5,
                cache_rate: 96.4,
                cache_hit_rate: 96.4,
                cache_read_tokens: 21_500_000_000,
                cache_write_tokens: 800_000_000,
              }
            : {
                total,
                success_rate: 98.9,
                total_tokens: 7_190_000_000,
                total_cost: 2_741.88,
                cache_rate: 95.6,
                cache_hit_rate: 95.6,
                cache_read_tokens: 6_200_000_000,
                cache_write_tokens: 260_000_000,
              },
        });
      }
      return json({ items: [] });
    });

    await page.goto("/#/runtime/request-logs");

    // 1. 首次真正无数据加载态：顶部汇总条与左下分页显示轻量 Satin 微骨架，绝不出现 "—" 或 "--"
    await expect(page.locator("[data-summary-skeleton='true']").first()).toBeVisible({ timeout: 10_000 });
    expect(await page.locator("[data-summary-skeleton='true']").count()).toBeGreaterThanOrEqual(4);
    await expect(page.getByTestId("pagination-pending-skeleton")).toBeVisible();
    const pendingHeaderAndPager = await page.evaluate(() => {
      const headerText = document.querySelector("header")?.textContent ?? "";
      const pagerText = document.querySelector('nav[aria-label*="分页"], nav[aria-label*="Pagination"]')?.textContent ?? "";
      return `${headerText}\n${pagerText}`;
    });
    expect(pendingHeaderAndPager).not.toContain("—");
    expect(pendingHeaderAndPager).not.toContain("--");
    await maybeScreenshot(page, "00-request-logs-loading.png");

    // 放行首次数据
    releaseFirstLoad?.();
    await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });

    // 验证 5 项汇总均挂载真实 Satin .sn-nf[data-nf-style="roll"] 滚筒组件
    const summaryLabels = ["请求", "成功率", "总 Token", "费用", "缓存命中率"];
    const expected7d = ["50.1K", "98.9%", "7.2B", "$2,741.88", "95.6%"];
    for (let i = 0; i < summaryLabels.length; i++) {
      const flow = page.locator(`.sn-nf[aria-label="${expected7d[i]}"]`).first();
      await expect(flow).toBeVisible();
      await expect(flow).toHaveAttribute("data-nf-style", "roll");
      const digitCount = await flow.locator(".sn-nf-d").count();
      expect(digitCount).toBeGreaterThanOrEqual(2);
    }

    // 校验中文标签与紧邻 .sn-nf 数值的垂直中心对齐与零裁切
    const alignmentReport = await page.evaluate((labels) => {
      return labels.map((label) => {
        const labelEl = Array.from(document.querySelectorAll("span")).find(
          (el) => el.textContent?.trim() === label && el.nextElementSibling?.querySelector(".sn-nf"),
        );
        const nf = labelEl?.nextElementSibling?.querySelector(".sn-nf") as HTMLElement | null;
        if (!labelEl || !nf) return { label, ok: false, reason: "missing" };
        const lr = labelEl.getBoundingClientRect();
        const nr = nf.getBoundingClientRect();
        const centerDiff = Math.abs(lr.top + lr.height / 2 - (nr.top + nr.height / 2));
        return {
          label,
          ok: nr.width > 0 && nr.height > 0 && nr.height <= 28 && centerDiff <= 3,
          width: nr.width,
          height: nr.height,
          centerDiff,
        };
      });
    }, summaryLabels);
    for (const item of alignmentReport) {
      expect(item, `alignment failed for ${item.label}`).toMatchObject({ ok: true });
    }

    // 校验页脚分页总条数接入 NumberFlowText
    const pagerText = page.locator('[data-flow-text="第 1–50 条，共 50,059 条"]');
    await expect(pagerText).toBeVisible();
    await expect(pagerText.locator(".sn-nf")).toHaveCount(3);

    await page.waitForTimeout(350);
    await maybeScreenshot(page, "01-request-logs-7d.png");

    // 切换时间范围到 30 天：验证 stale-while-revalidate（切换期间旧值原地保留、绝不回退骨架或横线），
    // 数据到达后顶部汇总与分页总条数以 Satin NumberFlow 丝滑滚动到新值
    await page.getByRole("tab", { name: "30 天" }).click();
    await page.waitForTimeout(80);
    expect(await page.locator("[data-summary-skeleton='true']").count()).toBe(0);
    expect(await page.getByTestId("pagination-pending-skeleton").count()).toBe(0);
    await expect(page.locator('.sn-nf[aria-label="50.1K"]').first()).toBeVisible();

    const expected30d = ["182.4K", "99.3%", "24.9B", "$9,124.50", "96.4%"];
    for (const value of expected30d) {
      await expect(page.locator(`.sn-nf[aria-label="${value}"]`).first()).toBeVisible();
    }
    await expect(page.locator('[data-flow-text="第 1–50 条，共 182,410 条"]')).toBeVisible();
  });

  test("仪表盘页 KPI 与系统监控接入 Satin NumberFlow 并响应时间范围切换", async ({ page }) => {
    await seedAdminSession(page);

    await page.route("**/v0/**", async (route) => {
      const url = new URL(route.request().url());
      const json = (body: unknown) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

      if (url.pathname.endsWith("/auth/me")) return json({ principal: ADMIN_PRINCIPAL });
      if (url.pathname.endsWith("/config")) return json({ config: {} });
      if (url.pathname.endsWith("/update/check")) return json({ has_update: false });

      if (url.pathname.endsWith("/dashboard-summary")) {
        const days = Number(url.searchParams.get("days") ?? "7");
        const is30d = days >= 30;
        return json({
          kpi: is30d
            ? {
                total_requests: 214_800,
                success_requests: 213_296,
                failed_requests: 1_504,
                success_rate: 99.3,
                input_tokens: 18_400_000_000,
                output_tokens: 1_120_000_000,
                reasoning_tokens: 450_000_000,
                cached_tokens: 16_900_000_000,
                total_tokens: 19_520_000_000,
                total_cost: 8_420.65,
                cache_rate: 91.8,
                cache_hit_rate: 95.8,
              }
            : {
                total_requests: 52_640,
                success_requests: 52_061,
                failed_requests: 579,
                success_rate: 98.9,
                input_tokens: 5_210_000_000,
                output_tokens: 340_000_000,
                reasoning_tokens: 110_000_000,
                cached_tokens: 4_850_000_000,
                total_tokens: 5_550_000_000,
                total_cost: 2_318.42,
                cache_rate: 93.1,
                cache_hit_rate: 94.9,
              },
          trends: {
            dates: ["11-25", "11-26", "11-27", "11-28", "11-29", "11-30", "12-01"],
            requests: [6200, 7100, 8400, 7900, 7300, 8140, 7600],
            tokens: [650e6, 720e6, 890e6, 810e6, 760e6, 880e6, 840e6],
            cost: [280, 315, 388, 342, 310, 355, 328],
          },
          counts: {
            api_keys: 24,
            providers_total: 8,
            gemini_keys: 2,
            claude_keys: 3,
            codex_keys: 2,
            vertex_keys: 1,
            openai_providers: 2,
            auth_files: 16,
          },
          days,
        });
      }

      if (url.pathname.endsWith("/system-stats")) {
        return json({
          db_size_bytes: 1_820_000_000,
          log_content_store_bytes: 640_000_000,
          log_dir_size_bytes: 128_000_000,
          log_size_bytes: 48_000_000,
          process_mem_bytes: 512_000_000,
          process_mem_pct: 12.4,
          process_cpu_pct: 18.6,
          go_routines: 284,
          go_heap_bytes: 310_000_000,
          system_cpu_pct: 31.2,
          system_mem_total: 16_000_000_000,
          system_mem_used: 7_680_000_000,
          system_mem_pct: 48.0,
          net_bytes_sent: 124_000_000_000,
          net_bytes_recv: 88_000_000_000,
          net_send_rate: 4_850_000,
          net_recv_rate: 2_310_000,
          disk_total: 100_000_000_000,
          disk_used: 41_200_000_000,
          disk_free: 58_800_000_000,
          disk_pct: 41.2,
          uptime_seconds: 864_000,
          total_in_flight: 14,
          total_rpm: 168,
          total_tpm: 482_000,
          start_time: new Date(Date.now() - 864_000_000).toISOString(),
          channel_latency: [{ channel: "claude", avg_ms: 842, count: 420 }],
          active_concurrency: [],
        });
      }

      return json({ items: [], files: [], points: [], total: 0 });
    });

    await page.goto("/#/dashboard");
    // 两块内容分别到：先等两边的读数都出来，再数滚动数字。
    await expect(page.locator('.sn-nf[aria-label="1.7 GB"]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.sn-nf[aria-label="52.1K"]')).toBeVisible({ timeout: 10_000 });
    const countBefore = await page.locator('.sn-nf[data-nf-style="roll"]').count();
    expect(countBefore).toBeGreaterThanOrEqual(8);

    // 校验含空格格式（如 "1.7 GB"）中的空格槽位保留真实渲染宽度，不被 nowrap 折叠成 0px
    const spaceWidth = await page.evaluate(() => {
      const nf = document.querySelector('.sn-nf[aria-label="1.7 GB"]');
      if (!nf) return -1;
      const spaceSlot = Array.from(nf.querySelectorAll(".sn-nf-c")).find(
        (el) => el.textContent === " ",
      );
      return spaceSlot ? spaceSlot.getBoundingClientRect().width : -1;
    });
    expect(spaceWidth).toBeGreaterThan(1);

    // 校验行内文本中的 NumberFlow（如「成功 52.1K」）与周围中文基线对齐、不向上漂成上标
    const inlineDiff = await page.evaluate(() => {
      const nf = document.querySelector('.sn-nf[aria-label="52.1K"]') as HTMLElement | null;
      let p: HTMLElement | null = nf;
      while (p && ![...p.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.includes("成功")))
        p = p.parentElement;
      if (!nf || !p) return 999;
      const range = document.createRange();
      const textNode = Array.from(p.childNodes).find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.includes("成功"),
      );
      if (!textNode) return 999;
      range.selectNodeContents(textNode);
      const tr = range.getBoundingClientRect();
      const nr = nf.getBoundingClientRect();
      return Math.abs(tr.top + tr.height / 2 - (nr.top + nr.height / 2));
    });
    expect(inlineDiff).toBeLessThanOrEqual(2.5);

    await page.waitForTimeout(400);
    await maybeScreenshot(page, "02-dashboard.png");

    // 切换 30 天确认 KPI 滚动到新值
    const tab30 = page.getByRole("tab", { name: "最近 30 天" }).first();
    await expect(tab30).toBeVisible();
    await tab30.click();
    await expect(page.locator('.sn-nf[aria-label="214.8K"]').first()).toBeVisible();
    await expect(page.locator('.sn-nf[aria-label="99.30%"]').first()).toBeVisible();
    await expect(page.locator('.sn-nf[aria-label="95.80%"]').first()).toBeVisible();
  });

  test("监控中心健康评分、黄金指标、环比胶囊与模型性能三联动微动效零闪烁验证", async ({
    page,
  }) => {
    await seedAdminSession(page);

    const bounds = [100, 250, 500, 1000, 2000, 3000, 5000, 10000, 15000, 30000];
    const histogram = Array.from({ length: bounds.length + 1 }, (_, i) =>
      i === 4 ? 420 : i === 5 ? 310 : i === 6 ? 180 : 40,
    );
    let overviewRound = 0;

    await page.route("**/v0/**", async (route) => {
      const url = new URL(route.request().url());
      const json = (body: unknown) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

      if (url.pathname.endsWith("/auth/me")) return json({ principal: ADMIN_PRINCIPAL });
      if (url.pathname.endsWith("/config")) return json({ config: {} });
      if (url.pathname.endsWith("/update/check")) return json({ has_update: false });

      if (url.pathname.endsWith("/usage/monitor/overview")) {
        overviewRound += 1;
        if (overviewRound > 1) {
          await new Promise((r) => setTimeout(r, 180));
        }
        const bump = (overviewRound - 1) * 1;
        const swap = overviewRound % 2 === 0;
        const modelRows = [
          {
            key: "gpt-5.4-codex",
            label: "gpt-5.4-codex",
            requests: 2_384 + bump * 240,
            success: 2_382 + bump * 238,
            failed: 2 + bump * 2,
            success_rate: 99.92 - bump * 0.08,
            latency_avg_ms: 17_800 - bump * 600,
            total_tokens: 461_400_000 + bump * 24_000_000,
            cost: 168.7 + bump * 11.4,
            first_token_avg_ms: 4_850,
            generation_samples: 1_900,
            generation_tokens_per_second: 148 + bump * 9,
            performance: {
              first_token_ms: { samples: 1_900, p50: 4_790 - bump * 220, p90: 21_500 - bump * 800 },
              generation_speed: { samples: 1_900, p50: 146 + bump * 8, p90: 207 + bump * 6 },
              first_token_ms_per_1k_input: 112,
            },
            trend: swap ? [380, 520, 460, 610, 580, 740] : [220, 260, 410, 340, 590, 490],
            trend_failed: [0, 1, 0, 1, 0, 1],
          },
          {
            key: "claude-opus-4-6",
            label: "claude-opus-4-6",
            requests: 1_960 + bump * 380,
            success: 1_942 + bump * 375,
            failed: 18 + bump * 5,
            success_rate: 99.08 + bump * 0.14,
            latency_avg_ms: 14_200 - bump * 500,
            total_tokens: 342_000_000 + bump * 38_000_000,
            cost: 214.35 + bump * 18.2,
            first_token_avg_ms: 3_120,
            generation_samples: 1_520,
            generation_tokens_per_second: 92 + bump * 11,
            performance: {
              first_token_ms: { samples: 1_520, p50: 2_940 - bump * 160, p90: 11_400 - bump * 400 },
              generation_speed: { samples: 1_520, p50: 89 + bump * 10, p90: 132 + bump * 9 },
              first_token_ms_per_1k_input: 86,
            },
            trend: swap ? [620, 410, 590, 320, 690, 540] : [180, 390, 250, 520, 310, 460],
            trend_failed: [2, 4, 1, 3, 2, 1],
          },
          {
            key: "gemini-3.8-pro",
            label: "gemini-3.8-pro",
            requests: 1_120 + bump * 160,
            success: 1_108 + bump * 158,
            failed: 12 + bump * 2,
            success_rate: 98.93,
            latency_avg_ms: 9_600,
            total_tokens: 198_500_000 + bump * 12_000_000,
            cost: 84.12 + bump * 6.5,
            first_token_avg_ms: 2_250,
            generation_samples: 980,
            generation_tokens_per_second: 168 + bump * 7,
            performance: {
              first_token_ms: { samples: 980, p50: 2_180, p90: 6_840 },
              generation_speed: { samples: 980, p50: 164 + bump * 6, p90: 238 + bump * 5 },
              first_token_ms_per_1k_input: 64,
            },
            trend: swap ? [160, 290, 220, 360, 280, 410] : [260, 180, 310, 240, 190, 280],
            trend_failed: [1, 0, 2, 1, 0, 1],
          },
          {
            key: "gpt-5.6-terra",
            label: "gpt-5.6-terra",
            requests: 420 + bump * 50,
            success: 416 + bump * 49,
            failed: 4 + bump,
            success_rate: 99.05,
            latency_avg_ms: 6_400,
            total_tokens: 48_200_000 + bump * 4_000_000,
            cost: 19.8 + bump * 2.1,
            first_token_avg_ms: 1_820,
            generation_samples: 0,
            generation_tokens_per_second: null,
            performance: {
              first_token_ms: { samples: 280, p50: 1_750, p90: 4_120 },
              generation_speed: { samples: 0, p50: 0, p90: 0 },
              first_token_ms_per_1k_input: null,
            },
            trend: swap ? [50, 95, 70, 110, 85, 130] : [80, 60, 105, 75, 90, 65],
            trend_failed: [0, 0, 1, 0, 0, 1],
          },
        ];
        if (swap) {
          // 模拟刷新时前两名排名互换，验证稳定 rowKey 下行 DOM 与子组件不重建、不闪烁
          const [first, second, ...rest] = modelRows;
          modelRows.splice(0, modelRows.length, second, first, ...rest);
        }
        const totalReq = modelRows.reduce((acc, row) => acc + row.requests, 0) + 8_936;
        return json({
          generated_at: "2026-12-01T11:20:00+08:00",
          capabilities: { "in-flight-requests": true },
          range: {
            key: url.searchParams.get("range") ?? "24h",
            start: "2026-11-30T11:20:00+08:00",
            end: "2026-12-01T11:20:00+08:00",
            previous_start: "2026-11-29T11:20:00+08:00",
            previous_end: "2026-11-30T11:20:00+08:00",
            step_seconds: 3600,
            timezone: "Asia/Shanghai",
          },
          summary: {
            current: {
              requests: totalReq,
              success: totalReq - 148,
              failed: 148,
              streaming: 11_900,
              success_rate: 99.0,
              total_tokens: 1_840_000_000 + bump * 80_000_000,
              output_tokens: 120_000_000,
              cached_tokens: 1_580_000_000,
              cache_hit_rate: 95.4,
              cost: 682.45 + bump * 35.2,
              latency_avg_ms: 1_840,
              first_token_avg_ms: 420,
            },
            previous: {
              requests: 12_100,
              success: 11_942,
              failed: 158,
              streaming: 9_800,
              success_rate: 98.7,
              total_tokens: 1_490_000_000,
              output_tokens: 96_000_000,
              cached_tokens: 1_240_000_000,
              cache_hit_rate: 94.2,
              cost: 590.1,
              latency_avg_ms: 2_050,
              first_token_avg_ms: 480,
            },
          },
          series: Array.from({ length: 12 }, (_, idx) => ({
            start: `2026-12-01T${String(idx).padStart(2, "0")}:00:00+08:00`,
            requests: 1_050 + idx * 45 + bump * 20,
            success: 1_040 + idx * 44 + bump * 20,
            failed: 10 + (idx % 3),
            success_rate: 98.8 + (idx % 3) * 0.2,
            total_tokens: 140_000_000 + idx * 5_000_000,
            cost: 52 + idx * 2.5,
            latency_avg_ms: 1_750 + (idx % 4) * 90,
            first_token_avg_ms: 390 + (idx % 3) * 35,
          })),
          latency: {
            coverage_start: "2026-11-30T11:20:00+08:00",
            bounds_ms: bounds,
            total: {
              samples: 14_820,
              avg_ms: 1_840,
              max_ms: 12_400,
              p50_ms: 1_420,
              p90_ms: 3_680,
              p95_ms: 4_820,
              p99_ms: 8_910,
              histogram,
            },
            first_token: {
              samples: 11_900,
              avg_ms: 420,
              max_ms: 1_900,
              p50_ms: 380,
              p90_ms: 690,
              p95_ms: 840,
              p99_ms: 1_260,
              histogram,
            },
          },
          models: {
            rows: modelRows,
            total: modelRows.length,
          },
          channels: {
            rows: [
              {
                key: "claude-main",
                label: "Claude Main",
                provider: "claude",
                auth_type: "oauth",
                requests: 8_420,
                failed: 60,
                success_rate: 99.29,
                trend: [600, 720, 740],
              },
              {
                key: "codex-main",
                label: "Codex Main",
                provider: "codex",
                auth_type: "oauth",
                requests: 6_400,
                failed: 88,
                success_rate: 98.63,
                trend: [500, 520, 580],
              },
            ],
            total: 2,
          },
          consumers: {
            rows: [
              {
                key: "eu:team",
                label: "核心研发",
                kind: "end_user",
                requests: 14_820,
                failed: 148,
                success_rate: 99.0,
              },
            ],
            total: 1,
          },
          heatmap: {
            start: "2026-11-25T00:00:00+08:00",
            days: 7,
            cells: [{ weekday: 1, hour: 11, requests: 1_240, failed: 12 }],
          },
          flows: {
            nodes: [
              { id: "consumer:eu:team", label: "核心研发", layer: "consumer" },
              { id: "model:claude-opus-4-6", label: "claude-opus-4-6", layer: "model" },
              { id: "channel:claude-main", label: "Claude Main", layer: "channel" },
            ],
            links: [
              { source: "consumer:eu:team", target: "model:claude-opus-4-6", requests: 8_420, tokens: 900_000 },
              { source: "model:claude-opus-4-6", target: "channel:claude-main", requests: 8_420, tokens: 900_000 },
            ],
          },
          recent_failures: [],
          filters: {
            models: modelRows.map((row) => ({ value: row.key, label: row.label, requests: row.requests })),
            channels: [{ value: "claude-main", label: "Claude Main", requests: 8_420, provider: "claude" }],
            consumers: [{ value: "eu:team", label: "核心研发", requests: 14_820, kind: "end_user" }],
          },
        });
      }

      if (url.pathname.endsWith("/usage/monitor/realtime")) {
        return json({
          points: Array.from({ length: 60 }, (_, idx) => ({
            start: `2026-12-01T10:${String(idx).padStart(2, "0")}:00+08:00`,
            requests: 18 + (idx % 7),
            success: 18 + (idx % 7),
          })),
          current_rpm: 24,
          peak_rpm: 46,
          current_tpm: 186_400,
          last_5m: { requests: 118, success: 117, success_rate: 99.15, latency_avg_ms: 1_620 },
        });
      }

      if (url.pathname.endsWith("/usage/monitor/in-flight")) {
        return json({
          total: 3,
          requests: [
            {
              request_id: "req-live-1",
              started_at: new Date(Date.now() - 4200).toISOString(),
              elapsed_ms: 4200,
              stage: "streaming",
              stage_elapsed_ms: 2100,
              model: "claude-opus-4-6",
              method: "POST",
              path: "/v1/messages",
              stream: true,
              attempt: 1,
              api_key_id: "key-0",
              api_key_name: "主力编码",
              account: { auth_id: "a1", label: "Claude Main", provider: "claude" },
            },
          ],
        });
      }

      return json({ items: [] });
    });

    await page.goto("/#/runtime/monitor");
    await expect(page.locator('.sn-nf[data-nf-style="roll"]').first()).toBeVisible({ timeout: 15_000 });
    expect(await page.locator('.sn-nf[data-nf-style="roll"]').count()).toBeGreaterThanOrEqual(18);
    expect(await page.locator('.sn-nf[data-nf-style="fade"]').count()).toBeGreaterThanOrEqual(6);

    await page.waitForTimeout(450);
    await maybeScreenshot(page, "03-monitor.png");

    // 滚动到「模型性能」卡片并校验三联动（ShareBar scaleX + 7 列轻量 NumberFlow + Sparkline Morphing）与零 "—" / "--"
    const modelSection = page.locator("section", { has: page.getByRole("heading", { name: /^模型性能/ }) }).first();
    await modelSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await maybeScreenshot(page, "04-monitor-model-performance.png");

    const beforeSnapshot = await page.evaluate(() => {
      const heading = Array.from(document.querySelectorAll("h3")).find((h) => h.textContent?.includes("模型性能"));
      const card = heading?.closest("section");
      const tr = Array.from(card?.querySelectorAll("tr[data-row-key]") ?? []).find((r) =>
        r.textContent?.includes("claude-opus-4-6"),
      ) as HTMLTableRowElement | undefined;
      const bar = tr?.querySelector("[data-share-bar-fill='true']") as HTMLElement | null;
      const svg = tr?.querySelector("svg[data-sparkline-morph='true']") as SVGSVGElement | null;
      const line = svg?.querySelector("[data-sparkline-line='true']") as SVGPathElement | null;
      const grad = svg?.querySelector("linearGradient") as SVGLinearGradientElement | null;
      (window as unknown as Record<string, unknown>).__item302Refs = { tr, bar, svg, line, grad };
      return {
        found: Boolean(tr && bar && svg && line && grad),
        cardText: card?.textContent ?? "",
        barTransform: bar?.style.transform ?? "",
        barClass: bar?.className ?? "",
        svgClass: svg?.getAttribute("class") ?? "",
        gradId: grad?.getAttribute("id") ?? "",
        lineD: line?.getAttribute("d") ?? "",
        nfCount: tr?.querySelectorAll(".sn-nf").length ?? 0,
        blurCount: tr?.querySelectorAll(".sn-nf-blur").length ?? 0,
      };
    });

    expect(beforeSnapshot.found).toBe(true);
    expect(beforeSnapshot.barTransform).toContain("scaleX(");
    expect(beforeSnapshot.barClass).not.toContain("quota-bar-grow");
    expect(beforeSnapshot.svgClass).not.toContain("monitor-sparkline-reveal");
    expect(beforeSnapshot.nfCount).toBeGreaterThanOrEqual(8);
    expect(beforeSnapshot.blurCount).toBe(0);
    // 整张「模型性能」卡片（含无生成速度样本的 gpt-5.6-terra）绝不出现 "—" 或 "--"
    expect(beforeSnapshot.cardText).not.toContain("—");
    expect(beforeSnapshot.cardText).not.toContain("--");

    // 触发刷新 + 切换时间范围（含排名互换与曲线变动）：验证无毛玻璃闪烁、DOM 100% 复用、Sparkline 真正 Path Morphing
    await page.getByRole("button", { name: "刷新" }).click();
    await page.waitForTimeout(80);
    // 刷新过程中绝不盖毛玻璃加载遮罩
    expect(await modelSection.locator(".backdrop-blur-\\[2px\\]").count()).toBe(0);

    // 等响应落盘并进入 Sparkline 400ms 形变窗口后采样中间帧，再等待收敛
    const midLineD = await page
      .waitForFunction(
        (prev) => {
          const refs = (window as unknown as Record<string, { line?: SVGPathElement }>)
            .__item302Refs;
          const d = refs?.line?.getAttribute("d") ?? "";
          return d && d !== prev ? d : false;
        },
        beforeSnapshot.lineD,
        { timeout: 1500 },
      )
      .then((h) => h.jsonValue() as Promise<string>);
    await page.waitForTimeout(500);

    // 再切一次时间范围「7 天」确认切换态同样零遮罩、DOM 零重建
    await page.getByRole("tab", { name: "7 天" }).click();
    await page.waitForTimeout(80);
    expect(await modelSection.locator(".backdrop-blur-\\[2px\\]").count()).toBe(0);
    await page.waitForTimeout(600);

    const afterSnapshot = await page.evaluate(() => {
      const heading = Array.from(document.querySelectorAll("h3")).find((h) => h.textContent?.includes("模型性能"));
      const card = heading?.closest("section");
      const tr = Array.from(card?.querySelectorAll("tr[data-row-key]") ?? []).find((r) =>
        r.textContent?.includes("claude-opus-4-6"),
      ) as HTMLTableRowElement | undefined;
      const bar = tr?.querySelector("[data-share-bar-fill='true']") as HTMLElement | null;
      const svg = tr?.querySelector("svg[data-sparkline-morph='true']") as SVGSVGElement | null;
      const line = svg?.querySelector("[data-sparkline-line='true']") as SVGPathElement | null;
      const grad = svg?.querySelector("linearGradient") as SVGLinearGradientElement | null;
      const refs = (window as unknown as Record<string, Record<string, unknown>>).__item302Refs;
      return {
        sameTr: Boolean(tr && tr === refs.tr),
        sameBar: Boolean(bar && bar === refs.bar),
        sameSvg: Boolean(svg && svg === refs.svg),
        sameLine: Boolean(line && line === refs.line),
        sameGradId: Boolean(grad && grad.getAttribute("id") === (refs.grad as Element)?.getAttribute("id")),
        barTransform: bar?.style.transform ?? "",
        lineD: line?.getAttribute("d") ?? "",
        cardText: card?.textContent ?? "",
      };
    });

    expect(afterSnapshot.sameTr).toBe(true);
    expect(afterSnapshot.sameBar).toBe(true);
    expect(afterSnapshot.sameSvg).toBe(true);
    expect(afterSnapshot.sameLine).toBe(true);
    expect(afterSnapshot.sameGradId).toBe(true);
    expect(afterSnapshot.barTransform).not.toBe(beforeSnapshot.barTransform);
    expect(midLineD).not.toBe(beforeSnapshot.lineD);
    expect(afterSnapshot.lineD).not.toBe(beforeSnapshot.lineD);
    expect(afterSnapshot.cardText).not.toContain("—");
    expect(afterSnapshot.cardText).not.toContain("--");
  });

  test("同一行里普通文字与四种 NumberFlow 格式基线一致、左缘对齐且不撑高行", async ({ page }) => {
    await seedAdminSession(page);
    await page.route("**/v0/**", async (route) => {
      const url = new URL(route.request().url());
      const json = (body: unknown) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
      if (url.pathname.endsWith("/auth/me")) return json({ principal: ADMIN_PRINCIPAL });
      if (url.pathname.endsWith("/config")) return json({ config: {} });
      return json({ items: [], total: 0 });
    });

    await page.goto("/#/runtime/logs");
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15_000 });

    const numberJsSource = readFileSync(
      fileURLToPath(new URL("../vendor/satin-ui/src/feedback/number.js", import.meta.url)),
      "utf8",
    );

    const result = await page.evaluate(async (source) => {
      const samples = ["$1,234.56", "12.3K", "97.4%", "1.7 GB"];
      const blobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      const { numberFlow } = await import(/* @vite-ignore */ blobUrl);
      URL.revokeObjectURL(blobUrl);

      const host = document.createElement("div");
      host.style.cssText =
        "position:fixed;top:120px;left:120px;z-index:99999;padding:16px;background:#fff;color:#1d1d1f;font-size:13px;line-height:20px;font-variant-numeric:lining-nums tabular-nums;";

      // 1. 对照行：纯普通文字，测自然行高与各文本左缘
      const plainRow = document.createElement("div");
      plainRow.style.cssText = "display:block;white-space:nowrap;";
      const plainSpans: Record<string, HTMLSpanElement> = {};
      const plainPrefix = document.createElement("span");
      plainPrefix.textContent = "普通文字 ";
      plainRow.append(plainPrefix);
      for (const s of samples) {
        const sp = document.createElement("span");
        sp.textContent = s;
        sp.style.marginRight = "12px";
        plainSpans[s] = sp;
        plainRow.append(sp);
      }

      // 2. 混合行：普通文字 + 4 个真实 numberFlow（分别在同一样式下渲染）
      const mixedRow = document.createElement("div");
      mixedRow.style.cssText = "display:block;white-space:nowrap;";
      const mixedPrefix = document.createElement("span");
      mixedPrefix.textContent = "普通文字 ";
      mixedRow.append(mixedPrefix);
      const nfMap: Record<string, HTMLElement> = {};
      for (const s of samples) {
        const nf = document.createElement("span");
        nf.style.marginRight = "12px";
        mixedRow.append(nf);
        numberFlow(nf, { value: 1234, format: () => s, style: "roll", reduced: () => false });
        nfMap[s] = nf;
      }

      host.append(plainRow, mixedRow);
      document.body.append(host);
      await document.fonts.ready;

      const cv = document.createElement("canvas").getContext("2d")!;
      const getFontMetrics = (el: Element) => {
        const cs = getComputedStyle(el);
        cv.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m = cv.measureText("Hg国");
        return { asc: m.fontBoundingBoxAscent, desc: m.fontBoundingBoxDescent };
      };

      const plainHeight = plainRow.getBoundingClientRect().height;
      const mixedHeight = mixedRow.getBoundingClientRect().height;

      const measureEl = (el: HTMLElement) => {
        const isNf = el.classList.contains("sn-nf");
        const { asc, desc } = getFontMetrics(el);
        if (!isNf) {
          const r = document.createRange();
          r.selectNodeContents(el);
          const rect = r.getBoundingClientRect();
          return {
            visualBase: rect.top + asc,
            left: rect.left,
            height: rect.height,
          };
        }
        const slots = [...el.querySelectorAll<HTMLElement>(".sn-nf-d, .sn-nf-c")];
        const first = slots[0];
        const fr = first.getBoundingClientRect();
        // 真实视觉基线：静态字符看 text range，数字槽看渲染伪元素所在行盒中心推算基线
        let visualBase = fr.top + (fr.height - (asc + desc)) / 2 + asc;
        if (first.classList.contains("sn-nf-c")) {
          const r = document.createRange();
          r.selectNodeContents(first);
          const tr = r.getBoundingClientRect();
          if (tr.height > 0) visualBase = tr.top + asc;
        }
        return {
          visualBase,
          left: el.getBoundingClientRect().left,
          height: el.getBoundingClientRect().height,
        };
      };

      const mixedBases: Record<string, number> = {
        普通文字: measureEl(mixedPrefix).visualBase,
      };
      const leftDiffs: Record<string, number> = {};
      const details: Record<string, unknown> = { 普通文字: mixedBases["普通文字"] };
      for (const s of samples) {
        const p = measureEl(plainSpans[s]);
        const n = measureEl(nfMap[s]);
        mixedBases[s] = n.visualBase;
        leftDiffs[s] = Math.abs(n.left - p.left);
        details[s] = {
          plainLeft: Math.round(p.left * 100) / 100,
          nfLeft: Math.round(n.left * 100) / 100,
          leftDiff: Math.round(leftDiffs[s] * 100) / 100,
          nfBase: Math.round(n.visualBase * 100) / 100,
          deltaFromText: Math.round((n.visualBase - mixedBases["普通文字"]) * 100) / 100,
        };
      }

      const vals = Object.values(mixedBases);
      let maxBaselineDiff = 0;
      for (let i = 0; i < vals.length; i++) {
        for (let j = i + 1; j < vals.length; j++) {
          maxBaselineDiff = Math.max(maxBaselineDiff, Math.abs(vals[i] - vals[j]));
        }
      }
      const maxLeftDiff = Math.max(...Object.values(leftDiffs));

      // 再单独验证纯 flex-row align-items: baseline 下的真实数字与普通文字偏移
      const flexRow = document.createElement("div");
      flexRow.style.cssText = "display:flex;align-items:baseline;gap:12px;margin-top:8px;white-space:nowrap;";
      const fp = document.createElement("span");
      fp.textContent = "普通文字";
      flexRow.append(fp);
      const fnfs: Record<string, HTMLElement> = {};
      for (const s of samples) {
        const nf = document.createElement("span");
        flexRow.append(nf);
        numberFlow(nf, { value: 1234, format: () => s, style: "roll", reduced: () => false });
        fnfs[s] = nf;
      }
      host.append(flexRow);
      const flexBase = measureEl(fp).visualBase;
      const flexDeltas: Record<string, number> = {};
      for (const s of samples) {
        flexDeltas[s] = Math.round(Math.abs(measureEl(fnfs[s]).visualBase - flexBase) * 100) / 100;
      }
      const maxFlexBaselineDiff = Math.max(...Object.values(flexDeltas));

      host.remove();
      return {
        plainHeight,
        mixedHeight,
        heightDelta: Math.round((mixedHeight - plainHeight) * 100) / 100,
        maxBaselineDiff: Math.round(maxBaselineDiff * 100) / 100,
        maxFlexBaselineDiff,
        maxLeftDiff: Math.round(maxLeftDiff * 100) / 100,
        details,
        flexDeltas,
      };
    }, numberJsSource);

    console.log("NumberFlow baseline probe:", JSON.stringify(result, null, 2));
    expect(result.heightDelta, "NumberFlow 不应撑高所在行").toBeLessThanOrEqual(0.5);
    expect(result.maxBaselineDiff, "五种内容基线两两相差应 ≤ 0.5px").toBeLessThanOrEqual(0.5);
    expect(result.maxFlexBaselineDiff, "flex baseline 下基线相差应 ≤ 0.5px").toBeLessThanOrEqual(0.5);
    expect(result.maxLeftDiff, "左缘与同内容普通文字相差应 ≤ 0.5px").toBeLessThanOrEqual(0.5);
  });
});
