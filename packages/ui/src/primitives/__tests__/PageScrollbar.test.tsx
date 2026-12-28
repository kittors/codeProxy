import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PageScrollbar } from "../PageScrollbar";

const root = document.documentElement;
const size = (target: Element, values: Record<string, number>) => {
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(target, name, { configurable: true, value });
  }
};
const pointer = (fine: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: fine && query.includes("pointer: fine"),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

describe("PageScrollbar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    size(root, { clientHeight: 800, scrollHeight: 4000 });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    for (const name of ["clientHeight", "scrollHeight"]) Reflect.deleteProperty(root, name);
  });

  test("replaces the system bar while mounted, shows while scrolling and fades when it stops", () => {
    pointer(true);
    const { container, unmount } = render(<PageScrollbar />);
    const bar = container.firstElementChild as HTMLElement;
    expect(root.dataset.pageBar).toBe("");
    expect(bar.firstElementChild).not.toHaveAttribute("hidden");
    fireEvent.scroll(window);
    expect(bar).toHaveClass("sn-active");
    act(() => void vi.advanceTimersByTime(800));
    expect(bar).not.toHaveClass("sn-active");
    unmount();
    expect(root.dataset.pageBar).toBeUndefined();
  });

  test("a page that fits needs no bar", () => {
    pointer(true);
    size(root, { scrollHeight: 800 });
    const { container } = render(<PageScrollbar />);
    expect(container.querySelector(".sn-sa-bar")).toHaveAttribute("hidden");
  });

  test("touch screens keep their own bar", () => {
    pointer(false);
    render(<PageScrollbar />);
    expect(root.dataset.pageBar).toBeUndefined();
  });
});
