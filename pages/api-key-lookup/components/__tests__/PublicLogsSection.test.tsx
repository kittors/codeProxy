import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError, portalClient } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import type { RequestLogsRow } from "@features/request-log-viewer";
import type { PublicLogFilters } from "../../hooks/usePublicLogFilters";
import { PublicLogsSection } from "../PublicLogsSection";

function makeRow(overrides: Partial<RequestLogsRow> = {}): RequestLogsRow {
  return {
    id: "101",
    timestamp: "2026-12-24 10:00:00",
    timestampMs: Date.parse("2026-12-24T10:00:00.000+08:00"),
    apiKey: "",
    apiKeyId: "k-1",
    apiKeyName: "Default Key",
    apiKeyOwnName: "Default Key",
    endUserDisplayName: "",
    isSystemCall: false,
    channelName: "secret-channel-internal",
    channelProvider: "openai",
    channelAuthType: "oauth",
    maskedApiKey: "sk-****1234",
    model: "gpt-5",
    displayModel: "gpt-5",
    upstreamModel: "gpt-5",
    upstreamResponseModel: "",
    upstreamModelMismatch: false,
    visionFallbackModel: "",
    failed: false,
    guardKind: "",
    streaming: true,
    latencyMs: 1800,
    firstTokenMs: 400,
    latencyText: "1.80s",
    firstTokenText: "400ms",
    inputTokens: 120,
    cachedTokens: 0,
    cacheUse: { kind: "legacy", cachedTokens: 0 },
    outputTokens: 60,
    totalTokens: 180,
    promptTokens: 120,
    cost: 0.0025,
    hasContent: false,
    clientName: "codex",
    clientVersion: "1.0.0",
    userAgent: "codex/1.0.0",
    ...overrides,
  };
}

function makeFilters(): PublicLogFilters {
  return {
    filters: {},
    setFilters: vi.fn(),
    options: { identity: [], model: ["gpt-5"], agent: ["codex"], status: ["success", "failed"] },
    clients: "supported",
  } as unknown as PublicLogFilters;
}

function renderSection(portalAccount = true, rows: RequestLogsRow[] = [makeRow()]) {
  return render(
    <PublicLogsSection
      logFilters={makeFilters()}
      identity="key"
      portalAccount={portalAccount}
      stats={{ total: rows.length, success_rate: 100, total_tokens: 180, total_cost: 0.0025 }}
      lastUpdatedAt={Date.parse("2026-12-24T10:05:00.000+08:00")}
      loading={false}
      rows={rows}
      currentPage={1}
      totalCount={rows.length}
      pageSize={20}
      onPageChange={vi.fn()}
      onPageSizeChange={vi.fn()}
    />,
  );
}

async function expandFirstRow(user: ReturnType<typeof userEvent.setup>) {
  const row = screen.getAllByRole("row")[1];
  const toggle = within(row).getByRole("button");
  await user.click(toggle);
}

describe("PublicLogsSection retry route timeline", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
    portalClient.setSession({
      apiBase: "http://relay.test",
      accessToken: "cpt_portal_token",
      refreshToken: "cpr_refresh",
      remember: false,
      expiresAt: Date.now() + 60_000,
    });
  });

  afterEach(() => {
    portalClient.clearSession();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("does not fetch route until the row is expanded, and ignores non-portal mode", async () => {
    const getSpy = vi.spyOn(portalClient, "get").mockResolvedValue({
      id: 101,
      attempts: [
        {
          n: 1,
          provider: "OpenAI",
          account: 1,
          change: "first",
          at: "2026-12-24T10:00:00.000+08:00",
          duration_ms: 850,
          outcome: "success",
        },
      ],
      stopped: "succeeded",
      omitted: 0,
    });
    const user = userEvent.setup();
    const { unmount } = renderSection(false);
    await expandFirstRow(user);
    expect(getSpy).not.toHaveBeenCalled();
    unmount();

    renderSection(true);
    expect(getSpy).not.toHaveBeenCalled();
    await expandFirstRow(user);
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/v0/management/public/usage/logs/101/content?part=route",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });
  });

  test("renders successful retry with account switch and never leaks internal names", async () => {
    vi.spyOn(portalClient, "get").mockResolvedValue({
      id: 101,
      attempts: [
        {
          n: 1,
          provider: "OpenAI",
          account: 1,
          change: "first",
          at: "2026-12-24T10:00:00.000+08:00",
          duration_ms: 420,
          outcome: "failed",
          status: 429,
          reason: "rate_limited",
          auth_label: "REAL_ACCOUNT_ALPHA",
          channel: "INTERNAL_CHAN_ONE",
          group: "VIP_GROUP",
        },
        {
          n: 2,
          provider: "OpenAI",
          account: 2,
          change: "switched_account",
          at: "2026-12-24T10:00:00.900+08:00",
          duration_ms: 1200,
          outcome: "success",
          auth_label: "REAL_ACCOUNT_BETA",
          channel: "INTERNAL_CHAN_TWO",
          group: "VIP_GROUP",
        },
      ],
      stopped: "succeeded",
      omitted: 0,
    });
    const user = userEvent.setup();
    renderSection(true);
    await expandFirstRow(user);

    const section = await screen.findByTestId("portal-route-timeline");
    expect(within(section).getByText(/第 1 次/)).toBeInTheDocument();
    expect(within(section).getByText(/第 2 次/)).toBeInTheDocument();
    expect(within(section).getAllByText(/OpenAI/)).toHaveLength(2);
    expect(within(section).getByText(/账号 1/)).toBeInTheDocument();
    expect(within(section).getByText(/账号 2/)).toBeInTheDocument();
    expect(within(section).getByText(/420ms/)).toBeInTheDocument();
    expect(within(section).getByText(/1\.20s/)).toBeInTheDocument();
    expect(within(section).getByText(/限流/)).toBeInTheDocument();
    expect(within(section).getByText(/429/)).toBeInTheDocument();
    expect(within(section).getAllByText(/换账号/)).toHaveLength(1);
    expect(within(section).queryByText(/接下来/)).not.toBeInTheDocument();
    expect(within(section).getByTestId("portal-route-stopped")).toHaveTextContent(/成功/);

    expect(document.body.textContent).not.toContain("REAL_ACCOUNT_ALPHA");
    expect(document.body.textContent).not.toContain("REAL_ACCOUNT_BETA");
    expect(document.body.textContent).not.toContain("INTERNAL_CHAN_ONE");
    expect(document.body.textContent).not.toContain("INTERNAL_CHAN_TWO");
    expect(document.body.textContent).not.toContain("VIP_GROUP");
    expect(document.body.textContent).not.toContain("secret-channel-internal");
  });

  test("renders switched provider with empty provider fallback and unknown reason/change fallback", async () => {
    vi.spyOn(portalClient, "get").mockResolvedValue({
      id: 101,
      attempts: [
        {
          n: 1,
          provider: "",
          account: 1,
          change: "first",
          at: "2026-12-24T10:00:00.000+08:00",
          duration_ms: 500,
          outcome: "failed",
          status: 503,
          reason: "brand_new_backend_reason",
        },
        {
          n: 2,
          provider: "Anthropic",
          account: 1,
          change: "switched_provider",
          at: "2026-12-24T10:00:00.800+08:00",
          duration_ms: 1100,
          outcome: "success",
        },
        {
          n: 3,
          provider: "Google",
          account: 2,
          change: "brand_new_change",
          at: "2026-12-24T10:00:02.000+08:00",
          duration_ms: 300,
          outcome: "cancelled",
        },
      ],
      stopped: "client_closed",
      omitted: 0,
    });
    const user = userEvent.setup();
    renderSection(true);
    await expandFirstRow(user);

    const section = await screen.findByTestId("portal-route-timeline");
    expect(within(section).getByText(/其他上游/)).toBeInTheDocument();
    expect(within(section).getByText(/Anthropic/)).toBeInTheDocument();
    expect(within(section).getAllByText(/换上游/)).toHaveLength(1);
    expect(within(section).getByText(/未知原因|其他原因/)).toBeInTheDocument();
    expect(within(section).getAllByText(/继续重试|其他切换/)).toHaveLength(1);
    expect(within(section).queryByText(/接下来/)).not.toBeInTheDocument();
    expect(within(section).getByTestId("portal-route-stopped")).toHaveTextContent(
      /客户端|取消|断开/,
    );
  });

  test("places omitted marker at n gap, counts total by last n, and shows change once", async () => {
    vi.spyOn(portalClient, "get").mockResolvedValue({
      id: 101,
      attempts: [
        {
          n: 1,
          provider: "OpenAI",
          account: 1,
          change: "first",
          at: "2026-12-24T10:00:00.000+08:00",
          duration_ms: 300,
          outcome: "failed",
          status: 429,
          reason: "rate_limited",
        },
        {
          n: 2,
          provider: "OpenAI",
          account: 1,
          change: "same_account",
          at: "2026-12-24T10:00:00.500+08:00",
          duration_ms: 350,
          outcome: "failed",
          status: 500,
          reason: "upstream_error",
        },
        {
          n: 7,
          provider: "Anthropic",
          account: 2,
          change: "switched_provider",
          at: "2026-12-24T10:00:03.000+08:00",
          duration_ms: 410,
          outcome: "failed",
          status: 503,
          reason: "overloaded",
        },
      ],
      stopped: "exhausted",
      omitted: 5,
    });
    const user = userEvent.setup();
    renderSection(true, [makeRow({ failed: true })]);
    await expandFirstRow(user);

    const section = await screen.findByTestId("portal-route-timeline");
    expect(within(section).getByText("7 次尝试")).toBeInTheDocument();
    expect(within(section).getAllByText(/同账号重试/)).toHaveLength(1);
    expect(within(section).getAllByText(/换上游/)).toHaveLength(1);
    expect(within(section).queryByText(/接下来/)).not.toBeInTheDocument();

    const items = within(section).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent(/第 1 次/);
    expect(items[1]).toHaveTextContent(/第 2 次/);
    expect(items[1]).not.toHaveTextContent(/接下来/);
    // Attempts 3–6 are missing; the other dropped step was not an attempt.
    expect(items[2]).toHaveTextContent(/省略.*4/);
    expect(screen.queryByText(/request_logs\./)).not.toBeInTheDocument();
    expect(items[3]).toHaveTextContent(/第 7 次/);
    expect(within(section).getByTestId("portal-route-stopped")).toHaveTextContent(
      /用尽|无更多|耗尽/,
    );
  });

  test("places omitted marker before first step when n starts above 1", async () => {
    vi.spyOn(portalClient, "get").mockResolvedValue({
      id: 101,
      attempts: [
        {
          n: 4,
          provider: "OpenAI",
          account: 2,
          change: "switched_account",
          at: "2026-12-24T10:00:02.000+08:00",
          duration_ms: 350,
          outcome: "failed",
          status: 502,
          reason: "upstream_error",
        },
        {
          n: 5,
          provider: "OpenAI",
          account: 2,
          change: "same_account",
          at: "2026-12-24T10:00:02.600+08:00",
          duration_ms: 300,
          outcome: "success",
        },
      ],
      stopped: "succeeded",
      omitted: 3,
    });
    const user = userEvent.setup();
    renderSection(true);
    await expandFirstRow(user);

    const section = await screen.findByTestId("portal-route-timeline");
    expect(within(section).getByText("5 次尝试")).toBeInTheDocument();
    const items = within(section).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent(/省略.*3/);
    expect(items[1]).toHaveTextContent(/第 4 次/);
    expect(items[2]).toHaveTextContent(/第 5 次/);
  });

  test("renders compact single line for first-try success", async () => {
    vi.spyOn(portalClient, "get").mockResolvedValue({
      id: 101,
      attempts: [
        {
          n: 1,
          provider: "OpenAI",
          account: 1,
          change: "first",
          at: "2026-12-24T10:00:00.000+08:00",
          duration_ms: 600,
          outcome: "success",
        },
      ],
      stopped: "succeeded",
      omitted: 0,
    });
    const user = userEvent.setup();
    renderSection(true);
    await expandFirstRow(user);

    const compact = await screen.findByTestId("portal-route-first-try");
    expect(compact).toHaveTextContent("一次成功");
    expect(screen.queryByTestId("portal-route-timeline")).not.toBeInTheDocument();
  });

  test.each([
    ["403 Forbidden", () => Promise.reject(new ApiError({ message: "forbidden", status: 403 }))],
    ["404 Not Found", () => Promise.reject(new ApiError({ message: "not found", status: 404 }))],
    [
      "400 Bad Request",
      () => Promise.reject(new ApiError({ message: "bad request", status: 400 })),
    ],
    ["missing attempts array", () => Promise.resolve({ id: 101, stopped: "unknown" })],
  ])("hides route section silently on old backend (%s)", async (_label, respond) => {
    const getSpy = vi.spyOn(portalClient, "get").mockImplementation(respond);
    const user = userEvent.setup();
    renderSection(true);
    await expandFirstRow(user);

    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("portal-route-timeline")).not.toBeInTheDocument();
    expect(screen.queryByTestId("portal-route-first-try")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
