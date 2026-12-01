import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Card } from "../primitives/Card";
import { surface } from "../primitives/Surface";
import { SkeletonSection } from "../feedback/Skeleton";
import { PlanBadge } from "../brand/BrandBadges";

describe("Satin anti-AI shared primitives", () => {
  test("surface() keeps inset and raised tones crisp without stacked gray fills", () => {
    for (const tone of ["card", "raised", "inset", "plain", "panel"] as const) {
      const classes = surface({ tone });
      expect(classes).toContain("bg-sn-raised");
      expect(classes).toContain("border-sn-line");
      expect(classes).not.toContain("bg-sn-subtle");
    }
  });

  test("Card loading renders an unobtrusive top progress bar instead of a centered loading pill", () => {
    const { container } = render(
      <Card title="Demo" loading>
        <p>Body content</p>
      </Card>,
    );
    expect(screen.getByText("Body content")).toBeVisible();
    expect(container.textContent).not.toContain("加载中");
    expect(container.textContent).not.toContain("Loading");
    expect(container.querySelector(".sn-progress, [role='progressbar']")).not.toBeNull();
  });

  test("SkeletonSection renders structured Satin skeletons without bare loading text", () => {
    const { container } = render(<SkeletonSection rows={3} label="加载中" />);
    expect(screen.getByRole("status", { name: "加载中" })).toBeInTheDocument();
    expect(container.querySelectorAll(".sn-sk").length).toBeGreaterThanOrEqual(9);
    expect(container.textContent?.trim()).toBe("");
  });

  test("PlanBadge keeps all tiers restrained with hairline borders and no saturated fill or shine", () => {
    for (const tier of ["free", "entry", "pro", "max", "ultra"] as const) {
      const { container, unmount } = render(
        <PlanBadge vendor="codex" tier={tier}>
          {tier.toUpperCase()}
        </PlanBadge>,
      );
      const badge = container.firstElementChild as HTMLElement;
      expect(badge.className).toContain("border");
      expect(badge.className).not.toContain("brand-badge-shine");
      expect(badge.className).not.toContain("bg-[var(--brand-fill)]");
      expect(badge.className).not.toContain("linear-gradient");
      unmount();
    }
  });
});
