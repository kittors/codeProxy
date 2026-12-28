import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Card } from "../Card";
import { surface } from "../Surface";

describe("Card and Surface", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders title 15/24, meta beside it, separate 12/16 description, and centered actions", () => {
    render(
      <Card
        title="请求趋势"
        meta="最近 7 天"
        description="按小时聚合请求量"
        actions={<button type="button">导出</button>}
      >
        <div>Body</div>
      </Card>,
    );

    const heading = screen.getByRole("heading", { level: 3, name: "请求趋势" });
    expect(heading).toHaveClass("text-base", "leading-6", "font-semibold");
    expect(screen.getByText("最近 7 天")).toHaveClass("text-xs", "leading-4");
    expect(screen.getByText("按小时聚合请求量")).toHaveClass("mt-0.5", "text-xs", "leading-4");
    expect(screen.getByRole("button", { name: "导出" }).parentElement).toHaveClass(
      "items-center",
    );
    expect(screen.getByText("Body").parentElement).toHaveClass("mt-3");
  });

  it("uses the same heading scale on flat cards as regular cards", () => {
    render(<Card flat title="节点概览">content</Card>);
    const heading = screen.getByRole("heading", { level: 3, name: "节点概览" });
    expect(heading).toHaveClass("text-base", "leading-6");
    expect(heading).not.toHaveClass("text-xl");
  });

  it("delays the loading bar by 300ms and cancels if loading finishes earlier", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<Card loading>content</Card>);

    expect(container.querySelector("[data-card-loading-bar]")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(container.querySelector("[data-card-loading-bar]")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(container.querySelector("[data-card-loading-bar]")).not.toBeNull();

    rerender(<Card loading={false}>content</Card>);
    expect(container.querySelector("[data-card-loading-bar]")).toBeNull();

    rerender(<Card loading>content</Card>);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    rerender(<Card loading={false}>content</Card>);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(container.querySelector("[data-card-loading-bar]")).toBeNull();
  });

  it("maps legacy 2xl/3xl surface radii to rounded-xl (12px)", () => {
    expect(surface({ radius: "2xl" })).toContain("rounded-xl");
    expect(surface({ radius: "3xl" })).toContain("rounded-xl");
    expect(surface({ radius: "md" })).toContain("rounded-lg");
  });
});
