import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { ApiError } from "@code-proxy/api-client";
import { PortalStatusCard } from "../PortalStatusCard";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  serviceStatusSettingsApi: { get: mocks.get, update: mocks.update },
}));

const settings = { enabled: false, show_pools: false, notice: "", notice_max_length: 20 };

const renderCard = (canWrite = true) =>
  render(
    <ThemeProvider>
      <ToastProvider>
        <PortalStatusCard canWrite={canWrite} />
      </ToastProvider>
    </ThemeProvider>,
  );

describe("PortalStatusCard", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.get.mockResolvedValue(settings);
    // 后端保存后回整份设置。
    mocks.update.mockImplementation(async (patch: object) => ({ ...settings, ...patch }));
  });

  test("pools can only be published together with the status, and only what changed is sent", async () => {
    renderCard();
    const status = await screen.findByRole("switch", { name: "Publish service status" });
    const pools = screen.getByRole("switch", { name: "Publish what the pools have left" });
    const save = screen.getByRole("button", { name: "Save" });
    expect(status).not.toBeChecked();
    expect(pools).toBeDisabled();
    expect(save).toBeDisabled();

    await userEvent.click(status);
    expect(pools).toBeEnabled();
    await userEvent.click(save);
    expect(mocks.update).toHaveBeenCalledWith({ enabled: true });
    await waitFor(() => expect(save).toBeDisabled());
    expect(status).toBeChecked();
  });

  test("counts characters the way the backend does and refuses a notice that is too long", async () => {
    renderCard();
    const notice = await screen.findByRole("textbox");
    await userEvent.click(notice);
    await userEvent.paste("🚧".repeat(20));
    expect(screen.getByText("20 / 20")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    await userEvent.paste("!");
    expect(notice).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  test("a failed save keeps what was typed", async () => {
    mocks.update.mockRejectedValue(new Error("no database"));
    renderCard();
    await userEvent.type(await screen.findByRole("textbox"), "Maintenance");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no database");
    expect(screen.getByRole("textbox")).toHaveValue("Maintenance");
  });

  test("a read-only account can look but not change", async () => {
    renderCard(false);
    expect(await screen.findByRole("switch", { name: "Publish service status" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  const published = {
    enabled: false,
    show_pools: false,
    notice: "Maintenence",
    notice_at: "2026-12-27T13:00:00Z",
    notice_max_length: 200,
    notice_edits: true,
  };
  const rewrite = async (text: string) => {
    const field = await screen.findByRole("textbox");
    await userEvent.clear(field);
    await userEvent.type(field, text);
  };

  test("says what is up now, and lets a correction go by without telling everyone again", async () => {
    mocks.get.mockResolvedValue(published);
    renderCard();
    expect(await screen.findByText(/Showing now, published/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await rewrite("Maintenance");
    await userEvent.click(screen.getByRole("checkbox", { name: /Small correction/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.update).toHaveBeenCalledWith({ notice: "Maintenance", notice_base: "Maintenence", notice_quiet: true });
  });

  test("a new notice, and one that is taken down, are never called a correction", async () => {
    mocks.get.mockResolvedValue({ ...published, notice: "", notice_at: undefined });
    const { unmount } = renderCard();
    await rewrite("Hello");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    unmount();

    mocks.get.mockResolvedValue(published);
    renderCard();
    await rewrite("Maintenance");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.clear(screen.getByRole("textbox"));
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.update).toHaveBeenCalledWith({ notice: "", notice_base: "Maintenence" });
  });

  test("an older backend is not offered what it does not understand", async () => {
    mocks.get.mockResolvedValue({ ...published, notice_edits: undefined });
    renderCard();
    await rewrite("Maintenance");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  test("somebody else's newer notice is shown before it can be replaced", async () => {
    mocks.get.mockResolvedValueOnce(published).mockResolvedValue({ ...published, notice: "New model", show_pools: true, enabled: true });
    mocks.update.mockRejectedValueOnce(new ApiError({ message: "notice_changed", status: 409 }));
    renderCard();
    await rewrite("Maintenance over");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("“New model”");
    expect(screen.getByRole("textbox")).toHaveValue("Maintenance over");
    // 别人顺手打开的开关跟着最新的走，不会被这里的旧值关掉
    expect(screen.getByRole("switch", { name: "Publish service status" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.update).toHaveBeenLastCalledWith({ notice: "Maintenance over", notice_base: "New model" });
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
