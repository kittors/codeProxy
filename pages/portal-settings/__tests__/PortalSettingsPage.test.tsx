import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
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
  auth: { current: { can: (_permission: string): boolean => true } },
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
  requires?: string;
  ready: boolean;
  missing?: string;
  exceptions: Record<string, boolean>;
};
let features: Feature[] = [];
const feature = (id: string, on: boolean, more: Partial<Feature> = {}): Feature => ({
  id,
  default: on,
  ready: true,
  exceptions: {},
  ...more,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <PortalSettingsPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

const toggle = (name: string) => screen.findByRole("switch", { name });
const row = async (name: string) => (await toggle(name)).closest("li")!;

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
    expect(names("Pages of their own")).toEqual([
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
    // 自己的开关是开的，但它属于还没打开的服务状态：用户看不到，也拨不动。
    expect(pools).not.toBeChecked();
    expect(pools).toBeDisabled();
    expect(
      within(await row("What the account pools have left")).getByText(
        "Turn on “Service status” first.",
      ),
    ).toBeInTheDocument();

    await userEvent.click(status);
    expect(mocks.setSwitch).toHaveBeenCalledWith(expect.anything(), "service-status", true);
    expect(status).toBeChecked();
    expect(pools).toBeChecked();
    expect(pools).toBeEnabled();
    expect(await screen.findByText(/In effect/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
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

  test("the two addresses are in the header, each with who it is for", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderPage();
    await user.click(screen.getByRole("button", { name: "Copy address" }));
    await user.click(
      await screen.findByRole("menuitem", { name: /User portal.*username and password/ }),
    );
    expect(await screen.findByText(/Copied the User portal address/)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/manage/portal`);
    await user.click(screen.getByRole("button", { name: "See what users see" }));
    await user.click(await screen.findByRole("menuitem", { name: /Key lookup/ }));
    expect(open).toHaveBeenCalledWith(
      `${window.location.origin}/manage/key`,
      "_blank",
      "noopener,noreferrer",
    );
    open.mockRestore();
  });

  test("a backend without the settings gets the addresses and no request", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: {} });
    renderPage();
    expect(await screen.findByText(/no portal settings yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy address" })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    for (const call of [mocks.status, mocks.switches, mocks.words, mocks.feed])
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
});
