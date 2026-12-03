import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MonitorSparkline } from "../components/MonitorSparkline";

function setReducedMotion(matches: boolean) {
  window.matchMedia = ((query: string) =>
    ({
      matches: query.includes("prefers-reduced-motion") ? matches : false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
}

describe("MonitorSparkline SVG path morphing", () => {
  let rafQueue: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let cancelSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setReducedMotion(false);
    rafQueue = new Map();
    nextRafId = 1;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      rafQueue.delete(id);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function stepRaf(timestamp: number) {
    const callbacks = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of callbacks) cb(timestamp);
  }

  test("keeps svg, gradient id, and paths stably mounted and morphs via rAF across updates", () => {
    const { container, rerender } = render(
      <MonitorSparkline values={[10, 20, 30, 40]} color="#3b82f6" label="requests" />,
    );

    const svg = container.querySelector("svg")!;
    const gradient = container.querySelector("linearGradient")!;
    const line = container.querySelector("[data-sparkline-line='true']")!;
    const area = container.querySelector("[data-sparkline-area='true']")!;

    expect(svg).toBeInTheDocument();
    // 绝不挂会导致闪烁重播的入场动画类
    expect(svg.getAttribute("class")).not.toContain("monitor-sparkline-reveal");
    const initialGradientId = gradient.getAttribute("id");
    const initialLineD = line.getAttribute("d")!;
    expect(initialLineD.startsWith("M ")).toBe(true);

    // 更换不同长度的新序列，触发 SVG Path Morphing
    rerender(
      <MonitorSparkline values={[100, 10, 90, 5, 80, 15]} color="#3b82f6" label="requests" />,
    );

    // DOM 引用与渐变 ID 保持完全一致
    expect(container.querySelector("svg")).toBe(svg);
    expect(container.querySelector("linearGradient")?.getAttribute("id")).toBe(initialGradientId);
    expect(container.querySelector("[data-sparkline-line='true']")).toBe(line);
    expect(container.querySelector("[data-sparkline-area='true']")).toBe(area);
    expect(rafQueue.size).toBe(1);

    // 首帧（t = 0）：仍位于起始曲线附近
    act(() => stepRaf(1000));
    const startD = line.getAttribute("d")!;
    expect(startD).toBe(initialLineD);

    // 中间帧（t = 160ms）：路径处于起止之间
    act(() => stepRaf(1160));
    const midD = line.getAttribute("d")!;
    expect(midD).not.toBe(initialLineD);

    // 结束帧（t = 450ms >= 400ms）：收敛至终态并停止 rAF
    act(() => stepRaf(1450));
    const endD = line.getAttribute("d")!;
    expect(endD).not.toBe(midD);
    expect(rafQueue.size).toBe(0);
  });

  test("continues smoothly from the current interpolated frame when interrupted mid-morph", () => {
    const { container, rerender } = render(
      <MonitorSparkline values={[0, 0, 0, 100]} color="#3b82f6" />,
    );
    const line = container.querySelector("[data-sparkline-line='true']")!;

    rerender(<MonitorSparkline values={[100, 100, 0, 0]} color="#3b82f6" />);
    act(() => stepRaf(100));
    act(() => stepRaf(260));
    const interruptedMidD = line.getAttribute("d")!;

    // 动画尚未结束时再次到来新序列：取消上一轮 rAF，并从当前中间帧起平滑续播
    rerender(<MonitorSparkline values={[50, 20, 80, 40]} color="#3b82f6" />);
    expect(cancelSpy).toHaveBeenCalled();

    act(() => stepRaf(300));
    expect(line.getAttribute("d")).toBe(interruptedMidD);
    act(() => stepRaf(750));
    expect(line.getAttribute("d")).not.toBe(interruptedMidD);
    expect(rafQueue.size).toBe(0);
  });

  test("snaps immediately under prefers-reduced-motion and cleans up rAF on unmount", () => {
    setReducedMotion(true);
    const { container, rerender } = render(
      <MonitorSparkline values={[10, 50, 10]} color="#3b82f6" />,
    );
    const line = container.querySelector("[data-sparkline-line='true']")!;
    const before = line.getAttribute("d");

    rerender(<MonitorSparkline values={[90, 10, 90]} color="#3b82f6" />);
    expect(rafQueue.size).toBe(0);
    expect(line.getAttribute("d")).not.toBe(before);

    // 非 reduced-motion 下卸载必须清理 rAF
    setReducedMotion(false);
    const { rerender: rerender2, unmount } = render(
      <MonitorSparkline values={[1, 2, 3]} color="#3b82f6" />,
    );
    rerender2(<MonitorSparkline values={[9, 1, 9]} color="#3b82f6" />);
    expect(rafQueue.size).toBe(1);
    unmount();
    expect(cancelSpy).toHaveBeenCalled();
    expect(rafQueue.size).toBe(0);
  });

  test("keeps the same svg element when transitioning from single point to multi-point series", () => {
    const { container, rerender } = render(
      <MonitorSparkline values={[42]} color="#3b82f6" />,
    );
    const svg = container.querySelector("svg")!;
    const area = container.querySelector("[data-sparkline-area='true']") as SVGPathElement;
    expect(svg).toBeInTheDocument();
    expect(area.style.opacity).toBe("0");

    rerender(<MonitorSparkline values={[42, 84, 60]} color="#3b82f6" />);
    expect(container.querySelector("svg")).toBe(svg);
    expect(area.style.opacity).toBe("1");
  });
});
