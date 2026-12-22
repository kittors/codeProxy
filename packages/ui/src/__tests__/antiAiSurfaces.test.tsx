import { act, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { Card } from "../primitives/Card";
import { FormField } from "../primitives/Form";
import { TextInput } from "../primitives/Input";
import { DateTimePicker } from "../primitives/DateTimePicker";
import { TimePicker } from "../primitives/TimePicker";
import { ConfirmModal } from "../overlays/ConfirmModal";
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

  test("Card loading renders an unobtrusive top progress bar after 300ms instead of a centered loading pill", () => {
    vi.useFakeTimers();
    const { container } = render(
      <Card title="Demo" loading>
        <p>Body content</p>
      </Card>,
    );
    expect(screen.getByText("Body content")).toBeVisible();
    expect(container.textContent).not.toContain("加载中");
    expect(container.textContent).not.toContain("Loading");
    expect(container.querySelector(".sn-progress, [role='progressbar']")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(container.querySelector(".sn-progress, [role='progressbar']")).not.toBeNull();
    vi.useRealTimers();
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

  test("ConfirmModal uses restrained Satin ghost cancel button and borderless subject block", () => {
    render(
      <ConfirmModal
        open
        title="Delete item"
        description="Cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        subject={<span>Sample target</span>}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    expect(cancelBtn.className).toContain("sn-ghost");
    expect(cancelBtn.className).not.toContain("sn-secondary");
    const subjectEl = screen.getByText("Sample target").parentElement!;
    expect(subjectEl.className).toContain("bg-sn-subtle");
    expect(subjectEl.className).not.toContain("border-sn-line");
  });

  test("FormField defaults to compact vertical rhythm and exposes Satin date/time pickers without native pickers", () => {
    const { container } = render(
      <div className="grid grid-cols-2 gap-4">
        <FormField label="金额">
          <TextInput type="number" defaultValue="100" />
        </FormField>
        <FormField label="时间">
          <DateTimePicker value="" onChange={vi.fn()} />
        </FormField>
        <FormField label="每日开始">
          <TimePicker value="09:00" onChange={vi.fn()} />
        </FormField>
      </div>,
    );
    expect(container.querySelector("[data-slot='form-field-error-slot']")).toBeNull();
    expect(container.querySelector("input[type='datetime-local']")).toBeNull();
    expect(container.querySelector("input[type='time']")).toBeNull();
  });
});
