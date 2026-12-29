import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { SubjectPortalAccess } from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { SubjectPortalAccessModal, type PortalSubject } from "../SubjectPortalAccessModal";

const mocks = vi.hoisted(() => ({
  account: { get: vi.fn(), update: vi.fn() },
  key: { get: vi.fn(), update: vi.fn() },
}));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  endUserPortalAccessApi: mocks.account,
  apiKeyPortalAccessApi: mocks.key,
}));

const ALICE: PortalSubject = { kind: "account", id: "u-1", name: "Alice" };
const LAPTOP: PortalSubject = { kind: "key", id: "k-1", name: "Laptop" };
const onClose = vi.fn();

const renderModal = (
  subject: PortalSubject = ALICE,
  can: (permission: string) => boolean = () => true,
) =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <SubjectPortalAccessModal subject={subject} can={can} onClose={onClose} />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
const row = async (name: string) =>
  (await screen.findByText(name, { selector: "p" })).closest<HTMLElement>("[data-portal-feature]")!;
const toggle = (name: string) => screen.findByRole("switch", { name });

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
});

describe("a user's own portal settings", () => {
  const access: SubjectPortalAccess = {
    profile_id: "vip",
    profile_name: "VIP",
    features: [
      { id: "today-usage", allowed: true, source: "tenant", inherited: true, inherited_from: "tenant" },
      { id: "balance", allowed: false, source: "account", own: false, inherited: true, inherited_from: "tenant" },
      { id: "service-status", allowed: false, source: "profile", inherited: false, inherited_from: "profile" },
      {
        id: "account-pools",
        allowed: false,
        source: "profile",
        inherited: true,
        inherited_from: "tenant",
        requires: "service-status",
      },
      { id: "billing", allowed: true, source: "tenant", missing: "binding", inherited: true, inherited_from: "tenant" },
      { id: "sensitive-words", allowed: true, source: "account", own: true, inherited: false, inherited_from: "tenant" },
      { id: "from-the-future", allowed: true, source: "tenant", inherited: true, inherited_from: "tenant" },
    ],
  };
  beforeEach(() => {
    mocks.account.get.mockResolvedValue(access);
    mocks.account.update.mockResolvedValue(access);
  });

  test("shows what applies now, and which switches are this user's own", async () => {
    renderModal();
    expect(await screen.findByText(/follows the quota template “VIP”/)).toBeInTheDocument();
    expect(mocks.account.get).toHaveBeenCalledWith("u-1");
    expect(await toggle("What they used today")).toBeChecked();
    expect(await toggle("How much money is left")).not.toBeChecked();
    expect(
      within(await row("How much money is left")).getByRole("button", { name: /Set here/ }),
    ).toBeInTheDocument();
    expect(within(await row("What they used today")).queryByText("Set here")).toBeNull();
    expect(
      within(await row("Service status")).getByText("Set in the quota template “VIP”"),
    ).toBeInTheDocument();
    // 什么都没改，不能保存。
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  test("saves only what was flipped; following again is sent as null", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(await toggle("What they used today"));
    await user.click(
      within(await row("How much money is left")).getByRole("button", { name: /Set here/ }),
    );
    expect(await toggle("How much money is left")).toBeChecked();
    await user.click(await toggle("Service status"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mocks.account.update).toHaveBeenCalledWith("u-1", {
        "today-usage": false,
        balance: null,
        "service-status": true,
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  test("flipping a switch back is no change at all", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(await toggle("What they used today"));
    expect(within(await row("What they used today")).getByText("Set here")).toBeInTheDocument();
    await user.click(await toggle("What they used today"));
    expect(within(await row("What they used today")).queryByText("Set here")).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  test("the picture follows the switches, and hides what is a part of something off", async () => {
    const user = userEvent.setup();
    renderModal();
    await toggle("Service status");
    const picture = () => screen.getByRole("img", { name: /The portal as users see it/ });
    expect(picture()).toHaveAccessibleName(/do not see: .*What the account pools have left/);
    await user.click(await toggle("Service status"));
    expect(picture()).toHaveAccessibleName(/They have: .*What the account pools have left.*They do not/);
  });

  test("sensitive words are given in Content Moderation, and billing says what is missing", async () => {
    renderModal();
    const words = await row("My sensitive words");
    expect(within(words).queryByRole("switch")).toBeNull();
    expect(within(words).getByRole("link", { name: "Change it in Content Moderation" })).toHaveAttribute(
      "href",
      "/access/content-moderation",
    );
    expect(within(await row("Top up and renew")).getByRole("link", { name: "Assign a plan" })).toHaveAttribute(
      "href",
      "/access/billing?tab=bindings",
    );
  });

  test("a failed save keeps what was flipped", async () => {
    const user = userEvent.setup();
    mocks.account.update.mockRejectedValueOnce(new Error("offline"));
    renderModal();
    await user.click(await toggle("What they used today"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    expect(await toggle("What they used today")).not.toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  test("somebody who may only read gets no switches and no links they cannot open", async () => {
    renderModal(ALICE, (permission) => permission === "end_users.read");
    expect(await screen.findByText(/follows the quota template “VIP”/)).toBeInTheDocument();
    expect(within(await row("What they used today")).getByText("Available")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  test("a failed read can be tried again", async () => {
    mocks.account.get.mockRejectedValueOnce(new Error("offline"));
    renderModal();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await toggle("What they used today")).toBeChecked();
  });
});

describe("one key's own portal settings", () => {
  test("follow its user, and are saved for the key", async () => {
    const access: SubjectPortalAccess = {
      profile_id: "vip",
      profile_name: "VIP",
      account_id: "u-1",
      account_name: "Alice",
      features: [
        { id: "today-usage", allowed: true, source: "tenant", inherited: true, inherited_from: "tenant" },
        { id: "balance", allowed: false, source: "account", inherited: false, inherited_from: "account" },
      ],
    };
    mocks.key.get.mockResolvedValue(access);
    mocks.key.update.mockResolvedValue(access);
    const user = userEvent.setup();
    renderModal(LAPTOP);
    expect(await screen.findByText(/follows the user “Alice”/)).toBeInTheDocument();
    expect(mocks.key.get).toHaveBeenCalledWith("k-1");
    expect(
      within(await row("How much money is left")).getByText("Set for the user “Alice”"),
    ).toBeInTheDocument();
    await user.click(await toggle("How much money is left"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.key.update).toHaveBeenCalledWith("k-1", { balance: true }));
    expect(mocks.account.get).not.toHaveBeenCalled();
  });

  test("a key of nobody follows the portal settings", async () => {
    mocks.key.get.mockResolvedValue({
      profile_id: "",
      profile_name: "",
      features: [
        { id: "balance", allowed: true, source: "tenant", inherited: true, inherited_from: "tenant" },
      ],
    } satisfies SubjectPortalAccess);
    renderModal(LAPTOP);
    expect(await screen.findByText(/follows the portal settings\./)).toBeInTheDocument();
  });
});

test("a backend that can only explain gets the answers without switches", async () => {
  mocks.account.get.mockResolvedValue({
    profile_id: "vip",
    profile_name: "VIP",
    features: [
      { id: "service-status", allowed: false, source: "profile" },
      { id: "account-pools", allowed: false, source: "profile", blocked_by: "service-status" },
      { id: "manage-keys", allowed: true, source: "tenant" },
      { id: "billing", allowed: true, source: "tenant", missing: "binding" },
    ],
  } satisfies SubjectPortalAccess);
  renderModal();
  const status = await row("Service status");
  expect(await within(status).findByText("Not shown")).toBeInTheDocument();
  expect(within(status).getByText("Set in the quota template “VIP”")).toBeInTheDocument();
  expect(
    within(await row("What the account pools have left")).getByText(/“Service status” is off/),
  ).toBeInTheDocument();
  expect(within(await row("Manage their own keys")).getByText("Available")).toBeInTheDocument();
  // 给了却还差一步，用户眼下照样看不到。
  expect(within(await row("Top up and renew")).getByText("Not shown")).toBeInTheDocument();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});
