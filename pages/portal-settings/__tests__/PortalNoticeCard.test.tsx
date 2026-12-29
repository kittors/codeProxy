import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { ApiError } from "@code-proxy/api-client";
import { PortalNoticeCard } from "../PortalNoticeCard";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  serviceStatusSettingsApi: { get: mocks.get, update: mocks.update },
}));

const empty = { enabled: false, show_pools: false, notice: "", notice_max_length: 20 };
const live = {
  ...empty,
  notice: "Maintenence",
  notice_at: "2026-12-27T13:00:00Z",
  notice_max_length: 200,
  notice_edits: true,
};

const renderCard = (canWrite = true) =>
  render(
    <ThemeProvider>
      <ToastProvider>
        <PortalNoticeCard canWrite={canWrite} />
      </ToastProvider>
    </ThemeProvider>,
  );

const publish = () => screen.getByRole("button", { name: "Publish" });
const rewrite = async (text: string) => {
  const field = await screen.findByRole("textbox", { name: "Notice" });
  await userEvent.clear(field);
  await userEvent.type(field, text);
};

describe("PortalNoticeCard", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.get.mockResolvedValue(empty);
    // 后端保存后回整份设置。
    mocks.update.mockImplementation(async (patch: object) => ({ ...empty, ...patch }));
  });

  test("publishes only the notice, and says that nothing is up until then", async () => {
    renderCard();
    expect(await screen.findByText("No notice right now")).toBeInTheDocument();
    expect(publish()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Take down" })).not.toBeInTheDocument();
    await rewrite("  Hello ");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(publish());
    expect(mocks.update).toHaveBeenCalledWith({ notice: "Hello", notice_base: "" });
    expect(await screen.findByText("Showing now")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Hello");
  });

  test("counts characters the way the backend does and refuses a notice that is too long", async () => {
    renderCard();
    const notice = await screen.findByRole("textbox");
    await userEvent.click(notice);
    await userEvent.paste("🚧".repeat(20));
    expect(screen.getByText("20 / 20")).toBeInTheDocument();
    expect(publish()).toBeEnabled();
    await userEvent.paste("!");
    expect(notice).toHaveAttribute("aria-invalid", "true");
    expect(publish()).toBeDisabled();
  });

  test("a failed save keeps what was typed", async () => {
    mocks.update.mockRejectedValue(new Error("no database"));
    renderCard();
    await rewrite("Maintenance");
    await userEvent.click(publish());
    expect(await screen.findByRole("alert")).toHaveTextContent("no database");
    expect(screen.getByRole("textbox")).toHaveValue("Maintenance");
  });

  test("a read-only account can look but not change", async () => {
    mocks.get.mockResolvedValue(live);
    renderCard(false);
    expect(await screen.findByRole("textbox")).toBeDisabled();
    expect(screen.getByText(/Showing now, published/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("lets a correction go by without telling everyone again", async () => {
    mocks.get.mockResolvedValue(live);
    renderCard();
    expect(await screen.findByText(/Showing now, published/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await rewrite("Maintenance");
    await userEvent.click(screen.getByRole("checkbox", { name: /Small correction/ }));
    await userEvent.click(publish());
    expect(mocks.update).toHaveBeenCalledWith({
      notice: "Maintenance",
      notice_base: "Maintenence",
      notice_quiet: true,
    });
  });

  test("taking it down is a button of its own; emptying the box publishes nothing", async () => {
    mocks.get.mockResolvedValue(live);
    renderCard();
    await userEvent.clear(await screen.findByRole("textbox"));
    expect(publish()).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect(mocks.update).toHaveBeenCalledWith({ notice: "", notice_base: "Maintenence" });
    expect(await screen.findByText("No notice right now")).toBeInTheDocument();
  });

  test("taking it down keeps the next one somebody is writing", async () => {
    mocks.get.mockResolvedValue(live);
    renderCard();
    await rewrite("Next week");
    await userEvent.click(screen.getByRole("button", { name: "Take down" }));
    await screen.findByText("No notice right now");
    expect(screen.getByRole("textbox")).toHaveValue("Next week");
    expect(publish()).toBeEnabled();
  });

  test("an older backend is not offered what it does not understand", async () => {
    mocks.get.mockResolvedValue({ ...live, notice_edits: undefined });
    renderCard();
    await rewrite("Maintenance");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  test("somebody else's newer notice is shown before it can be replaced", async () => {
    mocks.get.mockResolvedValueOnce(live).mockResolvedValue({ ...live, notice: "New model" });
    mocks.update.mockRejectedValueOnce(new ApiError({ message: "notice_changed", status: 409 }));
    renderCard();
    await rewrite("Maintenance over");
    await userEvent.click(publish());
    expect(await screen.findByRole("alert")).toHaveTextContent("“New model”");
    expect(screen.getByRole("textbox")).toHaveValue("Maintenance over");
    await userEvent.click(publish());
    expect(mocks.update).toHaveBeenLastCalledWith({
      notice: "Maintenance over",
      notice_base: "New model",
    });
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
