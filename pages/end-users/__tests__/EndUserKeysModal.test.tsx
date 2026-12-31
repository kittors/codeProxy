import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import i18n from "@code-proxy/i18n";
import {
  NO_ACCESS_POLICY_CAPABILITIES,
  emptyQuotaMatrix,
  normalizeEndUser,
  normalizeEndUserAPIKey,
  type AccessPolicyCapabilities,
} from "@code-proxy/api-client";
import { EndUserKeysModal } from "../components/EndUserKeysModal";

const FULL: AccessPolicyCapabilities = {
  accessPolicy: true,
  modelFallback: true,
  batchProfileBinding: true,
  createWithProfile: true,
  ownedKeyAdmin: true,
  accessFreezes: false,
  portalFeatures: false,
  billingRates: false,
  portalSubjects: false,
  quotaGrants: false,
  ownedKeyRates: false,
};

const mocks = vi.hoisted(() => ({
  listKeys: vi.fn(),
  keySecret: vi.fn(),
  updateKey: vi.fn(),
  createKey: vi.fn(),
  resetKeyPeriodSpending: vi.fn(),
  entries: vi.fn(),
  updateEntry: vi.fn(),
  copy: vi.fn(async () => true),
  // The editor also asks for the key's loop protection; this suite is about everything else,
  // so the backend has no such route (see EndUserKeysModalLoopGuard.test.tsx for the rest).
  keyPortalAccess: vi.fn(),
  loopGuardGetKey: vi.fn(async (_id: string): Promise<unknown> => null),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    apiKeyEntriesApi: { ...actual.apiKeyEntriesApi, list: mocks.entries, update: mocks.updateEntry },
    endUsersApi: {
      ...actual.endUsersApi,
      listKeys: mocks.listKeys,
      keySecret: mocks.keySecret,
      updateKey: mocks.updateKey,
      createKey: mocks.createKey,
      resetKeyPeriodSpending: mocks.resetKeyPeriodSpending,
    },
    apiKeyPortalAccessApi: { get: mocks.keyPortalAccess, update: vi.fn() },
    loopGuardApi: { ...actual.loopGuardApi, getKey: mocks.loopGuardGetKey },
  };
});

vi.mock("@code-proxy/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/ui")>()),
  copyTextToClipboard: mocks.copy,
}));

const accountLimits = emptyQuotaMatrix();
accountLimits.cost.day = 50;
accountLimits.requests.week = 1000;

const account = normalizeEndUser({
  id: "user-1",
  tenant_id: "t1",
  username: "alice",
  display_name: "Alice",
  status: "active",
  must_change_password: false,
  created_at: "",
  updated_at: "",
  version: 1,
  "quota-limits": accountLimits,
});

const keyLimits = emptyQuotaMatrix();
keyLimits.requests.week = 300;
const keyUsed = emptyQuotaMatrix();
keyUsed.requests.week = 120;

const keys = [
  normalizeEndUserAPIKey({
    id: "k1",
    tenant_id: "t1",
    end_user_id: "user-1",
    name: "primary",
    key_masked: "sk-****1111",
    disabled: false,
    is_default: true,
    "quota-limits": keyLimits,
    "model-rules": [],
    "quota-usage": { total: keyUsed, rules: [] },
  }),
  normalizeEndUserAPIKey({
    id: "k2",
    tenant_id: "t1",
    end_user_id: "user-1",
    name: "spare",
    key_masked: "sk-****2222",
    disabled: true,
    is_default: false,
  }),
];

function renderModal(onViewKeyUsage = vi.fn(), user = account, usageById = false) {
  render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <EndUserKeysModal user={user} catalog={[]} canWrite canReveal usageById={usageById} onViewKeyUsage={onViewKeyUsage} onClose={vi.fn()} />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  return screen.getByRole("dialog", { name: "Manage keys · Alice / alice" });
}

const rowOf = (name: string) => screen.getByText(name).closest("tr") as HTMLElement;

describe("EndUserKeysModal", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.listKeys.mockResolvedValue({ items: keys, capabilities: FULL });
    mocks.keySecret.mockResolvedValue({ id: "k1", key: "sk-plain-1111" });
    mocks.updateKey.mockResolvedValue(keys[0]);
    mocks.createKey.mockResolvedValue({ api_key: keys[0], plaintext_key: "sk-new-secret" });
    mocks.resetKeyPeriodSpending.mockResolvedValue({ status: "ok" });
  });

  test("shows the account ceiling and each key's own limits", async () => {
    const dialog = renderModal();
    expect(await within(dialog).findByText("primary")).toBeInTheDocument();
    expect(within(dialog).getByText("Account quota")).toBeInTheDocument();
    expect(within(rowOf("primary")).getByText("120 / 300")).toBeInTheDocument();
    expect(within(rowOf("spare")).getByText("Unlimited")).toBeInTheDocument();
  });

  test("the account and each key show what their requests in flight hold", async () => {
    const accountUsed = emptyQuotaMatrix();
    accountUsed.cost.day = 40;
    const busyAccount = normalizeEndUser({
      id: "user-1",
      tenant_id: "t1",
      username: "alice",
      display_name: "Alice",
      status: "active",
      must_change_password: false,
      created_at: "",
      updated_at: "",
      version: 1,
      "quota-limits": accountLimits,
      "quota-usage": { total: accountUsed, rules: [], "in-flight": { requests: 3, tokens: 0, cost: 1.5 } },
    });
    const busyKey = normalizeEndUserAPIKey({
      id: "k1",
      tenant_id: "t1",
      end_user_id: "user-1",
      name: "primary",
      key_masked: "sk-****1111",
      disabled: false,
      is_default: true,
      "quota-limits": keyLimits,
      "model-rules": [],
      "quota-usage": { total: keyUsed, rules: [], "in-flight": { requests: 2, tokens: 0, cost: 0 } },
    });
    mocks.listKeys.mockResolvedValue({ items: [busyKey], capabilities: FULL });
    const dialog = renderModal(vi.fn(), busyAccount);
    await within(dialog).findByText("primary");

    expect(
      within(dialog).getByTitle("Spend · Daily: $40 used of $50, plus $1.5 reserved by requests in flight"),
    ).toBeInTheDocument();
    expect(
      within(rowOf("primary")).getByTitle("Requests · Weekly: 120 used of 300, plus 2 reserved by requests in flight"),
    ).toBeInTheDocument();

    // Key 详情：每格写明已用与在途，上限就在输入框里。
    await userEvent.click(within(rowOf("primary")).getByRole("button", { name: "Edit Key quota" }));
    const editor = await screen.findByRole("dialog", { name: /Edit Key quota/ });
    await userEvent.click(within(editor).getByRole("tab", { name: /Quota/ }));
    expect(within(editor).getByText("120 used · 2 in flight")).toBeInTheDocument();
  });

  test("copies a key by fetching only its own secret", async () => {
    renderModal();
    await screen.findByText("primary");
    await userEvent.click(within(rowOf("primary")).getByRole("button", { name: "Copy Key" }));

    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith("sk-plain-1111"));
    expect(mocks.keySecret).toHaveBeenCalledWith("user-1", "k1");
    // 不再为了复制把整个租户的 Key 明文都拉下来。
    expect(mocks.entries).not.toHaveBeenCalled();
  });

  test("resumes a paused key through the account endpoint", async () => {
    renderModal();
    await screen.findByText("spare");
    await userEvent.click(within(rowOf("spare")).getByRole("button", { name: "Click to enable" }));

    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("user-1", "k2", { disabled: false }));
    expect(mocks.updateEntry).not.toHaveBeenCalled();
  });

  test("an old backend resumes keys through the legacy entry update and copies from the entry list", async () => {
    mocks.listKeys.mockResolvedValue({ items: keys, capabilities: NO_ACCESS_POLICY_CAPABILITIES });
    mocks.entries.mockResolvedValue([{ id: "k1", key: "sk-legacy-1111" }]);
    renderModal();
    await screen.findByText("primary");

    await userEvent.click(within(rowOf("primary")).getByRole("button", { name: "Copy Key" }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith("sk-legacy-1111"));
    expect(mocks.keySecret).not.toHaveBeenCalled();
  });

  test("creates a key with a token limit and shows its secret once", async () => {
    const dialog = renderModal();
    await within(dialog).findByText("primary");
    await userEvent.click(within(dialog).getByRole("button", { name: "New key" }));

    const editor = await screen.findByRole("dialog", { name: "New key" });
    await userEvent.type(within(editor).getByRole("textbox", { name: "Name" }), "worker");
    await userEvent.click(within(editor).getByRole("tab", { name: /Quota/ }));
    await userEvent.type(within(editor).getByRole("textbox", { name: "Tokens · Daily" }), "2M");
    await userEvent.click(within(editor).getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(mocks.createKey).toHaveBeenCalledWith(
        "user-1",
        expect.objectContaining({
          name: "worker",
          "quota-limits": expect.objectContaining({ tokens: expect.objectContaining({ day: 2_000_000 }) }),
          "model-rules": [],
        }),
      ),
    );
    expect(await screen.findByText("sk-new-secret")).toBeInTheDocument();
  });

  test("a key's own rate is tagged, edited against the account's, and sent only when it changed", async () => {
    const user = userEvent.setup();
    const cheap = normalizeEndUserAPIKey({ ...keys[0], pricing: { rate: 0.5 }, "real-spending": { day: 2, lifetime: 20 } });
    mocks.listKeys.mockResolvedValue({ items: [cheap, keys[1]], capabilities: { ...FULL, billingRates: true } });
    renderModal(vi.fn(), normalizeEndUser({ ...account, pricing: { rate: 0.8 } }));
    await screen.findByText("primary");
    // 自己设过的写自己的，没设的写跟着账号的那个。
    expect(within(rowOf("primary")).getByText("0.5x")).toBeInTheDocument();
    expect(within(rowOf("spare")).getByText("0.8x")).toBeInTheDocument();

    await user.click(within(rowOf("spare")).getByRole("button", { name: /Edit/ }));
    const editor = await screen.findByRole("dialog", { name: /Edit/ });
    await user.click(within(editor).getByRole("tab", { name: /Billing rate/ }));
    const rate = within(editor).getByRole("textbox", { name: "Rate for all models" });
    expect(rate).toHaveAttribute("placeholder", "0.8");
    await user.type(rate, "1");
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalled());
    expect(mocks.updateKey.mock.calls[0]![2]).toMatchObject({ pricing: { rate: 1 } });
  });

  test("a rate the user gave the key is named as theirs, next to the one the account is charged at", async () => {
    const user = userEvent.setup();
    const theirs = normalizeEndUserAPIKey({ ...keys[0], "owner-pricing": { rate: 0.9 } });
    mocks.listKeys.mockResolvedValue({ items: [theirs, keys[1]], capabilities: { ...FULL, billingRates: true } });
    renderModal(vi.fn(), normalizeEndUser({ ...account, pricing: { rate: 0.8 } }));
    await screen.findByText("primary");
    expect(within(rowOf("primary")).getByText("0.8x")).toBeInTheDocument();
    expect(within(rowOf("spare")).queryByText(/User set/)).toBeNull();
    await user.hover(within(rowOf("primary")).getByText("User set 0.9x"));
    expect(await screen.findByText(/still charged at the rate you set/)).toBeInTheDocument();
  });

  test("a key's rate in the list opens the editor right at the billing rate", async () => {
    const user = userEvent.setup();
    mocks.listKeys.mockResolvedValue({ items: keys, capabilities: { ...FULL, billingRates: true } });
    renderModal();
    await screen.findByText("primary");
    await user.click(within(rowOf("spare")).getByRole("button", { name: /billing rate of spare/i }));
    const editor = await screen.findByRole("dialog", { name: /Edit/ });
    expect(within(editor).getByRole("tab", { name: /Billing rate/ })).toHaveAttribute("aria-selected", "true");
    expect(within(editor).getByRole("textbox", { name: "Rate for all models" })).toBeInTheDocument();
  });

  test("an older backend has no rate section and no portal settings for a key", async () => {
    const user = userEvent.setup();
    renderModal();
    await screen.findByText("primary");
    await user.click(within(rowOf("primary")).getByRole("button", { name: "More actions" }));
    await screen.findByRole("menuitem", { name: /Rotate/ });
    expect(screen.queryByRole("menuitem", { name: "Portal settings" })).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(within(rowOf("primary")).getByRole("button", { name: /Edit/ }));
    const editor = await screen.findByRole("dialog", { name: /Edit/ });
    expect(within(editor).queryByRole("tab", { name: /Billing rate/ })).toBeNull();
  });

  test("a key's portal settings are in its menu", async () => {
    const user = userEvent.setup();
    mocks.keyPortalAccess.mockResolvedValue({ features: [], profile_id: "", profile_name: "", account_id: "user-1", account_name: "Alice" });
    mocks.listKeys.mockResolvedValue({ items: keys, capabilities: { ...FULL, portalSubjects: true } });
    renderModal();
    await screen.findByText("primary");
    await user.click(within(rowOf("primary")).getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Portal settings" }));
    expect(await screen.findByRole("dialog", { name: "Portal settings of primary" })).toBeInTheDocument();
    expect(mocks.keyPortalAccess).toHaveBeenCalledWith("k1");
  });

  test("lets the per-key usage view open with that key's secret", async () => {
    const onViewKeyUsage = vi.fn();
    renderModal(onViewKeyUsage);
    await screen.findByText("primary");
    await userEvent.click(within(rowOf("primary")).getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "View usage" }));
    await waitFor(() => expect(onViewKeyUsage).toHaveBeenCalledWith(keys[0], "sk-plain-1111"));
  });

  test("a backend that finds usage by id is not asked for the secret", async () => {
    const onViewKeyUsage = vi.fn();
    renderModal(onViewKeyUsage, account, true);
    await screen.findByText("primary");
    await userEvent.click(within(rowOf("primary")).getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "View usage" }));
    expect(onViewKeyUsage).toHaveBeenCalledWith(keys[0], null);
    expect(mocks.keySecret).not.toHaveBeenCalled();
  });
});
