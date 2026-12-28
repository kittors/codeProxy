import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { findLogGrid, logItem, logsAnswer, renderRequestLogsPage } from "./requestLogsTestKit";

const mocks = vi.hoisted(() => ({
  getUsageLogs: vi.fn(),
  granted: new Set<string>(),
}));

vi.mock("@app/providers/AuthProvider", () => ({
  useOptionalAuth: () => ({
    can: (permission: string) => mocks.granted.has(permission),
    state: {},
    actions: {},
  }),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    usageApi: { ...mod.usageApi, getUsageLogs: mocks.getUsageLogs },
    configApi: { ...mod.configApi, getRequestLogBodyStorage: async () => false },
  };
});

describe("请求日志：没有权限的操作不显示", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    mocks.getUsageLogs.mockResolvedValue(
      logsAnswer([
        logItem({ id: 1, has_content: true }),
        logItem({ id: 2, has_content: true, failed: true }),
      ]),
    );
  });
  afterEach(async () => {
    await i18n.changeLanguage("zh-CN");
    mocks.getUsageLogs.mockReset();
  });

  test("只能看日志的人看不到清空、正文和错误详情的入口", async () => {
    mocks.granted = new Set(["request_logs.read"]);
    renderRequestLogsPage();
    const grid = await findLogGrid();
    expect(await within(grid).findAllByText("Primary")).toHaveLength(2);

    expect(screen.queryByRole("button", { name: "Clear Database Logs" })).not.toBeInTheDocument();
    expect(within(grid).queryByRole("button", { name: /Click to view/ })).not.toBeInTheDocument();
    expect(within(grid).queryByRole("button", { name: /^Failed/ })).not.toBeInTheDocument();
  });

  test("权限齐的人三个入口都在", async () => {
    mocks.granted = new Set([
      "request_logs.read",
      "request_logs.content.read",
      "request_logs.delete",
    ]);
    renderRequestLogsPage();
    const grid = await findLogGrid();
    expect(await within(grid).findAllByText("Primary")).toHaveLength(2);

    expect(screen.getByRole("button", { name: "Clear Database Logs" })).toBeInTheDocument();
    expect(within(grid).getAllByRole("button", { name: /Click to view/ }).length).toBeGreaterThan(
      0,
    );
    expect(within(grid).getByRole("button", { name: /^Failed/ })).toBeInTheDocument();
  });
});
