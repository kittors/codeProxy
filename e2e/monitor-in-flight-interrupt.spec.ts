import { expect, test, type Page } from "@playwright/test";

type Request = { id: string; startedAgoMs: number; stage: string; model: string; path: string; account: string };
type Snapshot = Request[];

const ACCOUNTS = ["alpha@example.com", "bravo@example.com", "charlie@example.com"];

const BASE: Snapshot = [
  { id: "r-old", startedAgoMs: 95_000, stage: "streaming", model: "gpt-6.1-sol", path: "/v1/chat/completions", account: ACCOUNTS[0] },
  { id: "r-mid", startedAgoMs: 40_000, stage: "streaming", model: "gpt-6.1-sol", path: "/v1/responses", account: ACCOUNTS[1] },
];

const ADD_ONE: Snapshot = [
  ...BASE,
  { id: "r-new", startedAgoMs: 800, stage: "upstream", model: "gpt-6.1-sol", path: "/v1/chat/completions", account: ACCOUNTS[0] },
];

const ADD_TWO: Snapshot = [
  ...ADD_ONE,
  { id: "r-newer", startedAgoMs: 400, stage: "preparing", model: "gpt-6.1-sol", path: "/v1/responses", account: ACCOUNTS[1] },
];

const DROP_IN: Snapshot = [
  ...BASE,
  { id: "r-drop", startedAgoMs: 800, stage: "upstream", model: "gpt-6.1-sol", path: "/v1/chat/completions", account: ACCOUNTS[2] },
];

function inFlightBody(snapshot: Snapshot) {
  const now = Date.now();
  return {
    requests: snapshot.map((item) => ({
      request_id: item.id,
      method: "POST",
      path: `/demo-group/cs_000000000000${item.path}`,
      started_at: new Date(now - item.startedAgoMs).toISOString(),
      elapsed_ms: item.startedAgoMs,
      stage: item.stage,
      stage_elapsed_ms: Math.max(0, item.startedAgoMs - 2_000),
      model: item.model,
      stream: true,
      attempt: 1,
      account: { auth_id: `${item.id}.json`, label: item.account, provider: "codex", group: "demo-group" },
      api_key_id: `key-${item.id}`,
      api_key_name: "demo-key",
    })),
    total: snapshot.length,
    generated_at: new Date(now).toISOString(),
  };
}

type RowSample = { key: string; opacity: number; top: number; height: number; mode: string };
type Frame = { t: number; card: number; rows: RowSample[] };

async function openMonitor(page: Page, state: { snapshot: Snapshot; queue: Snapshot[]; seq: number; routeTimes: number[] }) {
  await page.addInitScript(() => {
    const origSetInterval = window.setInterval.bind(window);
    const w = window as unknown as { __pollCallbacks?: (() => void)[] };
    w.__pollCallbacks = [];
    window.setInterval = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (ms === 5000 && typeof fn === "function") {
        const cb = () => (fn as (...a: unknown[]) => void)(...args);
        w.__pollCallbacks!.push(cb);
      }
      return origSetInterval(fn, ms, ...args);
    }) as typeof window.setInterval;
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
  });
  await page.route("**/v0/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/v0\/management/, "");
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/config") return json({});
    if (path === "/update/check") return json({ has_update: false });
    if (path === "/usage/monitor/overview") {
      return json({
        generated_at: new Date().toISOString(),
        range: { key: "24h", step_seconds: 3600, timezone: "Asia/Shanghai" },
        summary: { current: { requests: 120, success: 118, failed: 2 }, previous: { requests: 100 } },
        capabilities: { "in-flight-requests": true },
      });
    }
    if (path === "/usage/monitor/realtime") return json({ points: [] });
    if (path === "/usage/monitor/in-flight") {
      state.seq += 1;
      if (state.queue.length > 0) state.snapshot = state.queue.shift()!;
      state.routeTimes.push(Date.now());
      return json(inFlightBody(state.snapshot));
    }
    return json({ items: [], files: [], data: [], total: 0 });
  });
  await page.goto("/#/runtime/monitor");
  await page.setViewportSize({ width: 1470, height: 800 });
  await expect.poll(() => rowKeys(page)).toEqual(newestFirst(state.snapshot));
  await page
    .getByRole("heading", { name: /^在途请求/ })
    .locator("xpath=ancestor::section[1]")
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
}

const newestFirst = (snapshot: Snapshot) => [...snapshot].sort((a, b) => a.startedAgoMs - b.startedAgoMs).map((r) => r.id);

const rowKeys = (page: Page) =>
  page.evaluate(() => {
    const heading = [...document.querySelectorAll("h1,h2,h3,h4,[role=heading]")].find((el) => el.textContent?.startsWith("在途请求"));
    return [...(heading?.closest("section")?.querySelectorAll<HTMLElement>("tbody > tr[data-row-key]") ?? [])].map(
      (row) => row.dataset.rowKey,
    );
  });

/** 通过页面真实注册的 5 秒轮询回调立即触发一次拉取（无切后台卸载开销）。 */
async function triggerImmediatePoll(page: Page, state: { snapshot: Snapshot; seq: number }, next: Snapshot) {
  const beforeSeq = state.seq;
  state.snapshot = next;
  await page.evaluate(() => {
    const w = window as unknown as { __pollCallbacks?: (() => void)[] };
    for (const cb of w.__pollCallbacks ?? []) cb();
  });
  await expect.poll(() => state.seq, { timeout: 5_000 }).toBeGreaterThan(beforeSeq);
}

async function startSampling(page: Page, watchRemovedKey: string) {
  await page.evaluate((key) => {
    const heading = [...document.querySelectorAll("h1,h2,h3,h4,[role=heading]")].find((el) => el.textContent?.startsWith("在途请求"));
    const tbody = heading?.closest("section")?.querySelector("tbody");
    if (!tbody) throw new Error("in-flight tbody not found");
    const w = window as unknown as {
      __intFrames: Frame[];
      __intSampling: boolean;
      __intRemoved: string[];
      __intObs?: MutationObserver;
    };
    w.__intFrames = [];
    w.__intRemoved = [];
    w.__intSampling = true;
    w.__intObs?.disconnect();
    const obs = new MutationObserver((records) => {
      for (const rec of records) {
        for (const node of rec.removedNodes) {
          if (node instanceof HTMLElement && node.dataset.rowKey === key) w.__intRemoved.push(key);
        }
      }
    });
    obs.observe(tbody, { childList: true });
    w.__intObs = obs;
    const sample = (time: number) => {
      const section = heading!.closest("section") as HTMLElement;
      w.__intFrames.push({
        t: time,
        card: section.getBoundingClientRect().height,
        rows: [...tbody.querySelectorAll<HTMLElement>(":scope > tr[data-row-key]")].map((row) => {
          const box = row.getBoundingClientRect();
          const style = getComputedStyle(row);
          return {
            key: row.dataset.rowKey ?? "",
            opacity: Number(style.opacity),
            top: box.top,
            height: box.height,
            mode: row.dataset.leaving ? "leaving" : (row.dataset.entering ?? ""),
          };
        }),
      });
      if (w.__intSampling) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, watchRemovedKey);
}

async function stopSampling(page: Page): Promise<{ frames: Frame[]; removed: string[] }> {
  return page.evaluate(() => {
    const w = window as unknown as {
      __intFrames: Frame[];
      __intSampling: boolean;
      __intRemoved: string[];
      __intObs?: MutationObserver;
    };
    w.__intSampling = false;
    w.__intObs?.disconnect();
    return { frames: w.__intFrames, removed: w.__intRemoved };
  });
}

/** 在目标行出现前挂好观察器，挂上 entering="live" 约 100ms 后触发真实轮询回调，精准命中展开中段。 */
async function armInterrupt(page: Page, key: string, delayMs = 100) {
  await page.evaluate(
    ({ k, wait }) => {
      const w = window as unknown as {
        __intArmObs?: MutationObserver;
        __intArm?: { t0: number; h0: number; tVis: number };
        __pollCallbacks?: (() => void)[];
      };
      w.__intArmObs?.disconnect();
      delete w.__intArm;
      const heading = [...document.querySelectorAll("h1,h2,h3,h4,[role=heading]")].find((el) => el.textContent?.startsWith("在途请求"));
      const tbody = heading?.closest("section")?.querySelector("tbody");
      if (!tbody) throw new Error("in-flight tbody not found");
      const check = () => {
        if (w.__intArm) return;
        const row = tbody.querySelector<HTMLElement>(`:scope > tr[data-row-key="${k}"][data-entering="live"]`);
        if (!row) return;
        const t0 = performance.now();
        w.__intArm = { t0, h0: row.getBoundingClientRect().height, tVis: 0 };
        w.__intArmObs?.disconnect();
        window.setTimeout(() => {
          if (w.__intArm) w.__intArm.tVis = performance.now() - t0;
          for (const cb of w.__pollCallbacks ?? []) cb();
        }, wait);
      };
      const obs = new MutationObserver(check);
      obs.observe(tbody, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-entering"] });
      w.__intArmObs = obs;
    },
    { k: key, wait: delayMs },
  );
}

async function readArmInfo(page: Page): Promise<{ h0: number; tVis: number; dtWall: number }> {
  return page.evaluate(() => {
    const w = window as unknown as { __intArm?: { t0: number; h0: number; tVis: number } };
    if (!w.__intArm) return { h0: -1, tVis: -1, dtWall: -1 };
    return { h0: w.__intArm.h0, tVis: w.__intArm.tVis, dtWall: performance.now() - w.__intArm.t0 };
  });
}

function worstHeightStep(frames: Frame[]): number {
  let worst = 0;
  for (let i = 1; i < frames.length; i++) {
    const scale = Math.max(1, (frames[i].t - frames[i - 1].t) / (1000 / 60));
    for (const row of frames[i].rows) {
      const before = frames[i - 1].rows.find((item) => item.key === row.key);
      if (before) worst = Math.max(worst, Math.abs(row.height - before.height) / scale);
    }
  }
  return worst;
}

test("mid-animation refresh keeps entering row monotonic and prevents leaving row bounce", async ({ page }) => {
  test.setTimeout(60_000);
  const state = { snapshot: BASE, queue: [] as Snapshot[], seq: 0, routeTimes: [] as number[] };
  await openMonitor(page, state);
  const rowHeight = (await page.locator('tr[data-row-key="r-mid"]').boundingBox())!.height;

  // 场景 A：r-new 进场途中再来一行 r-newer，r-new 不被移除搬动、高度和透明度不回退
  await startSampling(page, "r-new");
  await armInterrupt(page, "r-new");
  const addSeq0 = state.seq;
  const addRoute0 = state.routeTimes.length;
  state.queue.push(ADD_ONE, ADD_TWO);
  await triggerImmediatePoll(page, state, state.snapshot);
  await expect.poll(() => state.seq, { timeout: 6_000 }).toBeGreaterThanOrEqual(addSeq0 + 2);
  await expect.poll(() => rowKeys(page), { timeout: 6_000 }).toEqual(newestFirst(ADD_TWO));
  const addArm = await readArmInfo(page);
  const addRouteGap = (state.routeTimes[addRoute0 + 1] ?? 0) - (state.routeTimes[addRoute0] ?? 0);
  await page.waitForTimeout(900);
  const addRun = await stopSampling(page);

  const newSeries = addRun.frames.flatMap((f) => f.rows.filter((r) => r.key === "r-new"));
  const firstNewIdx = addRun.frames.findIndex((f) => f.rows.some((r) => r.key === "r-new"));
  const firstNewerIdx = addRun.frames.findIndex((f) => f.rows.some((r) => r.key === "r-newer"));
  const addInterruptH =
    firstNewerIdx > 0 ? (addRun.frames[firstNewerIdx - 1].rows.find((r) => r.key === "r-new")?.height ?? -1) : -1;
  const addGapMs =
    firstNewIdx >= 0 && firstNewerIdx >= 0 ? addRun.frames[firstNewerIdx].t - addRun.frames[firstNewIdx].t : -1;
  expect(newSeries.length, "r-new sampled").toBeGreaterThan(10);
  let maxHeightDrop = 0;
  let maxOpacityDrop = 0;
  for (let i = 1; i < newSeries.length; i++) {
    maxHeightDrop = Math.max(maxHeightDrop, newSeries[i - 1].height - newSeries[i].height);
    maxOpacityDrop = Math.max(maxOpacityDrop, newSeries[i - 1].opacity - newSeries[i].opacity);
  }
  const addWorstStep = worstHeightStep(addRun.frames);
  console.log(
    `[interrupt-add] frames=${addRun.frames.length} rowH=${rowHeight.toFixed(1)} h0=${addArm.h0.toFixed(2)} tVis=${addArm.tVis.toFixed(1)}ms routeGap=${addRouteGap}ms frameGap=${addGapMs.toFixed(1)}ms interruptH=${addInterruptH.toFixed(2)} worstStep=${addWorstStep.toFixed(2)} r-new maxHDrop=${maxHeightDrop.toFixed(2)} maxOpDrop=${maxOpacityDrop.toFixed(3)} removed=${addRun.removed.length}`,
  );
  expect(addInterruptH, "r-new was interrupted before full height").toBeLessThan(rowHeight * 0.9);
  expect(addRun.removed, "r-new stays mounted during refresh").toEqual([]);
  expect(addWorstStep, "largest row height change per frame").toBeLessThan(rowHeight * 0.15);
  expect(maxHeightDrop, "r-new height never regresses").toBeLessThanOrEqual(0.5);
  expect(maxOpacityDrop, "r-new opacity never regresses").toBeLessThanOrEqual(0.02);
  expect(newSeries.at(-1)!.height).toBeGreaterThan(rowHeight - 1);
  expect(newSeries.at(-1)!.opacity).toBeGreaterThan(0.99);

  // 回到基线并等稳定
  await triggerImmediatePoll(page, state, BASE);
  await expect.poll(() => rowKeys(page), { timeout: 6_000 }).toEqual(newestFirst(BASE));
  await page.waitForTimeout(700);

  // 场景 B：r-drop 进场途中立即被去掉，高度只减不增直到 0 后移除（不先弹回 52px）
  await startSampling(page, "r-drop");
  await armInterrupt(page, "r-drop");
  const dropSeq0 = state.seq;
  const dropRoute0 = state.routeTimes.length;
  state.queue.push(DROP_IN, BASE);
  await triggerImmediatePoll(page, state, state.snapshot);
  await expect.poll(() => state.seq, { timeout: 6_000 }).toBeGreaterThanOrEqual(dropSeq0 + 2);
  await expect.poll(() => rowKeys(page), { timeout: 6_000 }).toEqual(newestFirst(BASE));
  const dropArm = await readArmInfo(page);
  const dropRouteGap = (state.routeTimes[dropRoute0 + 1] ?? 0) - (state.routeTimes[dropRoute0] ?? 0);
  await page.waitForTimeout(400);
  const dropRun = await stopSampling(page);

  const dropLeave = dropRun.frames.flatMap((f) =>
    f.rows.filter((r) => r.key === "r-drop" && r.mode === "leaving").map((r) => ({ t: f.t, ...r })),
  );
  const firstDropIdx = dropRun.frames.findIndex((f) => f.rows.some((r) => r.key === "r-drop"));
  const firstLeaveIdx = dropRun.frames.findIndex((f) => f.rows.some((r) => r.key === "r-drop" && r.mode === "leaving"));
  const prevDropH =
    firstLeaveIdx > 0 ? (dropRun.frames[firstLeaveIdx - 1].rows.find((r) => r.key === "r-drop")?.height ?? -1) : -1;
  const dropGapMs =
    firstDropIdx >= 0 && firstLeaveIdx >= 0 ? dropRun.frames[firstLeaveIdx].t - dropRun.frames[firstDropIdx].t : -1;
  expect(dropLeave.length, "r-drop leaving sampled").toBeGreaterThan(5);
  let maxLeaveGrow = 0;
  for (let i = 1; i < dropLeave.length; i++) {
    maxLeaveGrow = Math.max(maxLeaveGrow, dropLeave[i].height - dropLeave[i - 1].height);
  }
  const dropWorstStep = worstHeightStep(dropRun.frames);
  const leaveStartH = dropLeave[0].height;
  const leavePeakH = Math.max(...dropLeave.map((r) => r.height));
  const leaveEndH = dropLeave.at(-1)!.height;
  const midLeave = dropRun.frames
    .filter((f) => f.rows.some((r) => r.key === "r-drop" && r.mode === "leaving"))
    .flatMap((f) => f.rows.filter((r) => r.key === "r-mid").map((r) => r.top));
  const maxMidDown = midLeave.length > 0 ? Math.max(...midLeave) - midLeave[0] : 0;
  console.log(
    `[interrupt-drop] frames=${dropRun.frames.length} leaveSamples=${dropLeave.length} h0=${dropArm.h0.toFixed(2)} tVis=${dropArm.tVis.toFixed(1)}ms routeGap=${dropRouteGap}ms frameGap=${dropGapMs.toFixed(1)}ms prevH=${prevDropH.toFixed(2)} startH=${leaveStartH.toFixed(2)} peakH=${leavePeakH.toFixed(2)} endH=${leaveEndH.toFixed(2)} maxGrow=${maxLeaveGrow.toFixed(2)} worstStep=${dropWorstStep.toFixed(2)} midDown=${maxMidDown.toFixed(2)} leaveHead=[${dropLeave.slice(0, 6).map((r) => r.height.toFixed(1)).join(",")}]`,
  );
  expect(prevDropH, "r-drop was interrupted mid-expand").toBeGreaterThan(rowHeight * 0.1);
  expect(leaveStartH, "r-drop was interrupted before full height").toBeLessThan(rowHeight * 0.9);
  expect(leaveStartH, "r-drop does not jump up at leave transition").toBeLessThanOrEqual(prevDropH + 0.5);
  expect(leavePeakH, "r-drop never bounces above interrupted height").toBeLessThanOrEqual(leaveStartH + 0.5);
  expect(maxLeaveGrow, "r-drop height only shrinks").toBeLessThanOrEqual(0.5);
  expect(leaveEndH, "r-drop folds all the way down").toBeLessThan(2);
  expect(dropWorstStep, "largest row height change per frame").toBeLessThan(rowHeight * 0.15);
  expect(maxMidDown, "r-mid never drops down before going back up").toBeLessThanOrEqual(0.5);
});
