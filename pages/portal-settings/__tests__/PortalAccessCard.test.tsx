import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { PortalAccessCard } from "../PortalAccessCard";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  feed: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  portalAccessApi: { get: mocks.get, update: mocks.update },
  quotaResetsApi: { get: mocks.feed },
}));

const access = {
  features: [
    { id: "quota-resets", default: false, ready: true, exceptions: { dev: true } },
    { id: "service-status", default: true, ready: false, exceptions: {} },
    { id: "manage-keys", default: true, ready: true, exceptions: {} },
    { id: "something-newer", default: true, ready: true, exceptions: {} },
  ],
  profiles: [
    { id: "dev", name: "Developers", accounts: 3 },
    { id: "intern", name: "Interns", accounts: 1 },
  ],
  unbound_accounts: 2,
};

const renderCard = (canWrite = true) =>
  render(
    <ThemeProvider>
      <ToastProvider>
        <PortalAccessCard canWrite={canWrite} />
      </ToastProvider>
    </ThemeProvider>,
  );
const open = async (canWrite = true) => {
  renderCard(canWrite);
  await screen.findAllByRole("switch");
};
const pick = (name: RegExp) =>
  userEvent.click(
    within(screen.getByRole("navigation", { name: "Quota template" })).getByRole("button", {
      name,
    }),
  );

describe("PortalAccessCard", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.get.mockResolvedValue(access);
    mocks.update.mockResolvedValue(access);
    mocks.feed.mockResolvedValue({ provider: "codex", accounts: 0, waves: [], reading: false });
  });

  test("lets one profile see what the others do not, and sends only that", async () => {
    await open();
    // 面板不认识的功能不列出来
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(screen.getByRole("switch", { name: "Codex quota resets" })).not.toBeChecked();
    expect(screen.getByText("1 profile differs")).toBeInTheDocument();
    expect(screen.getByText(/Service status is not published yet/)).toBeInTheDocument();
    expect(screen.getByText(/There are no Codex accounts/)).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();

    await pick(/Interns/);
    await userEvent.click(screen.getByRole("switch", { name: "Codex quota resets" }));
    expect(screen.getByRole("button", { name: "Set separately" })).toBeInTheDocument();
    await userEvent.click(save);
    expect(mocks.update).toHaveBeenCalledWith({ profiles: { intern: { "quota-resets": true } } });
    // 存好以后按后端回的那一份显示，没有改动可存了。
    await waitFor(() => expect(save).toBeDisabled());
  });

  test("a profile can go back to following the default", async () => {
    await open();
    await pick(/Developers/);
    expect(screen.getByRole("switch", { name: "Codex quota resets" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Set separately" }));
    expect(screen.getByRole("switch", { name: "Codex quota resets" })).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.update).toHaveBeenCalledWith({ profiles: { dev: { "quota-resets": null } } });
  });

  test("what was switched can be put back without saving", async () => {
    await open();
    await userEvent.click(screen.getByRole("switch", { name: "Codex quota resets" }));
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("switch", { name: "Codex quota resets" })).not.toBeChecked();
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  test("a failed save keeps what was switched", async () => {
    mocks.update.mockRejectedValue(new Error("no database"));
    await open();
    await userEvent.click(screen.getByRole("switch", { name: "Codex quota resets" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no database");
    expect(screen.getByRole("switch", { name: "Codex quota resets" })).toBeChecked();
  });

  test("a failed read can be tried again", async () => {
    mocks.get.mockRejectedValueOnce(new Error("offline"));
    renderCard();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findAllByRole("switch")).toHaveLength(3);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("a read-only account can look but not change", async () => {
    await open(false);
    for (const item of screen.getAllByRole("switch")) expect(item).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });
});
