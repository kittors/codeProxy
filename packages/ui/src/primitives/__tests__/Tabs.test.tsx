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
