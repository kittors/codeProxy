import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_PORTAL_APPEARANCE, type PortalAppearance } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { PortalSettingsPage } from "../PortalSettingsPage";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  status: vi.fn(),
  switches: vi.fn(),
  setSwitch: vi.fn(),
  words: vi.fn(),
  setWords: vi.fn(),
  feed: vi.fn(),
  announcements: vi.fn(),
  look: vi.fn(),
  setLook: vi.fn(),
  auth: {
    current: { can: (_permission: string): boolean => true } as {
      can: (permission: string) => boolean;
      state?: { principal: { effective_tenant: { slug: string } } };
    },
  },
}));

vi.mock("@app/providers/AuthProvider", () => ({ useOptionalAuth: () => mocks.auth.current }));
vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    configApi: { getConfig: mocks.getConfig },
    serviceStatusSettingsApi: { get: mocks.status, update: vi.fn() },
    portalSwitchesApi: { get: mocks.switches, set: mocks.setSwitch },
    wordPolicyApi: {
      ...actual.wordPolicyApi,
      portal: mocks.words,
      setPortalDefault: mocks.setWords,
    },
    quotaResetsApi: { get: mocks.feed },
    announcementsApi: { ...actual.announcementsApi, list: mocks.announcements },
    portalAppearanceApi: { get: mocks.look, update: mocks.setLook },
  };
});

const CURRENT = {
  "service-status": true,
  "portal-access": true,
  "portal-features": true,
  "quota-resets": true,
};

type Feature = {
  id: string;
  default: boolean;
  key_default?: boolean;
  requires?: string;
  ready: boolean;
  missing?: string;
  exceptions: Record<string, boolean>;
  keys?: number;
};
let features: Feature[] = [];
const feature = (id: string, on: boolean, more: Partial<Feature> = {}): Feature => ({
  id,
  default: on,
  ready: true,
  exceptions: {},
  ...more,
});

const renderPage = (address = "/access/portal-settings") =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <ThemeProvider>
        <ToastProvider>
          <PortalSettingsPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

// 整套测试一起跑时机器很忙，第一次渲染就可能超过默认的 1 秒。
const toggle = (name: string) => screen.findByRole("switch", { name }, { timeout: 5000 });
const row = async (name: string) =>
  (await toggle(name)).closest<HTMLElement>("[data-portal-feature]")!;

const openTab = async (name: string) => userEvent.click(await screen.findByRole("tab", { name }));

const picture = () => screen.getByRole("img", { name: /The portal as users see it/ });

describe("PortalSettingsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.auth.current = { can: () => true };
    mocks.getConfig.mockResolvedValue({ capabilities: CURRENT });
    mocks.status.mockResolvedValue({ notice: "", notice_max_length: 500 });
    mocks.words.mockResolvedValue({
      default_allowed: true,
      users: [
        { id: "u1", override: false },
        { id: "u2", override: null },
      ],
    });
    mocks.setWords.mockImplementation(async (allowed: boolean) => ({ default_allowed: allowed }));
    mocks.feed.mockResolvedValue({ provider: "codex", accounts: 0, waves: [], reading: false });
    features = [
      feature("service-status", false),
      feature("account-pools", true, { requires: "service-status" }),
      feature("reset-periods", false, { requires: "account-pools" }),
      feature("quota-resets", false),
      feature("manage-keys", true, { exceptions: { vip: false, trial: false } }),
      feature("privacy-masking", true),
      feature("billing", true, { ready: false, missing: "switch" }),
      feature("from-the-future", true),
    ];
    mocks.switches.mockImplementation(async () => features);
    mocks.setSwitch.mockImplementation(async (_capabilities: unknown, id: string, on: boolean) => {
      features = features.map((item) => (item.id === id ? { ...item, default: on } : item));
      return features;
    });
  });

  test("lists every feature by where people meet it", async () => {
    renderPage();
    await toggle("Service status");
    const names = (group: string) =>
      within(screen.getByRole("region", { name: group }))
        .getAllByRole("switch")
        .map((item) => item.getAttribute("aria-label"));
    expect(names("Usage page")).toEqual([
      "Service status",
      "What the account pools have left",
      "Daily use and return of the pools",
      "Codex quota resets",
    ]);
    expect(names("My keys")).toEqual(["Manage their own keys"]);
    expect(names("Pages in the menu")).toEqual([
      "My sensitive words",
      "Privacy masking",
      "Top up and renew",
    ]);
    expect(screen.queryByText(/from-the-future/)).not.toBeInTheDocument();
  });

  test("a switch saves by itself, and brings what is part of it along", async () => {
    renderPage();
    const status = await toggle("Service status");
    const pools = await toggle("What the account pools have left");
    // 它属于还没打开的服务状态：整个收起，只在上一级说打开后还有什么。
    expect(pools.closest("[inert]")).not.toBeNull();
    expect(
      within(await row("Service status")).getByText(
        "Once on, you can also publish: What the account pools have left.",
      ),
    ).toBeInTheDocument();
    expect(picture()).toHaveAccessibleName(/do not see: Service status, /);

    await userEvent.click(status);
    expect(mocks.setSwitch).toHaveBeenCalledWith(expect.anything(), "service-status", true, "account");
    expect(status).toBeChecked();
    expect(pools.closest("[inert]")).toBeNull();
    expect(pools).toBeChecked();
    // 画面跟着变，充值还差一步，照样算看不到。
    expect(picture()).toHaveAccessibleName(
      /They have: Service status, What the account pools have left, .*do not see: .*Top up and renew/,
    );
    expect(await screen.findByText(/In effect/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  test("the key lookup has switches of its own, and says what the other side still shows", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: { ...CURRENT, "portal-keys": true } });
    features = [
      feature("models", true, { key_default: false }),
      feature("balance", false, { key_default: true, keys: 2 }),
      feature("manage-keys", true),
    ];
    mocks.setSwitch.mockImplementation(async (_capabilities: unknown, id: string, on: boolean, audience: string) => {
      const field = audience === "key" ? "key_default" : "default";
      features = features.map((item) => (item.id === id ? { ...item, [field]: on } : item));
      return features;
    });
    renderPage();
    // 用户那边关了余额，查询页还开着：说一声，点过去就能一起关。
    expect(await toggle("How much money is left")).not.toBeChecked();
    const other = within(await row("How much money is left")).getByRole("link", { name: "Still shown in the key lookup" });
    expect(screen.queryByText(/keys set this one/)).toBeNull();
    await userEvent.click(other);
    expect(screen.getByRole("radio", { name: "Key lookup" })).toBeChecked();
    expect(await toggle("How much money is left")).toBeChecked();
    // 自己管理 Key、敏感词要登录才有。
    expect(screen.queryByRole("switch", { name: "Manage their own keys" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "My sensitive words" })).toBeNull();

    await userEvent.click(await toggle("Available models"));
    expect(mocks.setSwitch).toHaveBeenCalledWith(expect.anything(), "models", true, "key");
    await userEvent.click(await toggle("How much money is left"));
    await waitFor(() => expect(mocks.setSwitch).toHaveBeenLastCalledWith(expect.anything(), "balance", false, "key"));
    await userEvent.click(screen.getByRole("radio", { name: "Portal users" }));
    expect(await toggle("Available models")).toBeChecked();
  });

  test("one that could not be saved goes back and says why", async () => {
    mocks.setSwitch.mockRejectedValue(new Error("no database"));
    renderPage();
    const masking = await toggle("Privacy masking");
    await userEvent.click(masking);
    expect(await screen.findByText(/no database/)).toBeInTheDocument();
    await waitFor(() => expect(masking).toBeChecked());
    expect(screen.queryByText(/In effect/)).not.toBeInTheDocument();
  });

  test("quick flips are saved one after another and end where the last one left them", async () => {
    const order: string[] = [];
    const finish: (() => void)[] = [];
    const save = mocks.setSwitch.getMockImplementation()!;
    mocks.setSwitch.mockImplementation(async (capabilities: unknown, id: string, on: boolean) => {
      order.push(`${id}:${on}`);
      await new Promise<void>((resolve) => finish.push(resolve));
      return save(capabilities, id, on);
    });
    renderPage();
    const resets = await toggle("Codex quota resets");
    const masking = await toggle("Privacy masking");
    await userEvent.click(resets);
    await userEvent.click(masking);
    await userEvent.click(resets);
    expect(order).toEqual(["quota-resets:true"]);
    expect(resets).not.toBeChecked();
    expect(masking).not.toBeChecked();
    for (let step = 0; step < 3; step += 1) {
      await waitFor(() => expect(finish).toHaveLength(step + 1));
      finish[step]!();
      // 前面的存完，后拨的不许先跳回去
      await waitFor(() => expect(order.length).toBe(Math.min(step + 2, 3)));
      expect(resets).not.toBeChecked();
      expect(masking).not.toBeChecked();
    }
    expect(order).toEqual(["quota-resets:true", "privacy-masking:false", "quota-resets:false"]);
    expect(await screen.findByText(/In effect/)).toBeInTheDocument();
  });

  test("says which step billing still needs and leads there, but only while it is on", async () => {
    renderPage();
    const billing = await row("Top up and renew");
    expect(within(billing).getByText(/not turned on yet/)).toBeInTheDocument();
    expect(within(billing).getByRole("link", { name: "Turn it on" })).toHaveAttribute(
      "href",
      "/access/billing",
    );
    await userEvent.click(within(billing).getByRole("switch"));
    expect(within(billing).queryByText(/not turned on yet/)).not.toBeInTheDocument();
  });

  test("each missing step leads to where it is done", async () => {
    features = features.map((item) =>
      item.id === "billing" ? { ...item, ready: true, missing: "binding" } : item,
    );
    renderPage();
    expect(
      within(await row("Top up and renew")).getByRole("link", { name: "Assign a plan" }),
    ).toHaveAttribute("href", "/access/billing?tab=bindings");
  });

  test("tells how many templates and users have their own setting, and where that is", async () => {
    renderPage();
    const keys = await row("Manage their own keys");
    expect(within(keys).getByText(/2 quota templates set this one themselves/)).toBeInTheDocument();
    expect(within(keys).getByRole("link")).toHaveAttribute("href", "/access/api-key-permissions");
    const words = await row("My sensitive words");
    expect(await within(words).findByText(/1 user has a setting of their own/)).toBeInTheDocument();
    await userEvent.click(within(words).getByRole("switch"));
    expect(mocks.setWords).toHaveBeenCalledWith(false);
    expect(within(words).getByRole("switch")).not.toBeChecked();
  });

  test("sensitive words need the permission for them, and do not hold up the rest", async () => {
    mocks.auth.current = { can: (permission) => permission !== "content_moderation.read" };
    const { unmount } = renderPage();
    await toggle("Service status");
    expect(screen.queryByRole("switch", { name: "My sensitive words" })).not.toBeInTheDocument();
    expect(mocks.words).not.toHaveBeenCalled();
    unmount();

    mocks.auth.current = { can: () => true };
    mocks.words.mockRejectedValue(new Error("503"));
    renderPage();
    expect(await screen.findByText(/Could not read the current setting/)).toBeInTheDocument();
    expect(await toggle("Service status")).toBeEnabled();
    expect(screen.queryByRole("switch", { name: "My sensitive words" })).not.toBeInTheDocument();
  });

  test("shows how the quota reset news is read once somebody may see it", async () => {
    renderPage();
    const resets = await row("Codex quota resets");
    expect(within(resets).queryByText(/no Codex accounts/)).not.toBeInTheDocument();
    await userEvent.click(within(resets).getByRole("switch"));
    expect(await within(resets).findByText(/no Codex accounts/)).toBeInTheDocument();
  });

  test("a notice shows in the picture while it is being written", async () => {
    renderPage("/access/portal-settings?tab=notice");
    const box = await screen.findByRole("textbox", { name: "Notice" });
    await userEvent.type(box, "Back at 23:10");
    const letter = document.querySelector(".ps-letter .ps-real")!;
    expect(letter).toHaveTextContent("Back at 23:10");
    expect(letter).toHaveAttribute("data-draft");
    // 切去别的标签再回来，写了一半的还在。
    await openTab("Features");
    expect(screen.queryByRole("textbox", { name: "Notice" })).toBeNull();
    await openTab("Notice");
    expect(screen.getByRole("textbox", { name: "Notice" })).toHaveValue("Back at 23:10");
  });

  test("with the announcements page the settings only say how many are up and lead there", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: { ...CURRENT, announcements: true } });
    const item = { title: "", level: "normal", status: "live" };
    mocks.announcements.mockResolvedValue({
      items: [
        { ...item, id: "1", body: "Prices went down" },
        { ...item, id: "2", body: "Long text", title: "Maintenance", level: "important" },
        { ...item, id: "3", body: "Next week", status: "scheduled" },
        { ...item, id: "4", body: "Last week", status: "over" },
      ],
    });
    renderPage("/access/portal-settings?tab=notice");
    expect(await screen.findByText("2 showing")).toBeInTheDocument();
    expect(screen.getByText("1 scheduled")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Write one" })).toHaveAttribute("href", "/access/announcements");
    expect(screen.queryByRole("textbox", { name: "Notice" })).not.toBeInTheDocument();
    // 画面里放的是用户最先看到的那条
    await waitFor(() =>
      expect(document.querySelector(".ps-letter .ps-real")).toHaveTextContent("Maintenance"),
    );
  });

  test("looking at a feature turns the picture to its page", async () => {
    renderPage();
    await userEvent.hover(await row("Manage their own keys"));
    await waitFor(() => expect(document.querySelector(".ps-keys")).toHaveAttribute("data-show"));
    expect(document.querySelector('[data-scene="manage-keys"]')).toHaveAttribute("data-lit");
    // 离开后停在原页，不跳回去。
    await userEvent.unhover(await row("Manage their own keys"));
    expect(document.querySelector("[data-lit]")).toBeNull();
    expect(document.querySelector(".ps-keys")).toHaveAttribute("data-show");
  });

  test("the two addresses have a tab of their own, each with who it is for", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderPage();
    await openTab("Addresses");
    await user.click(
      await screen.findByRole("button", { name: "Copy the address of User portal" }),
    );
    expect(await screen.findByText(/Copied the User portal address/)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/manage/portal`);
    expect(screen.getByText("For people who only have a key")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Key lookup" }));
    expect(open).toHaveBeenCalledWith(
      `${window.location.origin}/manage/key`,
      "_blank",
      "noopener,noreferrer",
    );
    open.mockRestore();
  });

  test("sign-up needs the address that names the tenant, so that one comes first", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: { ...CURRENT, registration: true } });
    mocks.auth.current = { can: () => true, state: { principal: { effective_tenant: { slug: "acme" } } } };
    renderPage("/access/portal-settings?tab=address");
    await screen.findByRole("button", { name: "Copy the address of This tenant's portal" });
    const shown = screen.getAllByRole("button", { name: /^Copy the address of/ }).map((button) => button.getAttribute("aria-label"));
    expect(shown).toEqual([
      "Copy the address of This tenant's portal",
      "Copy the address of User portal",
      "Copy the address of Key lookup",
    ]);
    expect(screen.getByText(/\/manage\/portal\?tenant=acme$/)).toBeInTheDocument();
    expect(screen.getByText(/nobody can sign up/)).toBeInTheDocument();
  });

  test("a backend without the settings gets the addresses and no request", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: {} });
    renderPage();
    expect(await screen.findByText(/no portal settings yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy the address of User portal/ })).toBeVisible();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    for (const call of [mocks.status, mocks.switches, mocks.words, mocks.feed, mocks.look])
      expect(call).not.toHaveBeenCalled();
  });

  test("a backend from before the templates carried exceptions says so instead of pointing there", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: { ...CURRENT, "portal-features": false } });
    renderPage();
    const keys = await row("Manage their own keys");
    expect(within(keys).getByText(/2 quota templates/)).toBeInTheDocument();
    expect(within(keys).queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/once the backend is upgraded/)).toBeInTheDocument();
  });

  test("not being able to ask the backend is an error to retry, not an old backend", async () => {
    mocks.getConfig.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await toggle("Service status")).toBeInTheDocument();
  });

  test("somebody who may only read sees everything and can change nothing", async () => {
    mocks.auth.current = { can: (permission) => permission.endsWith(".read") };
    renderPage();
    await toggle("Service status");
    for (const item of screen.getAllByRole("switch")) expect(item).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
  });

  describe("appearance", () => {
    let look: PortalAppearance;
    const choice = (question: string, name: string) =>
      within(screen.getByRole("group", { name: question })).getByRole("radio", { name });

    beforeEach(() => {
      look = DEFAULT_PORTAL_APPEARANCE;
      mocks.getConfig.mockResolvedValue({ capabilities: { ...CURRENT, "portal-appearance": true } });
      mocks.look.mockImplementation(async () => look);
      mocks.setLook.mockImplementation(async (change: Partial<PortalAppearance>) => {
        look = { ...look, ...change };
        return look;
      });
    });

    test("a choice saves only itself and the picture changes at once", async () => {
      renderPage();
      await openTab("Appearance");
      await waitFor(() => expect(choice("My keys", "Cards")).toBeChecked());
      // 「我的 Key」怎么摆，要看得到那一页。
      expect(document.querySelector(".ps-keys")).toHaveAttribute("data-show");
      expect(document.querySelector('[data-scene-view="cards"]')).toBeInTheDocument();

      await userEvent.click(choice("My keys", "Table"));
      expect(document.querySelector('[data-scene-view="table"]')).toBeInTheDocument();
      expect(await screen.findByText(/Portals that are open change/)).toBeInTheDocument();
      await userEvent.click(choice("Spacing", "Compact"));
      await userEvent.click(choice("Text size", "Large"));
      await userEvent.click(choice("Page width", "Wide"));
      await waitFor(() =>
        expect(mocks.setLook.mock.calls.map(([change]) => change)).toEqual([
          { keys_view: "table" },
          { density: "compact" },
          { text_size: "large" },
          { width: "wide" },
        ]),
      );
      const scene = picture();
      expect(scene).toHaveAttribute("data-density", "compact");
      expect(scene).toHaveAttribute("data-text", "large");
      expect(scene).toHaveAttribute("data-width", "wide");
    });

    test("one that could not be saved goes back and says why", async () => {
      renderPage("/access/portal-settings?tab=look");
      await waitFor(() => expect(choice("My keys", "Cards")).toBeChecked());
      mocks.setLook.mockRejectedValueOnce(new Error("storage is down"));
      await userEvent.click(choice("My keys", "Table"));
      expect(await screen.findByText(/back to what it was: storage is down/)).toBeInTheDocument();
      expect(choice("My keys", "Cards")).toBeChecked();
    });

    test("somebody who may only read sees the choices and cannot change them", async () => {
      mocks.auth.current = { can: (permission) => permission.endsWith(".read") };
      renderPage("/access/portal-settings?tab=look");
      await waitFor(() => expect(choice("Page width", "Standard")).toBeChecked());
      for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    });

    test("an older backend has no such tab, and an address that asks for it opens the first one", async () => {
      mocks.getConfig.mockResolvedValue({ capabilities: CURRENT });
      renderPage("/access/portal-settings?tab=look");
      expect(await toggle("Service status")).toBeInTheDocument();
      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
        "Features",
        "Notice",
        "Addresses",
      ]);
      expect(mocks.look).not.toHaveBeenCalled();
    });
  });
});
