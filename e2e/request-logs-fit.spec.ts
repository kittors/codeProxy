import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/**
 * 请求日志的默认列在常见笔记本宽度下一屏放下：
 *
 * - 窗口 ≥1366（侧栏展开）：默认列全部进表格框、没有横向滚动；吞吐、费用、Agent、Token 都直接可见，
 *   不被右侧冻结的「状态」列压住。
 * - 1280 宽或 1366 下额外打开「合计 Token」：放不下全部列时自动收起「吞吐」列，不把自动收起写进
 *   cp-grid:* 存储；用户在视图菜单或表头菜单操作别的列不会误伤吞吐；手动勾回吞吐后尊重选择并持久化。
 * - 渠道名、第二行认证方式与厂商用 Range 逐字测量真正可见字符数（扣掉省略号宽度），不用 DOM 原文猜。
 * - 旧表格存下的列宽不能把新默认布局撑宽。
 * - 更窄的窗口允许横向滚动，但冻结列朝向滚动内容的一侧有柔和阴影。
 */

type Row = Record<string, unknown>;

const PREFS_KEY = "cp-grid:request-logs.v3:v1";
const KEEP_KEY = "cp-grid:request-logs.v3:keep-throughput";

function logRows(): Row[] {
  const clients = [
    ["claude-code", "2.1.3", "claude-cli/2.1.3 (external, cli)"],
    ["codex-desktop", "0.62.0", "codex_desktop/0.62.0 (Mac OS 15.1.1; arm64)"],
    ["", "", ""],
  ] as const;
  return Array.from({ length: 30 }, (_, index) => {
    const [clientName, clientVersion, userAgent] = clients[index % clients.length];
    const isLongProviderRow = index === 2;
    return {
      id: 4000 + index,
      timestamp: new Date(Date.UTC(2026, 10, 17, 8, 59 - index)).toISOString(),
      api_key: "sk-tes***l-qa",
      api_key_id: `qa-key-${index % 3}`,
      api_key_name: `QA ${index % 3}`,
      model: index % 2 ? "claude-sonnet-5-5-20261001" : "gpt-5.1-codex-max",
      source: "openai",
      channel_name: index % 2 ? "Anthropic main pool (Tokyo)" : "OpenAI fallback relay",
      provider: isLongProviderRow ? "antigravity" : index % 2 ? "claude" : "openai",
      auth_type: isLongProviderRow ? "oauth" : index % 2 ? "oauth" : "api",
      auth_index: `auth-${index}`,
      failed: index === 4,
      streaming: index % 3 !== 1,
      latency_ms: 900 + index * 4100,
      first_token_ms: 120 + index * 300,
      input_tokens: 120_000 + index * 9_910,
      output_tokens: 3_000 + index * 170,
      reasoning_tokens: 0,
      cached_tokens: index * 4_000,
      cache_read_tokens: index * 4_000,
      cache_write_tokens: 0,
      prompt_tokens: 120_000 + index * 9_910,
      total_tokens: 123_000 + index * 10_080,
      cost: 0.12 + index * 0.01,
      has_content: true,
      client_name: clientName,
      client_version: clientVersion,
      user_agent: userAgent,
    };
  });
}

async function openRequestLogs(page: Page, init?: () => void) {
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
  if (init) await page.addInitScript(init);
  await page.route("**/v0/management/**", async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname.endsWith("/usage/logs")) {
      const items = logRows();
      return json({
        items,
        total: items.length,
        page: 1,
        size: 50,
        capabilities: { "api-key-id-filters": true, "loop-guard": true, "request-log-clients": true },
        filters: {
          api_key_ids: ["qa-key-0", "qa-key-1", "qa-key-2"],
          api_key_id_names: { "qa-key-0": "QA 0", "qa-key-1": "QA 1", "qa-key-2": "QA 2" },
          models: ["gpt-5.1-codex-max", "claude-sonnet-5-5-20261001"],
          channels: ["OpenAI fallback relay", "Anthropic main pool (Tokyo)"],
          statuses: ["success", "failed"],
          guard_kinds: [],
          client_names: ["claude-code", "codex-desktop", "__unknown__"],
          client_name_counts: { "claude-code": 10, "codex-desktop": 10, __unknown__: 10 },
        },
        stats: { total: items.length, success_rate: 96.7, total_tokens: 9_000_000, total_cost: 12.5 },
      });
    }
    if (url.pathname.endsWith("/config")) return json({ config: {} });
    return json({ items: [] });
  });
  await page.goto("/#/runtime/request-logs");
  await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });
  // 等行浮入动画与列宽测量走完。
  await page.waitForTimeout(600);
}

/** 表体视口的横向溢出量，以及几列表头相对视口、右侧冻结区的位置。 */
const measure = (page: Page) =>
  page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>(".sn-tbl-sc");
    if (!viewport) throw new Error("grid viewport missing");
    const rect = viewport.getBoundingClientRect();
    const header = (id: string) =>
      document.querySelector(`.sn-tbl-wrap thead th[data-col="${id}"]`)?.getBoundingClientRect() ?? null;
    const status = header("status");
    const columns = Object.fromEntries(
      ["agent", "tokens", "latency", "throughput", "cost"].map((id) => {
        const box = header(id);
        return [
          id,
          box
            ? {
                insideViewport: box.left >= rect.left - 0.5 && box.right <= rect.right + 0.5,
                clearOfPinned: status ? box.right <= status.left + 0.5 : true,
              }
            : null,
        ];
      }),
    );
    return { overflowX: viewport.scrollWidth - viewport.clientWidth, columns };
  });

const saveShotIfEnabled = async (page: Page, filename: string) => {
  if (process.env.SAVE_REQUEST_LOG_SHOTS !== "1") return;
  const dir = path.resolve("test-results/request-logs");
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, filename) });
};

for (const [width, height] of [
  [1470, 800],
  [1440, 900],
  [1366, 768],
]) {
  test(`${width}×${height}：请求日志默认列一屏放下，吞吐、费用、Agent、Token 都直接可见`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openRequestLogs(page);
    const state = await measure(page);
    expect(state.overflowX).toBeLessThanOrEqual(1);
    for (const [id, column] of Object.entries(state.columns)) {
      expect(column, `${id} 列应在表格里`).not.toBeNull();
      expect(column?.insideViewport, `${id} 列表头整个在可视区里`).toBe(true);
      expect(column?.clearOfPinned, `${id} 列没被右侧冻结列压住`).toBe(true);
    }
    // 没有溢出时右侧冻结列不画阴影（没有东西在它下面）。
    const shadow = await page
      .locator('.sn-tbl-wrap thead th[data-col="status"]')
      .evaluate((node) => getComputedStyle(node, "::before").opacity);
    expect(shadow).toBe("0");

    if (width === 1470) {
      await saveShotIfEnabled(page, "1470-default.png");
      if (process.env.SAVE_REQUEST_LOG_SHOTS === "1") {
        const headers = await page.evaluate(() =>
          [...document.querySelectorAll(".sn-tbl-wrap thead th[data-col]")].map((th) => ({
            col: th.getAttribute("data-col"),
            text: (th.textContent || "").trim(),
            width: Math.round(th.getBoundingClientRect().width * 100) / 100,
          })),
        );
        console.log(`AFTER_1470=${JSON.stringify(headers)}`);
      }
    }
  });
}

test("1280×720：自动收起吞吐列，逐字测量渠道与第二行可读、模型与用户名完整、无横滚且刷新不闪现", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openRequestLogs(page, () => {
    // 记录吞吐列表头在加载期间是否曾经出现（防止先渲染再收起导致闪烁）。
    const seen = { throughputAppeared: false };
    (window as unknown as { __rlSeen: typeof seen }).__rlSeen = seen;
    const check = () => {
      if (document.querySelector('.sn-tbl-wrap thead th[data-col="throughput"]')) {
        seen.throughputAppeared = true;
      }
    };
    const observer = new MutationObserver(check);
    document.addEventListener("DOMContentLoaded", () => {
      check();
      observer.observe(document.documentElement, { childList: true, subtree: true });
    });
  });

  const state = await measure(page);
  expect(state.overflowX).toBeLessThanOrEqual(1);
  expect(state.columns.throughput, "默认 1280 下吞吐列应自动收起").toBeNull();
  expect(
    await page.evaluate(
      () => (window as unknown as { __rlSeen: { throughputAppeared: boolean } }).__rlSeen.throughputAppeared,
    ),
    "1280 刷新期间吞吐列不应先出现再消失",
  ).toBe(false);
  for (const id of ["agent", "tokens", "latency", "cost"]) {
    expect(state.columns[id]?.insideViewport, `${id} 列表头整个在可视区里`).toBe(true);
    expect(state.columns[id]?.clearOfPinned, `${id} 列没被右侧冻结列压住`).toBe(true);
  }

  const read = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas 2d context missing");

    const ellipsisWidth = (el: Element): number => {
      const style = getComputedStyle(el);
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return ctx.measureText("…").width;
    };

    const clipRightEdge = (el: Element): number => {
      let limit = el.getBoundingClientRect().right;
      const td = el.closest("td");
      if (td) {
        const tdStyle = getComputedStyle(td);
        const tdContentRight =
          td.getBoundingClientRect().right -
          (Number.parseFloat(tdStyle.borderRightWidth) || 0) -
          (Number.parseFloat(tdStyle.paddingRight) || 0);
        limit = Math.min(limit, tdContentRight);
      }
      let cur = el.parentElement;
      while (cur && cur !== td) {
        const st = getComputedStyle(cur);
        if (st.overflowX !== "visible") {
          const right =
            cur.getBoundingClientRect().right - (Number.parseFloat(st.borderRightWidth) || 0);
          limit = Math.min(limit, right);
        }
        cur = cur.parentElement;
      }
      return limit;
    };

    const measureSpan = (span: Element | null) => {
      if (!span) return null;
      const textNodes: Text[] = [];
      const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if ((node.nodeValue ?? "").length > 0) textNodes.push(node as Text);
        node = walker.nextNode();
      }
      const chars: Array<{ ch: string; right: number }> = [];
      const range = document.createRange();
      for (const textNode of textNodes) {
        const value = textNode.nodeValue ?? "";
        let offset = 0;
        for (const ch of value) {
          range.setStart(textNode, offset);
          range.setEnd(textNode, offset + ch.length);
          const rect = range.getBoundingClientRect();
          chars.push({ ch, right: rect.right });
          offset += ch.length;
        }
      }
      const fullText = chars.map((item) => item.ch).join("").trim();
      const limit = clipRightEdge(span);
      const lastRight = chars.length > 0 ? chars[chars.length - 1].right : span.getBoundingClientRect().left;
      // 用 Range 实际右缘判定是否裁切，不用取整的 scrollWidth。
      const clipped = lastRight > limit + 0.05;
      const style = getComputedStyle(span);
      const usesEllipsis = clipped && style.textOverflow === "ellipsis";
      const cutoff = usesEllipsis ? limit - ellipsisWidth(span) : limit;
      let visible = 0;
      for (const item of chars) {
        if (item.right <= cutoff + 0.05) visible += 1;
        else break;
      }
      return { text: fullText, total: chars.length, visible, clipped };
    };

    const rows = [...document.querySelectorAll("tr[data-row-key]")];
    const firstRow = rows[0];
    if (!firstRow) throw new Error("row missing");

    const identity = measureSpan(firstRow.querySelector('td[data-col="identity"] span.truncate'));
    const model = measureSpan(firstRow.querySelector('td[data-col="model"] span.truncate'));

    const channels = rows.map((tr, index) => {
      const td = tr.querySelector('td[data-col="channel"]');
      if (!td) throw new Error(`row ${index} missing channel cell`);
      const nameSpan = td.querySelector("span.text-sm");
      const secondarySpans = [...td.querySelectorAll(".text-2xs > span:not([aria-hidden='true'])")];
      return {
        index,
        rowId: tr.getAttribute("data-row-key"),
        name: measureSpan(nameSpan),
        auth: measureSpan(secondarySpans[0] ?? null),
        provider: measureSpan(secondarySpans[1] ?? null),
      };
    });

    const codexRow = rows.find((tr) =>
      tr.querySelector('td[data-col="agent"]')?.textContent?.includes("Codex App"),
    );
    const codexSpan = codexRow
      ? [...codexRow.querySelectorAll('td[data-col="agent"] span.truncate')].find((el) =>
          el.textContent?.includes("Codex App"),
        ) ?? null
      : null;

    return { identity, model, channels, codex: measureSpan(codexSpan) };
  });

  expect(read.identity?.clipped, "用户名完整显示").toBe(false);
  expect(read.model?.clipped, "模型名完整显示").toBe(false);
  expect(read.codex?.clipped, "Codex App 完整显示").toBe(false);
  if (process.env.SAVE_REQUEST_LOG_SHOTS === "1") {
    console.log(
      `VISIBLE_CHANNELS_1280=${JSON.stringify(read.channels.slice(0, 4))}`,
    );
  }
  for (const row of read.channels) {
    expect.soft(
      row.name?.visible ?? 0,
      `第 ${row.index + 1} 行（${row.rowId}）渠道名「${row.name?.text}」可见字符应 >= 8`,
    ).toBeGreaterThanOrEqual(8);
    expect.soft(
      row.auth?.visible ?? 0,
      `第 ${row.index + 1} 行（${row.rowId}）认证方式「${row.auth?.text}」可见字符应 >= 3`,
    ).toBeGreaterThanOrEqual(3);
    expect.soft(
      row.provider?.visible ?? 0,
      `第 ${row.index + 1} 行（${row.rowId}）厂商「${row.provider?.text}」可见字符应 >= 3`,
    ).toBeGreaterThanOrEqual(3);
  }
  await saveShotIfEnabled(page, "1280-default.png");

  // 展开行里仍能看到完整的吞吐指标。
  await page.locator("tr[data-row-key]").first().locator("button.sn-tbl-exp-btn, td.sn-tbl-exp button").first().click();
  await expect(page.locator("tr.sn-tbl-exp-row, .sn-tbl-wrap").getByText(/tok\/s/).first()).toBeVisible();
});

test("1280×720：视图菜单隐藏「费用」不把吞吐写入存储，切到 1470 后吞吐仍可见", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openRequestLogs(page);
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toHaveCount(0);

  await page.getByRole("button", { name: /视图/ }).click();
  await page.getByRole("checkbox", { name: "费用" }).click();
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="cost"]')).toHaveCount(0);

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), PREFS_KEY);
  expect(stored.hidden).toContain("cost");
  expect(stored.hidden).not.toContain("throughput");
  expect(await page.evaluate((key) => localStorage.getItem(key), KEEP_KEY)).toBeNull();

  await page.setViewportSize({ width: 1470, height: 800 });
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toBeVisible();
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="cost"]')).toHaveCount(0);
});

test("1280×720：表头菜单隐藏「Agent」不把吞吐写入存储，切到 1470 后吞吐仍可见", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openRequestLogs(page);
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toHaveCount(0);

  const agentHeader = page.locator('.sn-tbl-wrap thead th[data-col="agent"]');
  await agentHeader.hover();
  await agentHeader.getByRole("button", { name: "筛选「Agent」" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "隐藏此列" }).click();
  await expect(agentHeader).toHaveCount(0);

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), PREFS_KEY);
  expect(stored.hidden).toContain("agent");
  expect(stored.hidden).not.toContain("throughput");
  expect(await page.evaluate((key) => localStorage.getItem(key), KEEP_KEY)).toBeNull();

  await page.setViewportSize({ width: 1470, height: 800 });
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toBeVisible();
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="agent"]')).toHaveCount(0);
});

test("预置 hidden=[total] 打开 1280：仍自动收起吞吐且无横滚", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openRequestLogs(page, () => {
    localStorage.setItem("cp-grid:request-logs.v3:v1", JSON.stringify({ hidden: ["total"] }));
  });
  const state = await measure(page);
  expect(state.columns.throughput).toBeNull();
  expect(state.overflowX).toBeLessThanOrEqual(1);
});

test("预置 hidden=[] 打开 1366：放不下合计 Token 时自动收起吞吐且无横滚", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openRequestLogs(page, () => {
    localStorage.setItem("cp-grid:request-logs.v3:v1", JSON.stringify({ hidden: [] }));
  });
  const state = await measure(page);
  expect(state.columns.throughput).toBeNull();
  expect(state.overflowX).toBeLessThanOrEqual(1);
});

test("1280×720：勾回吞吐后刷新仍可见，恢复默认视图后重新收起", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openRequestLogs(page);
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toHaveCount(0);

  await page.getByRole("button", { name: /视图/ }).click();
  await page.getByRole("checkbox", { name: "吞吐" }).click();
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), KEEP_KEY)).toBe("1");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // 等视图菜单淡出动画结束，避免半透明浮层遮住表头。
  await page.waitForTimeout(350);
  await saveShotIfEnabled(page, "1280-throughput-on.png");

  await page.reload();
  await expect(page.locator("tr[data-row-key]").first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(400);
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toBeVisible();

  await page.getByRole("button", { name: /视图/ }).click();
  await page.getByRole("button", { name: /恢复默认视图/ }).click();
  await expect(page.locator('.sn-tbl-wrap thead th[data-col="throughput"]')).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), KEEP_KEY)).toBeNull();
});

test("旧表格存下的列宽不会把新默认布局撑宽", async ({ page }) => {
  await page.setViewportSize({ width: 1470, height: 800 });
  await openRequestLogs(page, () => {
    // 旧 DataTable 在 request-logs 这个 id 下存的实际像素列宽与列顺序（14.4px 根字号）。
    localStorage.setItem(
      "codeProxy.dataTable.columnWidths.v3.request-logs",
      JSON.stringify({ model: 540, channel: 420, timestamp: 200 }),
    );
    localStorage.setItem(
      "codeProxy.dataTable.columnOrder.v1.request-logs",
      JSON.stringify(["status", "cost", "model", "channel"]),
    );
  });
  const state = await measure(page);
  expect(state.overflowX).toBeLessThanOrEqual(1);
  const order = await page
    .locator(".sn-tbl-wrap thead th[data-col]")
    .evaluateAll((cells) => cells.map((cell) => cell.getAttribute("data-col")));
  expect(order.slice(0, 4)).toEqual(["time", "identity", "model", "channel"]);
  const stored = await page.evaluate((key) => localStorage.getItem(key), PREFS_KEY);
  expect(stored === null || !JSON.parse(stored).widths).toBe(true);
});

test("1024 窄屏允许横向滚动，冻结列朝向滚动内容的一侧有柔和阴影且不遮挡相邻列文字", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await openRequestLogs(page);
  const viewport = page.locator(".sn-tbl-sc").first();
  expect(await viewport.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeGreaterThan(1);
  const pinEdge = (selector: string, pseudo: "::before" | "::after") =>
    page.locator(selector).first().evaluate((node, p) => {
      const style = getComputedStyle(node, p);
      return { opacity: style.opacity, width: style.width, boxShadow: style.boxShadow };
    }, pseudo);

  // 起点：右侧冻结列下面压着内容，1px 细线 + 柔雾投影亮起（无旧版 22px 白色遮罩）；左侧还没滚开，不亮。
  await expect.poll(() => pinEdge('.sn-tbl-wrap thead th[data-col="status"]', "::before")).toMatchObject({
    opacity: "1",
    width: "1px",
  });
  await expect.poll(() => pinEdge('.sn-tbl-wrap tbody td[data-col="status"]', "::before")).toMatchObject({
    opacity: "1",
    width: "1px",
  });
  expect((await pinEdge('.sn-tbl-wrap tbody td[data-col="status"]', "::before")).boxShadow).not.toBe("none");
  await expect.poll(() => pinEdge('.sn-tbl-wrap thead th[data-col="time"]', "::after")).toMatchObject({
    opacity: "0",
  });

  // 滚到中间：两侧都亮。
  await viewport.evaluate((node) => {
    node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
    node.dispatchEvent(new Event("scroll"));
  });
  await expect.poll(() => pinEdge('.sn-tbl-wrap thead th[data-col="time"]', "::after")).toMatchObject({
    opacity: "1",
    width: "1px",
  });
  await expect.poll(() => pinEdge('.sn-tbl-wrap thead th[data-col="status"]', "::before")).toMatchObject({
    opacity: "1",
    width: "1px",
  });

  // 滚到底：右侧冻结列下面没有内容了，阴影熄掉。
  await viewport.evaluate((node) => {
    node.scrollLeft = node.scrollWidth;
    node.dispatchEvent(new Event("scroll"));
  });
  await expect.poll(() => pinEdge('.sn-tbl-wrap thead th[data-col="status"]', "::before")).toMatchObject({
    opacity: "0",
  });
});

test("横着滚的时候，展开的详情钉在原处，一像素都不跟着动", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await openRequestLogs(page);
  await page.locator(".sn-tbl tbody .sn-exp").first().click();
  const viewport = page.locator(".sn-tbl-sc").first();
  const detail = page.locator(".sn-tbl-detail:not([hidden]) .sn-tbl-detail-in").first();
  await expect(detail).toBeVisible();
  const at = async (part: number) => {
    await viewport.evaluate((node, share) => {
      node.scrollLeft = (node.scrollWidth - node.clientWidth) * share;
    }, part);
    const box = await detail.boundingBox();
    return [box?.x, box?.width];
  };
  const start = await at(0);
  // 两头各取一点：以前格子自己的内边距会让它在刚滚开和快到头时各跳 16 像素。
  for (const part of [0.03, 0.5, 0.97, 1]) expect(await at(part)).toEqual(start);
  // 整个面板都在可视宽度里，右边不会被切掉一截。
  const frame = await viewport.boundingBox();
  expect(start[1]).toBeLessThanOrEqual((frame?.width ?? 0) + 0.5);
});
