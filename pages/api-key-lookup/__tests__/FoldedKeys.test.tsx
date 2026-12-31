import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import i18n from "@code-proxy/i18n";
import { emptyQuotaMatrix, normalizeEndUserAPIKey } from "@code-proxy/api-client";
import { ManageKeysTabContent } from "../components/ManageKeysTabContent";

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    portalApi: { ...actual.portalApi, attempts: () => Promise.resolve({ items: [] }) },
  };
});
// 直接到位，不等弹簧。
vi.mock("@features/portal-desk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/portal-desk")>()),
  prefersReducedMotion: () => true,
}));

const t = (key: string, options?: Record<string, unknown>) => String(i18n.t(key, options));
const key = (id: string) =>
  normalizeEndUserAPIKey({
    id,
    tenant_id: "t1",
    end_user_id: "user-1",
    name: id,
    key_masked: "sk-****1111",
    disabled: false,
    is_default: false,
    "quota-limits": emptyQuotaMatrix(),
    "quota-usage": { total: emptyQuotaMatrix(), rules: [] },
    "model-rules": [],
  });
const noop = vi.fn();
const page = (ids: string[], onEdit = noop) => (
  <ThemeProvider>
    <ToastProvider>
      <ManageKeysTabContent
        t={t}
        keys={ids.map(key)}
        capabilities={{ accessPolicy: true, modelFallback: true, ownedKeyRates: false }}
        onRefresh={noop}
        onCreate={noop}
        onRotate={noop}
        onDelete={noop}
        onEdit={onEdit}
        onResetPeriodSpending={noop}
      />
    </ToastProvider>
  </ThemeProvider>
);
const tags = () => screen.getAllByTestId("portal-key-tag");
const top = () =>
  tags()
    .filter((tag) => tag.hasAttribute("data-front"))
    .map((tag) => tag.dataset.keyId);
const reachable = () =>
  tags()
    .filter((tag) => !tag.querySelector(".dk-tag-card")?.hasAttribute("inert"))
    .map((tag) => tag.dataset.keyId);

describe("keys folded into a stack", () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage("en");
  });

  test("folding leaves one key on top to work with, spreading out gives them all back", () => {
    render(page(["one", "two", "three"]));
    expect(screen.queryByRole("slider")).toBeNull();
    fireEvent.click(screen.getByTestId("portal-keys-fold"));
    expect(top()).toEqual(["one"]);
    expect(reachable()).toEqual(["one"]);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "one");

    fireEvent.click(screen.getByTestId("portal-keys-fold"));
    expect(screen.queryByRole("slider")).toBeNull();
    expect(reachable()).toEqual(["one", "two", "three"]);
    for (const tag of tags())
      expect(tag.style.transform + tag.style.visibility + tag.style.zIndex).toBe("");
  });

  test("arrows, buttons and tapping a key behind all flip to it, round and round", () => {
    const onEdit = vi.fn();
    render(page(["one", "two", "three"], onEdit));
    fireEvent.click(screen.getByTestId("portal-keys-fold"));
    fireEvent.click(screen.getByRole("button", { name: "Next key" }));
    expect(top()).toEqual(["two"]);
    const slider = screen.getByRole("slider");
    fireEvent.keyDown(slider, { key: "End" });
    expect(top()).toEqual(["three"]);
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(top()).toEqual(["one"]);
    expect(slider).toHaveAttribute("aria-valuenow", "1");
    fireEvent.click(tags()[1]);
    expect(top()).toEqual(["two"]);
    fireEvent.click(within(tags()[1]).getAllByRole("button")[0]);
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "two" }));
  });

  test("it comes back folded next time, and follows keys that are added, removed or reordered", () => {
    localStorage.setItem("code-proxy-portal-keys-folded", "1");
    const { rerender } = render(page(["one", "two", "three"]));
    expect(top()).toEqual(["one"]);
    rerender(page(["one", "two", "three", "four"]));
    expect(top()).toEqual(["four"]);
    rerender(page(["four", "one", "two", "three"]));
    expect(top()).toEqual(["four"]);
    rerender(page(["one", "two", "three"]));
    expect(top()).toEqual(["one"]);
    // 只剩一把没什么可叠的；再多起来又叠回去。
    rerender(page(["three"]));
    expect(screen.queryByTestId("portal-keys-fold")).toBeNull();
    expect(reachable()).toEqual(["three"]);
    rerender(page(["three", "five"]));
    expect(screen.getByRole("slider")).toBeInTheDocument();
  });
});
