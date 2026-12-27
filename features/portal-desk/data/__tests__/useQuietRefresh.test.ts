import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useQuietRefresh } from "../useQuietRefresh";

const show = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useQuietRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  test("前台每分钟读一次，一次没成也照样有下一次", async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(true);
    renderHook(() => useQuietRefresh(run, "a"));
    await pass(59_000);
    expect(run).not.toHaveBeenCalled();
    await pass(1_000);
    expect(run).toHaveBeenCalledTimes(1);
    await pass(60_000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  test("放到后台就不读，切回来时数据旧了马上补一次", async () => {
    const run = vi.fn().mockResolvedValue(true);
    renderHook(() => useQuietRefresh(run, "a"));
    show("hidden");
    await pass(10 * 60_000);
    expect(run).not.toHaveBeenCalled();
    show("visible");
    expect(run).toHaveBeenCalledTimes(1);
    // 刚读过，来回切两下不再问。
    await pass(1_000);
    show("hidden");
    show("visible");
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("停着的时候不读，换了内容从头计时", async () => {
    const run = vi.fn().mockResolvedValue(true);
    const { rerender } = renderHook(({ on, scope }) => useQuietRefresh(on ? run : null, scope), {
      initialProps: { on: true, scope: "a" },
    });
    await pass(50_000);
    rerender({ on: true, scope: "b" });
    await pass(50_000);
    expect(run).not.toHaveBeenCalled();
    rerender({ on: false, scope: "b" });
    await pass(5 * 60_000);
    expect(run).not.toHaveBeenCalled();
  });
});
