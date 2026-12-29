import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import i18n from "@code-proxy/i18n";
import { emptyQuotaMatrix, normalizeEndUser, normalizeEndUserAPIKey } from "@code-proxy/api-client";
import { ManageKeysTabContent } from "../components/ManageKeysTabContent";
import { NO_PORTAL_GRANTS } from "../portalGrants";

const mocks = vi.hoisted(() => ({ attempts: vi.fn() }));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return { ...actual, portalApi: { ...actual.portalApi, attempts: mocks.attempts } };
});

const t = (key: string, options?: Record<string, unknown>) => String(i18n.t(key, options));

describe("ManageKeysTabContent", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.attempts.mockResolvedValue({ items: [] });
  });

  test("the signed-in account and each of its keys show what their requests in flight hold", async () => {
    const limits = emptyQuotaMatrix();
    limits.cost.day = 20;
    const used = emptyQuotaMatrix();
    used.cost.day = 5;
    const usage = { total: used, rules: [], "in-flight": { requests: 1, tokens: 0, cost: 2 } };
    const account = normalizeEndUser({
      id: "user-1",
      tenant_id: "t1",
      username: "alice",
      status: "active",
      must_change_password: false,
      created_at: "",
      updated_at: "",
      version: 1,
      "quota-limits": limits,
      "quota-usage": usage,
    });
    const key = normalizeEndUserAPIKey({
      id: "k1",
      tenant_id: "t1",
      end_user_id: "user-1",
      name: "primary",
      key_masked: "sk-****1111",
      disabled: false,
      is_default: true,
      "quota-limits": limits,
      "model-rules": [],
      "quota-usage": usage,
    });
    render(
      <ThemeProvider>
        <ToastProvider>
          <ManageKeysTabContent
            t={t}
            keys={[key]}
            account={account}
            capabilities={{ accessPolicy: true, modelFallback: true }}
            onRefresh={vi.fn()}
            onCreate={vi.fn()}
            onRotate={vi.fn()}
            onDelete={vi.fn()}
            onEdit={vi.fn()}
            onResetPeriodSpending={vi.fn()}
          />
        </ToastProvider>
      </ThemeProvider>,
    );
    // 顶部共用的账号额度一格、钥匙牌上一格。
    expect(
      await screen.findAllByTitle(
        "Spend · Daily: $5 used of $20, plus $2 reserved by requests in flight",
      ),
    ).toHaveLength(2);
  });

  test("figures the administrator withholds are not shown as zero or as unlimited", () => {
    const limits = emptyQuotaMatrix();
    limits.cost.day = 20;
    const used = { total: emptyQuotaMatrix(), rules: [] };
    const base = { tenant_id: "t1", created_at: "", updated_at: "", version: 1 };
    // 账号的额度没给看，后端发来的是空表；Key 自己的上限照给，用量是 0。
    const account = normalizeEndUser({ ...base, id: "user-1", username: "alice", status: "active", must_change_password: false, "quota-limits": emptyQuotaMatrix(), "quota-usage": used });
    const key = normalizeEndUserAPIKey({ id: "k1", tenant_id: "t1", end_user_id: "user-1", name: "laptop", key_masked: "sk-****1111", disabled: false, is_default: false, "quota-limits": limits, "model-rules": [], "quota-usage": used });
    const view = (figures: { today: boolean; requests: boolean; balance: boolean }) => (
      <ThemeProvider>
        <ToastProvider>
          <ManageKeysTabContent
            t={t}
            keys={[key]}
            account={account}
            capabilities={{ accessPolicy: true, modelFallback: true }}
            grants={{ ...NO_PORTAL_GRANTS, figures }}
            onRefresh={vi.fn()}
            onCreate={vi.fn()}
            onRotate={vi.fn()}
            onDelete={vi.fn()}
            onEdit={vi.fn()}
            onResetPeriodSpending={vi.fn()}
          />
        </ToastProvider>
      </ThemeProvider>
    );
    const { rerender } = render(view({ today: true, requests: true, balance: false }));
    const tag = screen.getByTestId("portal-key-tag");
    expect(tag).toHaveTextContent(t("portal_desk.keys.limit_private"));
    expect(tag).toHaveTextContent(t("portal_desk.keys.today"));
    expect(tag).not.toHaveTextContent(t("portal_desk.keys.total"));
    expect(screen.queryByText(t("portal_desk.keys.shared"))).toBeNull();
    rerender(view({ today: false, requests: true, balance: false }));
    expect(screen.getByTestId("portal-key-tag")).not.toHaveTextContent("$");
  });

  test("each key hangs from its own strap, and a disabled one loses its color and gets a stamp", () => {
    const key = (id: string, disabled: boolean) =>
      normalizeEndUserAPIKey({
        id,
        tenant_id: "t1",
        end_user_id: "user-1",
        name: id,
        key_masked: "sk-****1111",
        disabled,
        is_default: false,
        "quota-limits": emptyQuotaMatrix(),
        "model-rules": [],
      });
    render(
      <ThemeProvider>
        <ToastProvider>
          <ManageKeysTabContent
            t={t}
            keys={[key("laptop", false), key("old-box", true)]}
            account={null}
            capabilities={{ accessPolicy: true, modelFallback: true }}
            onRefresh={vi.fn()}
            onCreate={vi.fn()}
            onRotate={vi.fn()}
            onDelete={vi.fn()}
            onEdit={vi.fn()}
            onResetPeriodSpending={vi.fn()}
          />
        </ToastProvider>
      </ThemeProvider>,
    );
    const [on, off] = screen.getAllByTestId("portal-key-tag");
    for (const tag of [on, off]) expect(tag.querySelectorAll("svg.dk-strap")).toHaveLength(2);
    expect(on.getAttribute("style")).toBeTruthy();
    expect(within(on).queryByText(t("common.disabled"))).toBeNull();
    expect(off.getAttribute("style")).toBeNull();
    expect(within(off).getByText(t("common.disabled"))).toHaveClass("dk-tag-stamp");
  });

  test("a user whose administrator manages the keys can still look and copy, not change", () => {
    const row = normalizeEndUserAPIKey({
      id: "k1",
      tenant_id: "t1",
      end_user_id: "user-1",
      name: "laptop",
      key_masked: "sk-****1111",
      disabled: false,
      is_default: false,
      "quota-limits": emptyQuotaMatrix(),
      "model-rules": [],
    });
    const view = (manageable: boolean) => (
      <ThemeProvider>
        <ToastProvider>
          <ManageKeysTabContent
            t={t}
            keys={[row]}
            account={null}
            capabilities={{ accessPolicy: true, modelFallback: true }}
            grants={{ ...NO_PORTAL_GRANTS, manageKeys: manageable }}
            onRefresh={vi.fn()}
            onCreate={vi.fn()}
            onRotate={vi.fn()}
            onDelete={vi.fn()}
            onEdit={vi.fn()}
            onResetPeriodSpending={vi.fn()}
          />
        </ToastProvider>
      </ThemeProvider>
    );
    const names = () => screen.getAllByRole("button").map((item) => item.getAttribute("aria-label") ?? item.textContent);
    const { rerender } = render(view(true));
    const all = names();
    rerender(view(false));
    expect(screen.getByText(t("portal_desk.keys.managed"))).toBeInTheDocument();
    expect(screen.queryByText(t("apikey_lookup.create_key"))).not.toBeInTheDocument();
    expect(names().length).toBeLessThan(all.length);
    expect(names().some((name) => /copy/i.test(name ?? ""))).toBe(true);
  });
});
