import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SegmentedControl } from "../../forms/SegmentedControl";
import { Tabs, TabsList, TabsTrigger } from "../Tabs";

describe("TabsList", () => {
  test("contains horizontal overscroll so parent/viewport does not rubber-band", () => {
    render(
      <Tabs value="a" onValueChange={() => {}}>
        <TabsList>
          <TabsTrigger value="a">Alpha</TabsTrigger>
          <TabsTrigger value="b">Beta</TabsTrigger>
        </TabsList>
      </Tabs>,
    );

    const tablist = screen.getByRole("tablist");
    expect(tablist).toHaveClass("overflow-x-auto");
    expect(tablist).toHaveClass("overscroll-x-contain");
  });

  test("fades the ends of the strip only while the tabs overflow it", () => {
    const onScroll = vi.fn();
    render(
      <Tabs value="a" onValueChange={() => {}}>
        <TabsList onScroll={onScroll} style={{ marginTop: 4 }}>
          <TabsTrigger value="a">Alpha</TabsTrigger>
          <TabsTrigger value="b">Beta</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const tablist = screen.getByRole("tablist");
    // 放得下：不挂遮罩，桌面宽度下的标签条和以前一样。
    expect(tablist).not.toHaveAttribute("data-scroll-fade");

    // jsdom 没有布局：钉住滚动尺寸，模拟窄屏上标签比条长。
    Object.defineProperty(tablist, "scrollWidth", { configurable: true, value: 600 });
    Object.defineProperty(tablist, "clientWidth", { configurable: true, value: 300 });
    act(() => {
      tablist.scrollLeft = 0;
      fireEvent.scroll(tablist);
    });
    expect(tablist).toHaveAttribute("data-scroll-fade", "x");
    expect(tablist.style.getPropertyValue("--scroll-fade-left")).toBe("0px");
    expect(tablist.style.getPropertyValue("--scroll-fade-right")).toBe("20px");

    act(() => {
      tablist.scrollLeft = 300;
      fireEvent.scroll(tablist);
    });
    expect(tablist.style.getPropertyValue("--scroll-fade-left")).toBe("20px");
    expect(tablist.style.getPropertyValue("--scroll-fade-right")).toBe("0px");
    // 调用方的 style 与 onScroll 照常生效。
    expect(tablist.style.marginTop).toBe("4px");
    expect(onScroll).toHaveBeenCalled();
  });

  test("sizes the thumb to the selected item instead of stretching it", () => {
    // jsdom 没有布局：给三格不一样宽的标签钉上位置（今天 / 最近 7 天 / 最近 30 天）。
    const widths = [48, 80, 90];
    const indexOf = (el: HTMLElement) =>
      Array.from(el.parentElement?.querySelectorAll("button") ?? []).indexOf(el as HTMLButtonElement);
    const offsetWidth = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.tagName === "BUTTON" ? widths[indexOf(this)] : 0;
      });
    const offsetLeft = vi
      .spyOn(HTMLElement.prototype, "offsetLeft", "get")
      .mockImplementation(function (this: HTMLElement) {
        if (this.tagName !== "BUTTON") return 2;
        return 2 + widths.slice(0, indexOf(this)).reduce((sum, width) => sum + width, 0);
      });
    const frames: Keyframe[][] = [];
    const animate = vi.fn((keyframes: Keyframe[]) => {
      frames.push(keyframes);
      return { cancel: () => {}, onfinish: null } as unknown as Animation;
    });
    const originalAnimate = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = animate as unknown as typeof originalAnimate;

    const tabs = (value: string) => (
      <Tabs value={value} onValueChange={() => {}}>
        <TabsList>
          <TabsTrigger value="today">今天</TabsTrigger>
          <TabsTrigger value="7">最近 7 天</TabsTrigger>
          <TabsTrigger value="30">最近 30 天</TabsTrigger>
        </TabsList>
      </Tabs>
    );
    try {
      const { container, rerender } = render(tabs("today"));
      const thumb = container.querySelector<HTMLElement>(".sn-thumb");
      expect(thumb?.style.width).toBe("48px");

      rerender(tabs("30"));
      // 最终宽度就是选中那一格的宽度；横向拉伸会把胶囊形的圆角一起拉扁。
      expect(thumb?.style.width).toBe("90px");
      expect(thumb?.style.transform).toBe("translateX(128.00px) scaleY(1)");
      expect(frames).toHaveLength(1);
      expect(frames[0].at(-1)).toMatchObject({ width: "90.00px" });
      for (const frame of frames[0]) expect(String(frame.transform)).not.toContain("scaleX");
    } finally {
      HTMLElement.prototype.animate = originalAnimate;
      offsetWidth.mockRestore();
      offsetLeft.mockRestore();
    }
  });

  test("does not render SegmentedControl when there is at most one option", () => {
    const { container } = render(
      <SegmentedControl
        value="only"
        onChange={() => {}}
        ariaLabel="single"
        options={[{ value: "only", label: "Only" }]}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
