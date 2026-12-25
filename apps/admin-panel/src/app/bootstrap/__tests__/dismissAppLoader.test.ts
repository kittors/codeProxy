import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { dismissAppLoader } from "../dismissAppLoader";

const mountLoader = () => {
  document.body.innerHTML = '<div id="app-loader"></div>';
  return document.getElementById("app-loader")!;
};
const paintedAt = (startTime: number | null) => {
  performance.getEntriesByName = vi.fn(() =>
    startTime === null ? [] : [{ startTime } as PerformanceEntry],
  );
};
const isFading = (loader: HTMLElement) => loader.classList.contains("fade-out");

describe("dismissAppLoader", () => {
  const original = performance.getEntriesByName;
  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    vi.advanceTimersByTime(1000);
  });
  afterEach(() => {
    vi.useRealTimers();
    performance.getEntriesByName = original;
    document.body.innerHTML = "";
  });

  test("加载画面刚露面就就绪了：补足停留时间再淡出，期间重复调用不会提前撤", () => {
    const loader = mountLoader();
    paintedAt(950);
    dismissAppLoader();
    vi.advanceTimersByTime(100);
    dismissAppLoader();
    expect(isFading(loader)).toBe(false);
    vi.advanceTimersByTime(30);
    expect(isFading(loader)).toBe(true);
    vi.advanceTimersByTime(500);
    expect(document.getElementById("app-loader")).toBeNull();
  });

  test.each([
    ["已经看了一会儿", 400],
    ["还没画出来", null],
  ])("%s：不额外等", (_name, startTime) => {
    const loader = mountLoader();
    paintedAt(startTime);
    dismissAppLoader();
    expect(isFading(loader)).toBe(true);
  });
});
