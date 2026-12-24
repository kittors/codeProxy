import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "../PageHeader";

describe("PageHeader", () => {
  it("renders title as h2, meta beside it, description, actions, and third row slot", () => {
    render(
      <PageHeader
        title="租户管理"
        meta={<span>12</span>}
        description="管理租户账号与到期时间"
        actions={<button type="button">新建租户</button>}
      >
        <nav aria-label="tabs">Tabs</nav>
      </PageHeader>,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "租户管理" });
    expect(heading).toHaveClass("text-xl", "leading-6", "font-semibold");
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("管理租户账号与到期时间").tagName).toBe("P");
    expect(screen.getByRole("button", { name: "新建租户" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "tabs" })).toBeInTheDocument();

    const header = heading.closest("[data-page-header]");
    expect(header).toHaveAttribute("data-page-header");
    expect(header).toHaveClass("mb-4");
  });

  it("wraps non-text description in a div instead of a paragraph", () => {
    render(
      <PageHeader title="请求日志" description={<div data-testid="summary">统计</div>} />,
    );

    const summary = screen.getByTestId("summary");
    expect(summary.parentElement?.tagName).toBe("DIV");
  });

  it("omits empty description and children slots", () => {
    const { container } = render(<PageHeader title="仅标题" />);
    const header = container.querySelector("[data-page-header]");
    expect(header?.children).toHaveLength(1);
  });
});
