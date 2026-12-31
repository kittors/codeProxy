import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import {
  NO_ACCESS_POLICY_CAPABILITIES,
  emptyQuotaMatrix,
  normalizeEndUser,
  normalizeEndUserAPIKey,
  type AccessPolicyCapabilities,
  type EndUserAPIKey,
  type KeyTemplate,
} from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { formatQuotaUsdAmount } from "@features/period-spending";
import { rememberPortalLook } from "@features/portal-desk";
import { KeyTemplates } from "../components/KeyTemplates";
import { ManageKeysTabContent } from "../components/ManageKeysTabContent";
import { PortalKeyEditor, type PortalKeyEditorState } from "../components/PortalKeyEditor";
import { NO_PORTAL_GRANTS, type PortalGrants } from "../portalGrants";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  createKey: vi.fn(),
  updateKey: vi.fn(),
  attempts: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    keyTemplatesApi: { list: mocks.list, create: mocks.create, update: mocks.update, remove: vi.fn() },
    portalApi: {
      ...actual.portalApi,
      createKey: mocks.createKey,
      updateKey: mocks.updateKey,
      attempts: mocks.attempts,
    },
  };
});

const WITH_RATES: AccessPolicyCapabilities = {
  ...NO_ACCESS_POLICY_CAPABILITIES,
  accessPolicy: true,
  modelFallback: true,
  ownedKeyRates: true,
};
const OLDER: AccessPolicyCapabilities = { ...WITH_RATES, ownedKeyRates: false };

const key = (id: string, name: string, more: Record<string, unknown> = {}) =>
  normalizeEndUserAPIKey({
    id,
    tenant_id: "t1",
    end_user_id: "user-1",
    name,
    disabled: false,
    is_default: false,
    "quota-limits": emptyQuotaMatrix(),
    "model-rules": [],
    ...more,
  });
const plain = key("k1", "laptop");
const cheap = key("k2", "server", {
  pricing: { rate: 0.8 },
  "daily-spending-used": 8,
  "lifetime-spending-used": 80,
  "account-spending": { day: 6, lifetime: 80 },
});
const interns: KeyTemplate = {
  id: "tpl-1",
  name: "Interns",
  "quota-limits": emptyQuotaMatrix(),
  "model-rules": [],
  pricing: { rate: 1 },
  key_ids: [],
  version: 3,
};
const account = normalizeEndUser({
  id: "user-1",
  tenant_id: "t1",
  username: "alice",
  status: "active",
  must_change_password: false,
  created_at: "",
  updated_at: "",
  version: 1,
});

const show = (node: React.ReactNode) =>
  render(
    <ThemeProvider>
      <ToastProvider>{node}</ToastProvider>
    </ThemeProvider>,
  );

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
  mocks.list.mockResolvedValue({ items: [interns], limit: 20 });
  mocks.attempts.mockResolvedValue({ items: [] });
  for (const call of [mocks.create, mocks.update]) call.mockResolvedValue(interns);
  mocks.updateKey.mockResolvedValue(plain);
  mocks.createKey.mockResolvedValue({ api_key: plain, plaintext_key: "sk-new" });
});

describe("the rate of one's own key", () => {
  const editor = (
    state: PortalKeyEditorState,
    { grants = {}, capabilities = WITH_RATES }: { grants?: Partial<PortalGrants>; capabilities?: AccessPolicyCapabilities } = {},
  ) =>
    show(
      <PortalKeyEditor
        state={state}
        account={account}
        keys={[plain, cheap]}
        capabilities={capabilities}
        grants={{ ...NO_PORTAL_GRANTS, ...grants }}
        catalog={[]}
        busy={false}
        onBusyChange={() => undefined}
        onCreated={async () => undefined}
        onSaved={async () => undefined}
        onClose={() => undefined}
      />,
    );
  const openRate = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(await screen.findByRole("tab", { name: /Billing rate/ }));
  const allModels = () => screen.queryByRole("textbox", { name: "Rate for all models" });

  test("starts from the account's; one of its own starts at the list price and has to be a number", async () => {
    const user = userEvent.setup();
    editor({ mode: "edit", key: plain });
    await openRate(user);
    expect(screen.getByRole("radio", { name: /Same as the account/ })).toBeChecked();
    expect(allModels()).toBeNull();

    await user.click(screen.getByRole("radio", { name: /A rate of its own/ }));
    expect(allModels()).toHaveValue("1");
    // 门户用户不知道也不关心后台怎么统计。
    expect(screen.queryByText(/console/i)).toBeNull();
    expect(screen.getByText(/Your account quota is not affected/)).toBeInTheDocument();

    await user.clear(allModels()!);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(allModels()).toHaveAttribute("aria-invalid", "true");
    expect(mocks.updateKey).not.toHaveBeenCalled();

    await user.type(allModels()!, "0.8");
    expect(screen.getByText("$0.8")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("k1", { pricing: { rate: 0.8 } }));
  });

  test("going back to the account's clears it, and an untouched one is not sent", async () => {
    const user = userEvent.setup();
    const { unmount } = editor({ mode: "edit", key: cheap });
    await openRate(user);
    expect(allModels()).toHaveValue("0.8");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.updateKey).not.toHaveBeenCalled();
    unmount();

    editor({ mode: "edit", key: cheap });
    await openRate(user);
    await user.click(screen.getByRole("radio", { name: /Same as the account/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("k2", { pricing: {} }));
  });

  test("a new key carries one only when it was given one", async () => {
    const user = userEvent.setup();
    const { unmount } = editor({ mode: "create" });
    await user.type(await screen.findByRole("textbox"), "phone");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(mocks.createKey).toHaveBeenCalled());
    expect(mocks.createKey.mock.calls[0]![0]).not.toHaveProperty("pricing");
    unmount();

    editor({ mode: "create" });
    await user.type(await screen.findByRole("textbox"), "tablet");
    await openRate(user);
    await user.click(screen.getByRole("radio", { name: /A rate of its own/ }));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(mocks.createKey).toHaveBeenCalledTimes(2));
    expect(mocks.createKey.mock.calls[1]![0]).toMatchObject({ name: "tablet", pricing: { rate: 1 } });
  });

  test("a key on a template takes the template's, and sends none of its own", async () => {
    const user = userEvent.setup();
    editor({ mode: "edit", key: cheap }, { grants: { keyTemplates: true } });
    const template = await screen.findByRole("radio", { name: /Interns/ });
    // 模板定成 1 倍和没定是两回事，所以写出来。
    expect(template).toHaveTextContent("1x");
    await user.click(template);
    expect(screen.queryByRole("tab", { name: /Billing rate/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("k2", { template_id: "tpl-1" }));
  });

  test("an older backend, or limits the administrator sets, leave no rate to choose", async () => {
    const { unmount } = editor({ mode: "edit", key: plain }, { capabilities: OLDER });
    expect(await screen.findByRole("tab", { name: /Quota/ })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Billing rate/ })).toBeNull();
    unmount();
    editor({ mode: "edit", key: plain }, { grants: { keyLimits: false } });
    expect(await screen.findByRole("textbox")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("the rate of a key template", () => {
  const section = (capabilities: AccessPolicyCapabilities) =>
    show(
      <KeyTemplates account={account} keys={[]} capabilities={capabilities} catalog={[]} onKeysChanged={vi.fn()} />,
    );

  test("is on its card, edited in place and saved with the rest", async () => {
    const user = userEvent.setup();
    section(WITH_RATES);
    const card = (await screen.findByText("Interns")).closest("li")!;
    expect(within(card).getByText("1x")).toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("tab", { name: /Billing rate/ }));
    expect(within(dialog).getByText("Each key records")).toBeInTheDocument();
    const rate = within(dialog).getByRole("textbox", { name: "Rate for all models" });
    await user.clear(rate);
    await user.type(rate, "0.7");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("tpl-1", 3, expect.objectContaining({ pricing: { rate: 0.7 } })),
    );
  });

  test("is neither shown nor sent to an older backend", async () => {
    const user = userEvent.setup();
    mocks.list.mockResolvedValue({ items: [{ ...interns, pricing: {} }], limit: 20 });
    section(OLDER);
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("tab", { name: /Billing rate/ })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0]![2]).not.toHaveProperty("pricing");
  });
});

describe("a key with a rate of its own among one's keys", () => {
  afterEach(() => act(() => rememberPortalLook({ keys_view: "cards" })));

  test.each([
    ["cards", "portal-key-tag"],
    ["table", "portal-key-row"],
  ] as const)("as %s: says the rate, and what the account was charged where that differs", (look, testId) => {
    rememberPortalLook({ keys_view: look });
    const actions = { onRefresh: vi.fn(), onCreate: vi.fn(), onRotate: vi.fn(), onDelete: vi.fn(), onEdit: vi.fn(), onResetPeriodSpending: vi.fn() };
    show(
      <ManageKeysTabContent
        t={(name, options) => String(i18n.t(name, options))}
        keys={[plain, cheap]}
        account={null}
        capabilities={WITH_RATES}
        {...actions}
      />,
    );
    const [own, set] = screen.getAllByTestId(testId) as [HTMLElement, HTMLElement];
    expect(within(own).queryByText(/^[\d.]+x$/)).toBeNull();
    expect(own).not.toHaveTextContent("Account:");
    expect(within(set).getByText("0.8x")).toBeInTheDocument();
    // 今天的对不上才写；一共的一样，不重复。
    expect(within(set).getAllByText(/^Account:/).map((node) => node.textContent)).toEqual([
      `Account: ${formatQuotaUsdAmount(6)}`,
    ]);
  });

  test("the portal's key keeps what the backend says about it", () => {
    const read: EndUserAPIKey = cheap;
    expect(read["account-spending"]).toEqual({ day: 6, lifetime: 80 });
    expect(plain["account-spending"]).toBeUndefined();
  });
});
