import { EXPAND_COLUMN_WIDTH, minFitWidth } from "@code-proxy/ui";
import { act, renderHook } from "@testing-library/react";
import type { TFunction } from "i18next";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { buildRequestLogGridColumns } from "../requestLogGridColumns";
import { requestLogKeepThroughputKey, useRequestLogGridPrefs } from "../useRequestLogGridPrefs";

const TEST_GRID_ID = "request-logs-test.v3";
const PREFS_KEY = `cp-grid:${TEST_GRID_ID}:v1`;
const KEEP_KEY = requestLogKeepThroughputKey(TEST_GRID_ID);

const t = ((key: string) => key) as unknown as TFunction;

function defaultColumns() {
  return buildRequestLogGridColumns(t, {
    identity: "user",
    clients: "supported",
    now: Date.UTC(2026, 11, 1),
    onOpenContent: () => {},
  });
}

function renderPrefs(containerWidth: number, columns = defaultColumns()) {
  const clientWidthSpy = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockReturnValue(containerWidth);
  const host = document.createElement("div");
  document.body.appendChild(host);

  const rendered = renderHook(
    () => {
      const result = useRequestLogGridPrefs(TEST_GRID_ID, columns);
      useEffect(() => {
        result.containerRef.current = host;
      });
      // 让首个 useLayoutEffect 能拿到挂载好的容器节点。
      result.containerRef.current = host;
      return result;
    },
  );

  return {
    ...rendered,
    setWidth(nextWidth: number) {
      clientWidthSpy.mockReturnValue(nextWidth);
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
    },
    cleanup() {
      rendered.unmount();
      host.remove();
      clientWidthSpy.mockRestore();
    },
  };
}

describe("useRequestLogGridPrefs", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  test("默认列最小宽合计 1074，去掉吞吐后不大于 1003", () => {
    const columns = defaultColumns();
    const visibleDefault = columns.filter((column) => !column.defaultHidden);
    const withoutThroughput = visibleDefault.filter((column) => column.id !== "throughput");

    expect(minFitWidth(visibleDefault, 1, EXPAND_COLUMN_WIDTH)).toBe(1074);
    expect(minFitWidth(withoutThroughput, 1, EXPAND_COLUMN_WIDTH)).toBeLessThanOrEqual(1003);
  });

  test("窄屏隐藏费用时，存下的 hidden 不含 throughput，且宽屏吞吐仍可见", () => {
    const harness = renderPrefs(1003);
    try {
      expect(harness.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(true);

      act(() => {
        const next = new Set(harness.result.current.prefs.hiddenColumnIds);
        next.add("cost");
        harness.result.current.prefs.setHiddenColumnIds(next);
      });

      const stored = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}");
      expect(stored.hidden).toContain("cost");
      expect(stored.hidden).not.toContain("throughput");
      expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();

      harness.setWidth(1193);
      expect(harness.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(false);
    } finally {
      harness.cleanup();
    }
  });

  test("窄屏勾回吞吐后重新挂载仍显示；再隐藏时清除标记，宽屏下也隐藏", () => {
    const first = renderPrefs(1003);
    try {
      expect(first.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(true);

      act(() => {
        const next = new Set(first.result.current.prefs.hiddenColumnIds);
        next.delete("throughput");
        first.result.current.prefs.setHiddenColumnIds(next);
      });

      expect(window.localStorage.getItem(KEEP_KEY)).toBe("1");
      expect(first.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(false);
    } finally {
      first.cleanup();
    }

    const second = renderPrefs(1003);
    try {
      expect(second.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(false);

      act(() => {
        const next = new Set(second.result.current.prefs.hiddenColumnIds);
        next.add("throughput");
        second.result.current.prefs.setHiddenColumnIds(next);
      });

      expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();
      const stored = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}");
      expect(stored.hidden).toContain("throughput");

      second.setWidth(1193);
      expect(second.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(true);
    } finally {
      second.cleanup();
    }
  });

  test("预置 hidden=[total] 在窄屏仍自动收起吞吐；打开合计 Token 在 1091 也会收起", () => {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ hidden: ["total"] }));
    const narrow = renderPrefs(1003);
    try {
      expect(narrow.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(true);
    } finally {
      narrow.cleanup();
    }

    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ hidden: [] }));
    const medium = renderPrefs(1091);
    try {
      expect(medium.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(true);
    } finally {
      medium.cleanup();
    }
  });

  test("恢复默认视图会清除 keep 标记，窄屏下重新自动收起吞吐", () => {
    window.localStorage.setItem(KEEP_KEY, "1");
    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ hidden: ["total"] }));
    const harness = renderPrefs(1003);
    try {
      expect(harness.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(false);

      act(() => {
        harness.result.current.prefs.resetView();
      });

      expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();
      expect(window.localStorage.getItem(PREFS_KEY)).toBeNull();
      expect(harness.result.current.prefs.hiddenColumnIds.has("throughput")).toBe(true);
    } finally {
      harness.cleanup();
    }
  });
});
