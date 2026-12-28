import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { LogsPage } from "../LogsPage";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";

const mocks = vi.hoisted(() => ({
  fetchLogs: vi.fn(),
  fetchErrorLogs: vi.fn(),
  clearLogs: vi.fn(),
  downloadErrorLog: vi.fn(),
  downloadRequestLogById: vi.fn(),
  can: vi.fn((_permission: string) => true),
}));

vi.mock("@app/providers/AuthProvider", () => ({
  useOptionalAuth: () => ({ can: mocks.can, state: {}, actions: {} }),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    logsApi: {
      ...mod.logsApi,
      fetchLogs: mocks.fetchLogs,
      fetchErrorLogs: mocks.fetchErrorLogs,
      clearLogs: mocks.clearLogs,
      downloadErrorLog: mocks.downloadErrorLog,
      downloadRequestLogById: mocks.downloadRequestLogById,
    },
  };
});

function renderLogsPage() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <LogsPage />
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe("LogsPage", () => {
  afterEach(async () => {
    await i18n.changeLanguage("zh-CN");
    vi.clearAllMocks();
  });

  test("somebody who may only read the logs gets no clear button", async () => {
    await i18n.changeLanguage("en");
    mocks.fetchLogs.mockResolvedValue({ lines: ["one line"], "latest-timestamp": null });
    const clear = { name: i18n.t("logs_page.clear") };

    renderLogsPage();
    expect(await screen.findByRole("button", clear)).toBeInTheDocument();
    cleanup();

    mocks.can.mockImplementation((permission) => permission === "system.logs.read");
    renderLogsPage();
    await waitFor(() => expect(mocks.fetchLogs).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("button", clear)).not.toBeInTheDocument();
    mocks.can.mockImplementation(() => true);
  });

  test("uses a backend-safe limit for the initial log fetch", async () => {
    await i18n.changeLanguage("zh-CN");

    mocks.fetchLogs.mockResolvedValue({
      lines: [],
      "latest-timestamp": null,
    });

    renderLogsPage();

    await waitFor(() => expect(mocks.fetchLogs).toHaveBeenCalledWith({ limit: 20000 }));
  });

  test("treats an empty error log list as loaded instead of retrying", async () => {
    await i18n.changeLanguage("zh-CN");
    const user = userEvent.setup();

    mocks.fetchLogs.mockResolvedValue({
      lines: [],
      "latest-timestamp": null,
    });
    mocks.fetchErrorLogs
      .mockResolvedValueOnce({ files: [] })
      .mockImplementation(() => new Promise(() => undefined));

    renderLogsPage();

    await user.click(await screen.findByRole("tab", { name: "错误日志" }));

    expect(await screen.findByText("暂无错误日志")).toBeInTheDocument();
    await waitFor(() => expect(mocks.fetchErrorLogs).toHaveBeenCalledTimes(1));
  });

  test("renders diagnostic summary for request error logs", async () => {
    await i18n.changeLanguage("zh-CN");
    const user = userEvent.setup();

    mocks.fetchLogs.mockResolvedValue({
      lines: [],
      "latest-timestamp": null,
    });
    mocks.fetchErrorLogs.mockResolvedValue({
      files: [
        {
          name: "error-deepseekv4flash-chatgpt-cs_3e13ca9880fc-v1-responses-20260703-d53bf806.log",
          size: 1234,
          modified: 1783067896,
          request_id: "d53bf806",
          status: 429,
          error_code: "rpm_limit_exceeded",
          error_type: "rate_limit_exceeded",
          original_url: "/deepseekv4flash-chatgpt/cs_3e13ca9880fc/v1/responses",
          effective_url: "/v1/responses",
          route_group: "deepseekv4flash-chatgpt",
          route_path: "/cs_3e13ca9880fc/v1",
          model: "deepseek-chat",
          provider: "deepseek",
          rejected_by: "rpm",
        },
      ],
    });

    renderLogsPage();

    await user.click(await screen.findByRole("tab", { name: "错误日志" }));

    expect(await screen.findByText("响应状态")).toBeInTheDocument();
    expect(screen.getByText("rpm_limit_exceeded")).toBeInTheDocument();
    expect(screen.getByText("d53bf806")).toBeInTheDocument();
    expect(
      screen.getByText("/deepseekv4flash-chatgpt/cs_3e13ca9880fc/v1/responses"),
    ).toBeInTheDocument();
    expect(screen.getByText("/v1/responses")).toBeInTheDocument();
    expect(screen.getByText("deepseekv4flash-chatgpt · /cs_3e13ca9880fc/v1")).toBeInTheDocument();
  });

  test("keeps the clear confirmation open while clearing and shows a failure in place", async () => {
    await i18n.changeLanguage("zh-CN");
    const user = userEvent.setup();
    mocks.fetchLogs.mockResolvedValue({ lines: [], "latest-timestamp": null });
    let rejectClear: (error: Error) => void = () => undefined;
    mocks.clearLogs.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectClear = reject;
        }),
    );

    renderLogsPage();
    await waitFor(() => expect(mocks.fetchLogs).toHaveBeenCalled());
    await user.click(await screen.findByRole("button", { name: "清除" }));

    const dialog = await screen.findByRole("dialog", { name: "清除服务器日志？" });
    expect(within(dialog).getByText(/错误日志文件不受影响/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "清除服务器日志" }));

    // 请求还没回来：确认框仍在，确认按钮处于忙碌态。
    await waitFor(() => expect(mocks.clearLogs).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog", { name: "清除服务器日志？" })).toBeInTheDocument();

    rejectClear(new Error("logging to file disabled"));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "logging to file disabled",
    );
    expect(screen.getByRole("dialog", { name: "清除服务器日志？" })).toBeInTheDocument();
  });

  test("renders long request paths without a full-pill badge", async () => {
    await i18n.changeLanguage("zh-CN");

    const longPath =
      "/v0/management/usage/entity-stats?days=30&auth_index=c354956ed44cc510&source=t%3Aantigravity-yuan364299311%40gmail.com.json";
    mocks.fetchLogs.mockResolvedValue({
      lines: [
        `2026-06-14 09:25:21 [INFO] [gin_logger.go:96] 200 | 288ms | 36.159.232.171 | GET "${longPath}"`,
      ],
      "latest-timestamp": null,
    });

    renderLogsPage();

    const path = await screen.findByText(longPath);
    const pathContainer = path.closest("code");

    expect(pathContainer).toBeInTheDocument();
    expect(pathContainer).toHaveClass("rounded-md");
    expect(pathContainer).not.toHaveClass("rounded-full");
  });
});
