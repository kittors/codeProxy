import { render, screen, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { DashboardPage } from "../DashboardPage";

const mocks = vi.hoisted(() => ({
  getDashboardSummary: vi.fn(),
  notify: vi.fn(),
  useSystemStats: vi.fn(),
  can: vi.fn(
    (permission: string) => permission === "system.status.read" || permission === "dashboard.read",
  ),
  principal: null as null | { platform_admin?: boolean },
  intervalCallback: null as null | (() => void),
  changeRange: null as null | ((value: string) => void),
}));

vi.mock("@code-proxy/api-client/endpoints/usage", () => ({
  usageApi: {
    getDashboardSummary: mocks.getDashboardSummary,
  },
}));

vi.mock("@app/providers/AuthProvider", () => ({
  useAuth: () => ({
    can: mocks.can,
    state: { principal: mocks.principal },
    actions: {},
  }),
}));

vi.mock("../useSystemStats", () => ({
  useSystemStats: mocks.useSystemStats,
}));

vi.mock("../SystemMonitorSection", () => ({
  SystemMonitorSection: () => <div data-testid="system-monitor-section" />,
}));

vi.mock("../ClusterNodesSection", () => ({
  ClusterNodesSection: ({ enabled }: { enabled: boolean }) => (
    <div data-testid="cluster-nodes-section" data-enabled={String(enabled)} />
  ),
}));

vi.mock("@code-proxy/ui", async () => {
  const React = await vi.importActual<typeof import("react")>("react");
  return {
    // Real implementation: the page derives PANEL_SURFACE from it at module load,
    // so a stub would silently drop the class names under test elsewhere.
    surface: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui")).surface,
    // Chart colours come from the real palette; the theme is pinned to light.
    chartPalette: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .chartPalette,
    chartTooltipStyle: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .chartTooltipStyle,
    chartAxisStyle: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .chartAxisStyle,
    CHART_CATEGORICAL: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .CHART_CATEGORICAL,
    chartGradient: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .chartGradient,
    hueHex: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui")).hueHex,
    // 外观：用真实实现（没有 Provider 时是默认的多彩风格），图表颜色按多彩取身份色。
    chartUsesIdentityColors: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .chartUsesIdentityColors,
    useChartAppearanceKey: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .useChartAppearanceKey,
    // 指标卡与吞吐读数格的身份色图标块用真实组件，颜色类名才会出现在断言里。
    DialogIcon: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .DialogIcon,
    StatusTag: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .StatusTag,
    RefreshButton: (await vi.importActual<typeof import("@code-proxy/ui")>("@code-proxy/ui"))
      .RefreshButton,
    PageHeader: ({ title, meta, description, actions, children }: any) => (
      <header>
        <div>
          <h2>{title}</h2>
          {meta}
        </div>
        {description ? <p>{description}</p> : null}
        {actions}
        {children}
      </header>
    ),
    useTheme: () => ({ state: { mode: "light", preference: "light" }, actions: {} }),
    AnimatedNumber: ({ value, format }: { value: number; format?: (value: number) => string }) => (
      <span>{format ? format(value) : value}</span>
    ),
    NumberFlow: ({ value, format }: { value: number; format?: (value: number) => string }) => (
      <span>{format ? format(value) : value}</span>
    ),
    NumberFlowText: ({ template }: { template: string }) => <span>{template}</span>,
    Skeleton: ({ className, ...props }: any) => <span className={`sn-sk ${className ?? ""}`} {...props} />,
    Button: ({ children, type = "button", ...props }: any) => (
      <button type={type} {...props}>
        {children}
      </button>
    ),
    Card: ({ title, description, actions, children }: any) => (
      <section>
        {title ? <h3>{title}</h3> : null}
        {description ? <p>{description}</p> : null}
        {actions}
        {children}
      </section>
    ),
    EmptyState: ({ title, description, action }: any) => (
      <div data-testid="empty-state">
        <h3>{title}</h3>
        <p>{description}</p>
        {action}
      </div>
    ),
    HoverTooltip: ({ content, children, disabled }: any) => (
      <span data-testid="hover-tooltip" data-tooltip={disabled ? "" : content}>
        {children}
      </span>
    ),
    Tabs: ({ children, onValueChange }: any) => {
      mocks.changeRange = onValueChange;
      return <div>{children}</div>;
    },
    TabsList: ({ children }: any) => <div>{children}</div>,
    TabsTrigger: ({ children, value }: any) => <button data-value={value}>{children}</button>,
    EChart: () => <div data-testid="chart" />,
    ChartLegend: () => <div data-testid="legend" />,
    useToast: () => ({ notify: mocks.notify }),
    useInterval: (callback: () => void) => {
      mocks.intervalCallback = callback;
      React.useEffect(() => {
        mocks.intervalCallback = callback;
      }, [callback]);
    },
  };
});

const summary = {
  kpi: {
    total_requests: 1234,
    success_requests: 1200,
    failed_requests: 34,
    success_rate: 97.24,
    input_tokens: 1000,
    output_tokens: 2000,
    reasoning_tokens: 0,
    cached_tokens: 300,
    total_tokens: 3300,
    total_cost: 1.23,
    cache_rate: 30,
  },
  trends: {
    request_volume: [{ label: "Mon", value: 100 }],
    success_rate: [{ label: "Mon", value: 97.24 }],
    total_tokens: [{ label: "Mon", value: 3300 }],
    total_cost: [{ label: "Mon", value: 1.23 }],
    failed_requests: [{ label: "Mon", value: 34 }],
    throughput_series: [{ label: "10:00", rpm: 12, tpm: 345 }],
  },
  meta: {
    generated_at: "2026-06-10T00:00:00Z",
  },
  counts: {
    api_keys: 2,
    providers_total: 1,
    gemini_keys: 0,
    claude_keys: 0,
    codex_keys: 0,
    vertex_keys: 0,
    openai_providers: 1,
    auth_files: 0,
  },
  days: 7,
} as const;

describe("DashboardPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    mocks.notify.mockReset();
    mocks.getDashboardSummary.mockReset();
    mocks.can.mockReset();
    mocks.can.mockImplementation(
      (permission: string) =>
        permission === "system.status.read" || permission === "dashboard.read",
    );
    mocks.principal = null;
    mocks.intervalCallback = null;
    mocks.useSystemStats.mockReturnValue({
      stats: {
        total_rpm: 99,
        total_tpm: 999,
      },
      connected: true,
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("keeps the last dashboard snapshot and skips error toasts when silent refresh fails", async () => {
    mocks.getDashboardSummary
      .mockResolvedValueOnce(summary)
      .mockRejectedValueOnce(
        new Error("Management API temporarily returned an HTML error page (502 Bad Gateway)."),
      );

    render(<DashboardPage />);

    await waitFor(() => {
      expect(mocks.getDashboardSummary).toHaveBeenCalledTimes(1);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.queryByTestId("empty-state")).toBeNull();

    await act(async () => {
      mocks.intervalCallback?.();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(mocks.getDashboardSummary).toHaveBeenCalledTimes(2);
    });
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.queryByTestId("empty-state")).toBeNull();
  });

  const withRequests = (total: number, days: number) => ({
    ...summary,
    kpi: { ...summary.kpi, total_requests: total },
    days,
  });

  test("coming back shows the last numbers at once and refreshes them in place", async () => {
    mocks.getDashboardSummary.mockResolvedValueOnce(withRequests(1234, 7));
    const first = render(<DashboardPage />);
    expect(await screen.findByText("1,234")).toBeInTheDocument();
    first.unmount();

    let finish: (value: unknown) => void = () => {};
    mocks.getDashboardSummary.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    render(<DashboardPage />);
    // 新请求还没回来，数字已经在了，也没有骨架。
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(document.querySelector(".sn-sk")).toBeNull();

    await act(async () => finish(withRequests(1250, 7)));
    expect(screen.getByText("1,250")).toBeInTheDocument();
  });

  test("a slow answer for a range the user already left does not replace the selected one", async () => {
    const answers = new Map<number, (value: unknown) => void>();
    mocks.getDashboardSummary.mockImplementation(
      (days: number) => new Promise((resolve) => answers.set(days, resolve)),
    );
    render(<DashboardPage />);
    await waitFor(() => expect(answers.has(7)).toBe(true));
    act(() => mocks.changeRange?.("30"));
    await waitFor(() => expect(answers.has(30)).toBe(true));

    await act(async () => answers.get(30)?.(withRequests(3030, 30)));
    await act(async () => answers.get(7)?.(withRequests(707, 7)));
    expect(screen.getByText("3,030")).toBeInTheDocument();
    expect(screen.queryByText("707")).toBeNull();

    // 它自己的数据没有丢：切回 7 天时马上就是这一份。
    act(() => mocks.changeRange?.("7"));
    expect(screen.getByText("707")).toBeInTheDocument();
  });

  test("uses billion compact units and precise tooltip values for dashboard metrics", async () => {
    mocks.getDashboardSummary.mockResolvedValueOnce({
      ...summary,
      kpi: {
        ...summary.kpi,
        total_requests: 23_800,
        success_requests: 23_681,
        failed_requests: 119,
        input_tokens: 2_806_800_000,
        output_tokens: 13_100_000,
        cached_tokens: 2_576_200_000,
        total_tokens: 2_819_900_000,
        total_cost: 12_345.67891,
      },
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("23.8K")).toBeInTheDocument();
    });

    expect(screen.getAllByText("2.8B").length).toBeGreaterThan(0);
    expect(screen.getByText("$12.35K")).toBeInTheDocument();
    expect(screen.getByText("13.1M")).toBeInTheDocument();

    const tooltipValues = screen
      .getAllByTestId("hover-tooltip")
      .map((node) => node.getAttribute("data-tooltip"));
    expect(tooltipValues).toContain("2,819,900,000.00");
    expect(tooltipValues).toContain("13,100,000.00");
    expect(tooltipValues).toContain("$12,345.6789");
  });

  test("names the cache metric after what the backend reports", async () => {
    // An older backend: a share of cached tokens, under its own name.
    mocks.getDashboardSummary.mockResolvedValueOnce(summary);
    const { unmount } = render(<DashboardPage />);
    expect(await screen.findByText("Cache Token Ratio")).toBeInTheDocument();
    expect(await screen.findByText("30.00%")).toBeInTheDocument();
    unmount();

    // A newer backend: the hit rate, with reads and writes beside it.
    mocks.getDashboardSummary.mockResolvedValueOnce({
      ...summary,
      kpi: {
        ...summary.kpi,
        cache_rate: 45.5,
        cache_hit_rate: 45.5,
        cache_read_tokens: 900,
        cache_write_tokens: 1000,
      },
    });
    const second = render(<DashboardPage />);
    expect(await screen.findByText("Cache hit rate")).toBeInTheDocument();
    expect(await screen.findByText("45.50%")).toBeInTheDocument();
    expect(screen.queryByText("Cache Token Ratio")).not.toBeInTheDocument();
    second.unmount();

    // No request reported its cache use: unknown, not 0%.
    mocks.getDashboardSummary.mockResolvedValueOnce({
      ...summary,
      kpi: {
        ...summary.kpi,
        cache_rate: 0,
        cache_hit_rate: null,
        cache_read_tokens: 0,
        cache_write_tokens: 0,
      },
    });
    render(<DashboardPage />);
    expect(await screen.findByText("Cache hit rate")).toBeInTheDocument();
    const unknownCache = await screen.findByLabelText("No request reported its cache use");
    expect(unknownCache).toBeInTheDocument();
    expect(unknownCache.textContent).toBe("");
    expect(screen.queryByText("—")).not.toBeInTheDocument();
    expect(screen.queryByText("0.00%")).not.toBeInTheDocument();
  });

  test("hides system monitor without system.status.read but still shows tenant throughput", async () => {
    mocks.can.mockImplementation((permission: string) => permission === "dashboard.read");
    mocks.getDashboardSummary.mockResolvedValueOnce(summary);

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Throughput Trend")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("system-monitor-section")).toBeNull();
    // GET /cluster needs the same permission, so the node view is not even mounted.
    expect(screen.queryByTestId("cluster-nodes-section")).toBeNull();
    // RPM/TPM cards use the latest tenant-scoped series point, not host system-stats.
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("345")).toBeInTheDocument();
    expect(mocks.useSystemStats).toHaveBeenCalledWith(15, false);
  });

  test("shows system monitor when system.status.read is granted", async () => {
    mocks.getDashboardSummary.mockResolvedValueOnce(summary);

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId("system-monitor-section")).toBeInTheDocument();
    });
    expect(mocks.useSystemStats).toHaveBeenCalledWith(15, true);
    // The node view polls only while the page is visible.
    expect(screen.getByTestId("cluster-nodes-section")).toHaveAttribute("data-enabled", "true");
  });

  test("shows all-tenants throughput hint for platform super-admin", async () => {
    mocks.principal = { platform_admin: true };
    mocks.getDashboardSummary.mockResolvedValueOnce({
      ...summary,
      meta: {
        ...summary.meta,
        throughput_scope: "all_tenants",
      },
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(
        screen.getByLabelText("Shows request throughput across all tenants"),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Throughput Trend")).toBeInTheDocument();
  });

  test("hides all-tenants throughput hint for ordinary tenant users", async () => {
    mocks.getDashboardSummary.mockResolvedValueOnce(summary);

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Throughput Trend")).toBeInTheDocument();
    });
    expect(screen.queryByLabelText("Shows request throughput across all tenants")).toBeNull();
  });
});
