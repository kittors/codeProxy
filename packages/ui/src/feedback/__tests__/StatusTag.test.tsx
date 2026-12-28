import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { CountBadge } from "../CountBadge";
import { EmptyState } from "../EmptyState";
import { Skeleton, SkeletonLines } from "../Skeleton";
import { StatusTag } from "../StatusTag";
import { Tag } from "../Tag";

describe("StatusTag", () => {
  test("renders a single-size status pill with dot and semantic tone classes", () => {
    const { rerender, container } = render(<StatusTag tone="ok">正常</StatusTag>);
    const tag = screen.getByText("正常");
    expect(tag).toHaveClass("sn-tag", "sn-ok");
    expect(tag).not.toHaveClass("sn-sm");
    expect(container.querySelector("i[aria-hidden='true']")).toBeInTheDocument();

    rerender(<StatusTag tone="warn">提醒</StatusTag>);
    expect(screen.getByText("提醒")).toHaveClass("sn-tag", "sn-warn");

    rerender(<StatusTag tone="bad">异常</StatusTag>);
    expect(screen.getByText("异常")).toHaveClass("sn-tag", "sn-bad");

    rerender(
      <StatusTag tone="neutral" dot={false}>
        停用
      </StatusTag>,
    );
    expect(screen.getByText("停用")).toHaveClass("sn-tag");
    expect(container.querySelector("i")).toBeNull();
  });
});

describe("Tag", () => {
  test("renders without a dot using unified pill sizing and supports neutral, brand, and plan tones", () => {
    const { rerender, container } = render(<Tag>分类</Tag>);
    const neutralTag = screen.getByText("分类");
    expect(neutralTag).toHaveClass("h-5", "px-2", "rounded-full", "text-xs", "font-medium", "bg-sn-subtle");
    expect(container.querySelector("i")).toBeNull();

    rerender(
      <Tag tone="brand" vendor="codex">
        Codex
      </Tag>,
    );
    const brandTag = screen.getByText("Codex");
    expect(brandTag).toHaveClass("h-5", "px-2", "rounded-full", "text-xs", "font-medium");
    expect(brandTag.getAttribute("style")).toContain("--brand");

    rerender(
      <Tag tone="pro" vendor="claude">
        PRO
      </Tag>,
    );
    const planTag = screen.getByText("PRO");
    expect(planTag).toHaveClass("border", "text-[var(--brand-text)]");
    expect(planTag.getAttribute("style")).toContain("--brand");

    rerender(
      <Tag tone="ok" size="compact">
        正常
      </Tag>,
    );
    expect(screen.getByText("正常")).toHaveClass("h-4", "px-1.5", "text-2xs", "text-emerald-700");

    let clicked = false;
    rerender(
      <Tag
        tone="info"
        onClick={() => {
          clicked = true;
        }}
      >
        可点
      </Tag>,
    );
    const clickable = screen.getByRole("button", { name: "可点" });
    clickable.click();
    expect(clicked).toBe(true);

    let removed = false;
    rerender(
      <Tag
        onRemove={() => {
          removed = true;
        }}
        removeLabel="移除标签"
      >
        可删
      </Tag>,
    );
    screen.getByRole("button", { name: "移除标签" }).click();
    expect(removed).toBe(true);
  });
});

describe("CountBadge", () => {
  test("renders inline count geometry and toggles active and surface styles", () => {
    const { rerender } = render(<CountBadge>12</CountBadge>);
    const badge = screen.getByText("12");
    expect(badge).toHaveClass(
      "ml-1.5",
      "h-4",
      "min-w-4",
      "px-1",
      "text-2xs",
      "rounded-full",
      "align-middle",
      "bg-sn-subtle",
    );

    rerender(<CountBadge surface="raised">8</CountBadge>);
    expect(screen.getByText("8")).toHaveClass("bg-sn-raised");

    rerender(<CountBadge active>3</CountBadge>);
    expect(screen.getByText("3")).toHaveClass("bg-sn-accent", "text-sn-on-primary");
  });
});

describe("EmptyState and Skeleton", () => {
  test("EmptyState picks a scene from the wording, and takes an explicit one", () => {
    const { rerender, container } = render(
      <EmptyState
        title="没有匹配的结果"
        description="换个筛选条件试试"
        action={<button type="button">重置</button>}
      />,
    );
    const scene = () => container.querySelector("[data-scene]")?.getAttribute("data-scene") ?? null;
    expect(scene()).toBe("search");
    expect(screen.getByRole("button", { name: "重置" })).toBeInTheDocument();

    rerender(<EmptyState title="当前后端版本不支持支付与收款" />);
    expect(scene()).toBe("update");
    rerender(<EmptyState title="暂无数据" />);
    expect(scene()).toBe("idle");
    rerender(<EmptyState compact scene="wallet" title="没有匹配的结果" />);
    expect(scene()).toBe("wallet");
    // The picture is decoration: readers get the words only.
    expect(container.querySelector("[data-scene] svg")).toHaveAttribute("aria-hidden", "true");
    rerender(<EmptyState scene={null} title="只有文字" />);
    expect(scene()).toBeNull();
  });

  test("Skeleton maps card/row/text radii and line heights accurately", () => {
    const { container } = render(
      <>
        <Skeleton rounded="lg" data-testid="sk-card" />
        <Skeleton rounded="md" data-testid="sk-row" />
        <Skeleton rounded="sm" data-testid="sk-text" />
        <SkeletonLines rows={2} />
      </>,
    );
    expect(screen.getByTestId("sk-card")).toHaveClass("rounded-xl");
    expect(screen.getByTestId("sk-row")).toHaveClass("rounded-lg");
    expect(screen.getByTestId("sk-text")).toHaveClass("rounded-sm");
    const lines = container.querySelectorAll("[role='presentation'] .sn-sk");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveClass("h-3", "rounded-sm");
  });
});
