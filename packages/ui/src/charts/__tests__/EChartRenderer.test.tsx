import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { EChartRenderer } from "../EChartRenderer";

const { resizeSpy, setOptionSpy, disposeSpy, showLoadingSpy, hideLoadingSpy, onSpy, offSpy } =
  vi.hoisted(() => ({
    resizeSpy: vi.fn(),
    setOptionSpy: vi.fn(),
    disposeSpy: vi.fn(),
    showLoadingSpy: vi.fn(),
    hideLoadingSpy: vi.fn(),
    onSpy: vi.fn(),
    offSpy: vi.fn(),
  }));

vi.mock("echarts/core", () => ({
  use: vi.fn(),
  init: vi.fn(() => ({
    getHeight: () => 0,
    getWidth: () => 0,
    hideLoading: hideLoadingSpy,
    off: offSpy,
    on: onSpy,
    resize: resizeSpy,
    setOption: setOptionSpy,
    showLoading: showLoadingSpy,
    dispose: disposeSpy,
  })),
}));

const setElementSize = (width: number, height: number) => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => width,
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => height,
  });
};

describe("EChartRenderer", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resizeSpy.mockReset();
    setOptionSpy.mockReset();
    disposeSpy.mockReset();
    showLoadingSpy.mockReset();
    hideLoadingSpy.mockReset();
    onSpy.mockReset();
    offSpy.mockReset();
    Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
  });

  test("defers forced resize calls while the initial animation guard is active", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    setElementSize(640, 320);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);

    render(
      <ThemeProvider>
        <EChartRenderer option={{ series: [] }} className="h-80" initialAnimationGuardMs={800} />
      </ThemeProvider>,
    );

    await act(async () => undefined);

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(resizeSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(739);
    });
    expect(resizeSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(resizeSpy).toHaveBeenCalledTimes(1);
    expect(resizeSpy).toHaveBeenLastCalledWith({
      animation: { duration: 0 },
      height: 320,
      width: 640,
    });
  });

  test("clears scheduled resize timers and disposes instance on unmount", async () => {
    vi.useFakeTimers();
    setElementSize(640, 320);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);

    const { unmount } = render(
      <ThemeProvider>
        <EChartRenderer option={{ series: [] }} className="h-80" />
      </ThemeProvider>,
    );

    await act(async () => undefined);
    expect(setOptionSpy).toHaveBeenCalledTimes(1);
    resizeSpy.mockClear();

    unmount();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(resizeSpy).not.toHaveBeenCalled();
  });

  test("wires and cleans up onEvents handlers", async () => {
    setElementSize(640, 320);
    const onClick = vi.fn();

    const { unmount } = render(
      <ThemeProvider>
        <EChartRenderer option={{ series: [] }} onEvents={{ click: onClick }} />
      </ThemeProvider>,
    );

    await act(async () => undefined);
    expect(onSpy).toHaveBeenCalledTimes(1);
    const [eventName, listener] = onSpy.mock.calls[0];
    expect(eventName).toBe("click");
    listener({ name: "pt" });
    expect(onClick).toHaveBeenCalledWith({ name: "pt" }, expect.any(Object));

    unmount();
    expect(offSpy).toHaveBeenCalledWith("click", listener);
  });
});
