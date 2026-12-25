import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setActiveCacheTenantId } from "../activeTenant";
import {
  PAGE_SNAPSHOT_MAX_AGE_MS,
  clearPageSnapshots,
  preparePageSnapshot,
  readPageSnapshot,
} from "../pageSnapshot";

describe("page snapshots", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T08:00:00Z"));
    clearPageSnapshots();
    setActiveCacheTenantId("tenant-a");
  });
  afterEach(() => {
    vi.useRealTimers();
    setActiveCacheTenantId(null);
  });

  test("returns what the last request stored, with its time", () => {
    preparePageSnapshot<number[]>("logs")([1, 2]);
    expect(readPageSnapshot<number[]>("logs")).toEqual({ data: [1, 2], savedAt: Date.now() });
    expect(readPageSnapshot("other")).toBeNull();
  });

  test("drops data that is too old to be worth showing", () => {
    preparePageSnapshot("logs")("rows");
    vi.advanceTimersByTime(60_000);
    expect(readPageSnapshot("logs", 30_000)).toBeNull();
    expect(readPageSnapshot("logs")?.data).toBe("rows");
    vi.advanceTimersByTime(PAGE_SNAPSHOT_MAX_AGE_MS);
    expect(readPageSnapshot("logs")).toBeNull();
  });

  test("keeps tenants apart", () => {
    const save = preparePageSnapshot("logs");
    setActiveCacheTenantId("tenant-b");
    // 发请求时还在 tenant-a，回来时已经切走：不能记到 tenant-b 名下。
    save("rows of a");
    expect(readPageSnapshot("logs")).toBeNull();
    setActiveCacheTenantId("tenant-a");
    expect(readPageSnapshot("logs")?.data).toBe("rows of a");
  });

  test("ignores requests that started before the last clear", () => {
    const save = preparePageSnapshot("logs");
    clearPageSnapshots();
    save("rows of the previous session");
    expect(readPageSnapshot("logs")).toBeNull();
  });

  test("keeps only the most recently stored pages", () => {
    for (let index = 0; index < 30; index += 1) preparePageSnapshot(`page-${index}`)(index);
    expect(readPageSnapshot("page-0")).toBeNull();
    expect(readPageSnapshot("page-29")?.data).toBe(29);
  });
});
