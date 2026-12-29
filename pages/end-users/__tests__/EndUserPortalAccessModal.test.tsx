import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { EndUser, EndUserPortalAccess } from "@code-proxy/api-client";
import { ThemeProvider } from "@code-proxy/ui";
import { EndUserPortalAccessModal } from "../components/EndUserPortalAccessModal";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  endUserPortalAccessApi: { get: mocks.get },
}));

const alice = { id: "u-1", username: "alice", display_name: "Alice" } as EndUser;
const access: EndUserPortalAccess = {
  profile_id: "vip",
  profile_name: "VIP",
  features: [
    { id: "service-status", allowed: false, source: "profile" },
    { id: "account-pools", allowed: false, source: "profile", blocked_by: "service-status" },
    { id: "manage-keys", allowed: true, source: "tenant" },
    { id: "billing", allowed: true, source: "tenant", missing: "binding" },
    { id: "sensitive-words", allowed: true, source: "account" },
    { id: "from-the-future", allowed: true, source: "tenant" },
  ],
};

const renderModal = (can: (permission: string) => boolean = () => true) =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <EndUserPortalAccessModal user={alice} can={can} onClose={() => undefined} />
      </ThemeProvider>
    </MemoryRouter>,
  );
const row = async (name: string) =>
  (await screen.findByText(name, { selector: "p" })).closest("li")!;

describe("EndUserPortalAccessModal", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.get.mockResolvedValue(access);
  });

  test("says for every feature whether the user gets it and what decides that", async () => {
    renderModal();
    expect(await screen.findByText("Uses the quota template “VIP”.")).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith("u-1");

    const status = await row("Service status");
    expect(within(status).getByText("Not shown")).toBeInTheDocument();
    expect(within(status).getByText("Set in the quota template “VIP”")).toBeInTheDocument();
    const pools = await row("What the account pools have left");
    expect(within(pools).getByText(/“Service status” is off/)).toBeInTheDocument();
    const keys = await row("Manage their own keys");
    expect(within(keys).getByText("Available")).toBeInTheDocument();
    // 跟着大家走的不逐条写，最后统一说一句。
    expect(keys.querySelectorAll("p")).toHaveLength(1);
    expect(screen.getByText(/the portal settings decide/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /do not see: .*Service status/ })).toBeInTheDocument();
    expect(
      within(await row("My sensitive words")).getByText(/Set for this user/),
    ).toBeInTheDocument();
  });

  test("given but with a step missing is not something the user sees yet", async () => {
    renderModal();
    const billing = await row("Top up and renew");
    expect(await within(billing).findByText("Not shown")).toBeInTheDocument();
    expect(within(billing).getByRole("link", { name: "Assign a plan" })).toHaveAttribute(
      "href",
      "/access/billing?tab=bindings",
    );
  });

  test("leads only to the pages this admin may open", async () => {
    renderModal((permission) => permission === "end_users.read");
    await screen.findByText("Uses the quota template “VIP”.");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  test("a failed read can be tried again", async () => {
    mocks.get.mockRejectedValueOnce(new Error("offline"));
    renderModal();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Uses the quota template “VIP”.")).toBeInTheDocument();
  });
});
