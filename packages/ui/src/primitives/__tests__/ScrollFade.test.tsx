import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { ScrollFade } from "../ScrollFade";

describe("ScrollFade", () => {
  // 外壳是撑满剩余高度的 flex 子项：内容隐藏了它还在，就会把同级面板压掉一半高度。
  test("hides the overlay scrollbar's outer box together with its content", () => {
    const panel = (hidden: boolean, overscroll: "auto" | "contain" = "auto") => (
      <ScrollFade overlayScrollbar data-testid="panel" hidden={hidden} overscroll={overscroll}>
        content
      </ScrollFade>
    );
    const box = () => screen.getByTestId("panel").closest<HTMLElement>(".sn-sa");

    const { rerender } = render(panel(true));
    expect(box()).toHaveAttribute("hidden");
    expect(screen.getByTestId("panel")).toHaveAttribute("hidden");

    rerender(panel(false));
    expect(box()).not.toHaveAttribute("hidden");
    expect(screen.getByTestId("panel")).toBeVisible();

    // 换了滚动方式会重建外壳，隐藏状态要跟到新的外壳上。
    rerender(panel(true));
    rerender(panel(true, "contain"));
    expect(box()).toHaveAttribute("hidden");
  });
});
