import type { ComponentProps } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AuthFileDetailModal } from "@pages/auth-files/components/AuthFileDetailModal";
import i18n from "@code-proxy/i18n";

type DetailModalProps = ComponentProps<typeof AuthFileDetailModal>;

const chartOptions = vi.hoisted(() => [] as any[]);
const chartEvents = vi.hoisted(() => [] as any[]);
const chartProps = vi.hoisted(() => [] as any[]);
const moderationProfileProps = vi.hoisted(
  () => [] as { channelType: string; channelId?: string }[],
);

vi.mock("@code-proxy/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/ui")>()),
  // 趋势图按主题取色；这里不挂 ThemeProvider，给一个固定的浅色主题。
  useTheme: () => ({ state: { mode: "light" } }),
  EChart: ({
    option,
    className,
    onEvents,
    initialAnimationGuardMs,
  }: {
    option: any;
    className?: string;
    onEvents?: Record<string, () => void>;
    initialAnimationGuardMs?: number;
  }) => {
    chartOptions.push(option);
    chartEvents.push(onEvents);
    chartProps.push({ initialAnimationGuardMs, onEvents, option });
    return (
      <div
        className={className}
        data-testid="auth-file-trend-chart"
        data-x-axis={JSON.stringify(option?.xAxis?.data ?? [])}
        data-series={JSON.stringify(option?.series ?? [])}
      >
        chart
      </div>
    );
  },
}));

vi.mock("@features/content-moderation", () => ({
  ModerationProfileSelect: (props: { channelType: string; channelId?: string }) => {
    moderationProfileProps.push(props);
    return <div data-testid="moderation-profile-select" />;
  },
}));

const basePrefixProxyEditor: DetailModalProps["prefixProxyEditor"] = {
  open: true,
  fileName: "codex.json",
  loading: false,
  saving: false,
  error: null,
  json: {
    prefix: "team-a",
    proxy_id: "primary",
    proxy_url: "http://127.0.0.1:7890",
  },
  prefix: "team-a",
  proxyUrl: "http://127.0.0.1:7890",
  proxyId: "primary",
  subscriptionStartedAt: "2026-04-01T08:30",
  subscriptionPeriod: "monthly",
  concurrencyLimit: "5",
  codexConvergenceMode: "device",
  codexServiceTier: "priority",
  disableCooling: "",
};

const baseCodexOAuthAdmissionEditor: DetailModalProps["codexOAuthAdmissionEditor"] = {
  fileName: "codex.json",
  supported: true,
  enabled: true,
  allowedClients: ["claude_code"],
  availableAllowedClients: [
    {
      id: "claude_code",
      label: "Claude Code",
      description: "Allow the Claude Code Codex plugin when Originator and User-Agent both match.",
    },
  ],
  saving: false,
  error: null,
};

const baseCodexImageGenerationBridgeEditor: DetailModalProps["codexImageGenerationBridgeEditor"] =
  {
    fileName: "codex.json",
    supported: true,
    enabled: false,
    model: "",
    availableModels: [
      { id: "gpt-image-2" },
      { id: "gpt-image-2.5-flare", display_name: "GPT Image 2.5 Flare" },
    ],
    saving: false,
    error: null,
  };

const baseXAIEndpointEditor: DetailModalProps["xaiEndpointEditor"] = {
  fileName: "codex.json",
  supported: false,
  usingApi: false,
  saving: false,
  error: null,
};

const codexIdentityFingerprintDetail: NonNullable<DetailModalProps["identityFingerprintDetail"]> = {
  summary: {
    provider: "codex",
    account_key: "codex-account-1",
    auth_subject_id: "auth-subject-1",
    enabled: true,
    primary_source: "learned",
    learned: true,
    learned_fields: 3,
    effective_fields: 5,
    source_counts: {
      learned: 3,
      preset: 1,
      builtin_default: 1,
    },
    client_product: "codex-tui",
    client_variant: "terminal",
    version: "0.125.0",
    updated_at: "2026-06-23T10:15:00Z",
    last_seen_at: "2026-06-23T10:16:00Z",
  },
  effective: {
    provider: "codex",
    account_key: "codex-account-1",
    auth_subject_id: "auth-subject-1",
    enabled: true,
    client_product: "codex-tui",
    version: "0.125.0",
    fields: {
      "user-agent": { value: "codex-cli/0.125.0", source: "learned" },
      originator: { value: "codex_cli_rs", source: "learned" },
      "x-codex-beta-features": { value: "responses=v1", source: "learned" },
      "session-mode": { value: "server-stable", source: "preset" },
      "websocket-beta": { value: "realtime=v1", source: "builtin_default" },
    },
  },
  learned: {
    provider: "codex",
    account_key: "codex-account-1",
    auth_subject_id: "auth-subject-1",
    client_product: "codex-tui",
    client_variant: "terminal",
    version: "0.125.0",
    fields: {
      "user-agent": "codex-cli/0.125.0",
      originator: "codex_cli_rs",
      "x-codex-beta-features": "responses=v1",
    },
    observed_headers: {
      "user-agent": "codex-cli/0.125.0",
      originator: "codex_cli_rs",
    },
    created_at: "2026-06-22T08:00:00Z",
    updated_at: "2026-06-23T10:15:00Z",
    last_seen_at: "2026-06-23T10:16:00Z",
  },
  preset: {},
  builtin_default: {},
};

const expectSummaryCard = (label: string, value: string) => {
  const labelNode = screen.getByText(label);
  const card = labelNode.closest("div");
  if (!(card instanceof HTMLElement)) {
    throw new Error(`Missing summary card for ${label}`);
  }
  expect(within(card).getByText(value)).toBeInTheDocument();
};

const mockMediaQueryMatches = (matches: boolean) => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
};

const renderDetailModal = (overrides: Partial<DetailModalProps> = {}) => {
  const props: DetailModalProps = {
    open: true,
    detailFile: {
      name: "codex.json",
      label: "Codex Primary",
      type: "codex",
      size: 256,
      account_type: "oauth",
    },
    detailLoading: false,
    detailText: '{"token":"abc","nested":{"enabled":true}}',
    detailTab: "usage",
    setDetailOpen: vi.fn(),
    setDetailTab: vi.fn(),
    detailTrendWindow: "5h",
    setDetailTrendWindow: vi.fn(),
    detailTrendLoading: false,
    detailTrendError: null,
    detailTrend: {
      auth_index: "auth-1",
      days: 7,
      hours: 5,
      request_total: 3,
      cycle_request_total: 2,
      cycle_cost_total: 1.2345,
      cycle_total_tokens: 1234567,
      weekly_quota_used_percent: 8,
      cycle_start: "2026-04-27T16:01:21Z",
      daily_usage: [
        { date: "2026-04-24", requests: 0, cost: 0 },
        { date: "2026-04-25", requests: 0, cost: 0 },
        { date: "2026-04-26", requests: 0, cost: 0 },
        { date: "2026-04-27", requests: 1, cost: 0.01 },
        { date: "2026-04-28", requests: 0, cost: 0 },
        { date: "2026-04-29", requests: 0, cost: 0 },
        { date: "2026-04-30", requests: 2, cost: 0.02 },
      ],
      hourly_usage: [{ hour: "2026-04-30 16:00", requests: 1, cost: 0.004 }],
      quota_series: [
        {
          quota_key: "code_5h",
          quota_label: "m_quota.code_5h",
          window_seconds: 18000,
          points: [{ timestamp: "2026-04-30T16:01:47Z", percent: 92 }],
        },
      ],
    },
    identityFingerprintDetail: null,
    identityFingerprintLoading: false,
    identityFingerprintSaving: false,
    identityFingerprintError: null,
    selectIdentityFingerprintProfile: vi.fn(async () => undefined),
    useIdentityFingerprintCLIPreferred: vi.fn(async () => undefined),
    deleteIdentityFingerprintProfile: vi.fn(async () => undefined),
    refreshDetailTrend: vi.fn(async () => undefined),
    loadModelsForDetail: vi.fn(async () => undefined),
    loadModelOwnerGroups: vi.fn(async () => undefined),
    modelsLoading: false,
    modelsError: null,
    modelsList: [
      { id: "gpt-5.1", display_name: "GPT 5.1", owned_by: "openai" },
      { id: "gpt-5.1-mini", owned_by: "openai" },
    ],
    modelsFileType: "codex",
    modelOwnerGroupsLoading: false,
    mappedModelOwnerGroup: null,
    mappedModelOwnerValue: "",
    excluded: {},
    prefixProxyEditor: basePrefixProxyEditor,
    setPrefixProxyEditor: vi.fn(),
    prefixProxyDirty: true,
    savePrefixProxy: vi.fn(async () => undefined),
    proxyPoolEntries: [
      {
        id: "primary",
        name: "Primary egress",
        url: "http://127.0.0.1:7890",
        enabled: true,
      },
    ],
    channelEditor: {
      open: true,
      fileName: "codex.json",
      label: "Codex Primary",
      saving: false,
      error: null,
    },
    setChannelEditor: vi.fn(),
    saveChannelEditor: vi.fn(async () => true),
    codexOAuthAdmissionEditor: baseCodexOAuthAdmissionEditor,
    setCodexOAuthAdmissionEditor: vi.fn(),
    codexOAuthAdmissionDirty: false,
    saveCodexOAuthAdmission: vi.fn(async () => true),
    codexImageGenerationBridgeEditor: baseCodexImageGenerationBridgeEditor,
    setCodexImageGenerationBridgeEditor: vi.fn(),
    codexImageGenerationBridgeDirty: false,
    saveCodexImageGenerationBridge: vi.fn(async () => true),
    xaiEndpointEditor: baseXAIEndpointEditor,
    setXAIEndpointEditor: vi.fn(),
    xaiEndpointDirty: false,
    saveXAIEndpoint: vi.fn(async () => true),
    ...overrides,
  };

  render(<AuthFileDetailModal {...props} />);
  return props;
};

describe("AuthFileDetailModal", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    window.localStorage.clear();
    chartOptions.length = 0;
    chartEvents.length = 0;
    chartProps.length = 0;
    moderationProfileProps.length = 0;
  });

  test("uses the stable auth file id for content moderation bindings", () => {
    renderDetailModal({
      detailTab: "fields",
      detailFile: {
        id: "auth-stable-id",
        auth_index: "auth-hash-index",
        authIndex: "auth-camel-hash-index",
        name: "codex.json",
        type: "codex",
        size: 256,
      },
    });

    expect(screen.getByTestId("moderation-profile-select")).toBeInTheDocument();
    expect(moderationProfileProps.at(-1)).toMatchObject({
      channelType: "auth_file",
      channelId: "auth-stable-id",
    });
  });

  test("uses usage trend as the primary view for Codex files", () => {
    renderDetailModal();

    expect(screen.queryByTestId("auth-file-json-reader")).not.toBeInTheDocument();
    expect(screen.queryByText(/"token"/)).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Content" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Info" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Channel" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Usage" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Fields" })).toBeInTheDocument();
    expect(screen.queryByText("Last 7 days requests")).not.toBeInTheDocument();
    expectSummaryCard("Current weekly cycle", "2");
    expectSummaryCard("Current cycle cost", "$1.23");
    expectSummaryCard("Current cycle tokens", "1,234,567");
    expectSummaryCard("Predicted 5-hour window quota", "$0.05");
    expectSummaryCard("Predicted weekly window quota", "$15.43");
    expectSummaryCard("Weekly quota used", "8%");
    expect(screen.getByRole("dialog", { name: "Codex Primary" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download" })).toBeEnabled();
    expect(chartOptions.at(-1)?.animation).toBe(true);
    expect(chartProps.at(-1)?.initialAnimationGuardMs).toBe(800);
    expect(chartOptions.at(-1)?.grid?.top).toBeGreaterThanOrEqual(70);
    expect(chartOptions.at(-1)?.yAxis?.every((item: any) => !item.name)).toBe(true);
    expect(chartOptions.at(-1)?.series?.every((item: any) => item.animation === true)).toBe(true);
  });

  test("keeps the usage tab flat: hues come from the chart data and appearance variants", () => {
    renderDetailModal();

    const chart = screen.getByTestId("auth-file-trend-chart");
    // 图表直接放在弹窗上：弹窗本身是一层，不再套灰底面板或白底卡片，也不描边。
    const chartBox = chart.parentElement?.className ?? "";
    expect(chartBox).not.toMatch(/\bbg-sn-(subtle|raised)\b/);
    expect(chartBox).not.toMatch(/\b(border|ring-1|shadow-sn-card)\b/);

    // 数据色留在图里：默认的多彩图表下请求数是请求蓝（#3b82f6）的渐变柱，费用是琥珀线
    // （与仪表盘、监控中心同一组身份色）。
    const series = JSON.parse(chart.dataset.series ?? "[]");
    expect(series[0].itemStyle.color.colorStops[0].color).toBe("rgba(59, 130, 246, 1)");
    expect(series[1].lineStyle.color).toBe("#f59e0b");

    // 统计格：纯通透底色 + 1px 发丝边 + 墨色数值（彻底消灭大片 bg-sn-subtle 灰块）。
    // 基础形态（单色图标）是中性线性图标；身份色图标块只挂在 icon-hue: 变体上，多彩时才显示。
    const hueClass = /(?:^|\s)(?:text|bg|from|to)-(?:amber|violet|purple|sky|blue|pink|cyan|emerald|orange)-/;
    for (const label of ["Current cycle cost", "Current cycle tokens"]) {
      const card = screen.getByText(label).closest("div");
      if (!(card instanceof HTMLElement)) throw new Error(`Missing summary card for ${label}`);
      expect(card.className).toContain("bg-transparent");
      expect(card.className).toContain("border-sn-line");
      expect(card.className).not.toContain("bg-sn-subtle");
      expect(card.className).not.toMatch(/\b(ring-1|shadow-sn-card)\b/);
      const [plainIcon, hueTile] = Array.from(card.querySelector("p")?.children ?? []).filter(
        (node) => node.getAttribute("aria-hidden") === "true",
      );
      expect(plainIcon?.className ?? "").toContain("icon-hue:hidden");
      expect(plainIcon?.className ?? "").not.toMatch(hueClass);
      expect(hueTile?.className.split(/\s+/)).toEqual(expect.arrayContaining(["hidden", "icon-hue:grid"]));
      expect(hueTile?.className ?? "").not.toMatch(hueClass);
    }
    const costCard = screen.getByText("Current cycle cost").closest("div") as HTMLElement;
    expect(within(costCard).getByText("$1.23").closest("p")).toHaveClass("text-sn-label");
  });

  test("hides zero and empty summary cards when Codex trend data is incomplete", () => {
    renderDetailModal({
      detailTrend: {
        auth_index: "auth-1",
        days: 7,
        hours: 5,
        request_total: 3,
        cycle_request_total: 2,
        cycle_cost_total: 0,
        weekly_quota_used_percent: null,
        cycle_start: "",
        daily_usage: [],
        hourly_usage: [{ hour: "2026-04-30 16:00", requests: 1 }],
        quota_series: [],
      },
    });

    expectSummaryCard("Current weekly cycle", "2");
    expect(screen.queryByText("Current cycle tokens")).not.toBeInTheDocument();
    expect(screen.queryByText("--")).not.toBeInTheDocument();
    expect(screen.queryByText("Current cycle cost")).not.toBeInTheDocument();
    expect(screen.queryByText("Predicted 5-hour window quota")).not.toBeInTheDocument();
    expect(screen.queryByText("Predicted weekly window quota")).not.toBeInTheDocument();
    expect(screen.queryByText("Weekly quota used")).not.toBeInTheDocument();
    expect(screen.queryByText("Cycle start")).not.toBeInTheDocument();
  });

  test("disables trend chart animation after the first render completes", () => {
    renderDetailModal();

    expect(chartOptions.at(-1)?.animation).toBe(true);
    act(() => {
      chartEvents.at(-1)?.finished?.();
    });

    expect(chartOptions.at(-1)?.animation).toBe(false);
    expect(chartProps.at(-1)?.initialAnimationGuardMs).toBe(0);
    expect(chartOptions.at(-1)?.series?.every((item: any) => item.animation === false)).toBe(true);
  });

  test("keeps the usage cost card visible for codex files inferred from dotted email file names", () => {
    renderDetailModal({
      detailFile: {
        name: "codex-pcamtu927@gmail.com-plus.json",
        size: 256,
      },
    });

    expect(screen.getByRole("tab", { name: "Usage" })).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "pcamtu927@gmail.com" })).toBeInTheDocument();
    expect(screen.getByText("PLUS")).toBeInTheDocument();
    expect(screen.getByText("Current cycle cost")).toBeInTheDocument();
    expect(screen.getByText("$1.23")).toBeInTheDocument();
  });

  test("keeps the usage cost card visible for codex files inferred from dotted email file names", () => {
    renderDetailModal({
      detailFile: {
        name: "codex-pcamtu927@gmail.com-plus.json",
        size: 256,
      },
    });

    expect(screen.getByRole("tab", { name: "Usage" })).toBeInTheDocument();
    expect(screen.getByText("Current cycle cost")).toBeInTheDocument();
    expect(screen.getByText("$1.23")).toBeInTheDocument();
  });

  test("keeps the rendered trend visible while a background refresh is running", () => {
    renderDetailModal({ detailTrendLoading: true });

    expect(screen.getByText("Quota and request trends")).toBeInTheDocument();
    expect(screen.getByText("Predicted 5-hour window quota")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  test("keeps first trend loading quiet before the first payload arrives", () => {
    renderDetailModal({ detailTrend: null, detailTrendLoading: true });

    const loading = screen.getByTestId("auth-file-trend-loading");
    expect(loading.querySelectorAll(".sn-sk").length).toBeGreaterThanOrEqual(8);
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    expect(screen.queryByTestId("auth-file-trend-chart")).not.toBeInTheDocument();
    expect(chartOptions).toHaveLength(0);
  });

  test("does not render quota sample summary cards below the trend chart", () => {
    renderDetailModal();

    expect(screen.queryByTestId("auth-file-quota-series-list")).not.toBeInTheDocument();
    expect(screen.queryByText(/samples/)).not.toBeInTheDocument();
    expect(screen.queryByText(/resets/)).not.toBeInTheDocument();
  });

  test("title membership chip matches card style and codex pro multiplier", () => {
    renderDetailModal({
      detailFile: {
        name: "codex-pro.json",
        label: "Codex Pro",
        type: "codex",
        provider: "codex",
        plan_type: "pro",
        size: 256,
      },
      modelsFileType: "codex",
      quotaState: {
        status: "success",
        planType: "pro",
        items: [],
        updatedAt: Date.now(),
      },
      detailTrend: {
        auth_index: "auth-pro",
        days: 7,
        hours: 5,
        request_total: 100,
        cycle_request_total: 100,
        cycle_cost_total: 333.9,
        weekly_quota_used_percent: 13,
        cycle_known: true,
        cycle_start: "2026-07-22T00:00:00Z",
        daily_usage: [],
        hourly_usage: [],
        quota_series: [],
      },
    });

    // $333.9 / 13% ≈ $2568 budget → PRO 20X：弹窗顶栏采用克制细描边微标（无皇冠与饱和渐变块）。
    const badge = screen.getByTestId("auth-file-plan-badge");
    expect(badge).toHaveTextContent("PRO 20X");
    expect(badge).toHaveAttribute("data-plan-tier", "ultra");
    expect(badge).toHaveAttribute("data-plan-variant", "subtle");
    expect(badge.querySelector('[data-icon="crown"]')).toBeNull();
    expect(badge.style.getPropertyValue("--brand-l")).not.toBe("");
    expect(badge).not.toHaveClass("bg-ink");
  });

  test("shows SuperGrok plan badge and falls back cycle totals for xAI when cycle is unknown", () => {
    renderDetailModal({
      detailFile: {
        name: "xai-user.json",
        label: "xAI Grok",
        type: "xai",
        provider: "xai",
        size: 256,
      },
      modelsFileType: "xai",
      quotaState: {
        status: "success",
        planType: "supergrok",
        items: [],
        updatedAt: Date.now(),
      },
      detailTrend: {
        auth_index: "xai-auth",
        days: 7,
        hours: 5,
        request_total: 116,
        cycle_request_total: 0,
        cycle_cost_total: 0,
        weekly_quota_used_percent: null,
        cycle_known: false,
        cycle_start: "",
        daily_usage: [{ date: "2026-07-08", requests: 116, cost: 0.12 }],
        hourly_usage: [],
        quota_series: [
          {
            quota_key: "weekly_limit",
            quota_label: "xai_quota.weekly_limit",
            window_seconds: 604800,
            points: [{ timestamp: "2026-07-08T12:00:00Z", percent: 75 }],
          },
        ],
      },
    });

    expect(screen.getByText("SUPERGROK")).toBeInTheDocument();
    // SuperGrok is a middle tier: the solid "pro" brand chip.
    expect(screen.getByTestId("auth-file-plan-badge")).toHaveAttribute("data-plan-tier", "pro");
    expectSummaryCard("Last 7 days requests", "116");
    // When cycle_known is false, fall back to request_total instead of showing 0.
    expectSummaryCard("Current weekly cycle", "116");
    // Remaining snapshot percent 75% => used 25%.
    expectSummaryCard("Weekly quota used", "25%");
    // xAI predicted weekly is 0 without cycle cost — hide the card; never show Codex 5h.
    expect(screen.queryByText("Predicted weekly window quota")).not.toBeInTheDocument();
    expect(screen.queryByText("Predicted 5-hour window quota")).not.toBeInTheDocument();
  });

  test("predicts xAI weekly window quota from cycle cost and used percent", () => {
    renderDetailModal({
      detailFile: {
        name: "xai-user.json",
        label: "xAI Grok",
        type: "xai",
        provider: "xai",
        size: 256,
      },
      modelsFileType: "xai",
      quotaState: {
        status: "success",
        planType: "supergrok-heavy",
        items: [],
        updatedAt: Date.now(),
      },
      detailTrend: {
        auth_index: "xai-auth",
        days: 7,
        hours: 5,
        request_total: 180,
        cycle_request_total: 180,
        cycle_cost_total: 7.352,
        weekly_quota_used_percent: 6,
        cycle_known: true,
        cycle_start: "2026-07-12T05:05:02Z",
        daily_usage: [],
        hourly_usage: [],
        quota_series: [],
      },
    });

    expectSummaryCard("Current cycle cost", "$7.35");
    expectSummaryCard("Weekly quota used", "6%");
    // $7.352 / 6% ≈ $122.5333 full weekly window budget.
    expectSummaryCard("Predicted weekly window quota", "$122.53");
    expect(screen.queryByText("Predicted 5-hour window quota")).not.toBeInTheDocument();
    // Without an attributable figure the pool-wide percent is all there is, so
    // the derivation hint and the external-consumption card stay hidden.
    expect(screen.queryByText("Consumed outside the proxy")).not.toBeInTheDocument();
  });

  // Live SuperGrok account: 19% of the shared weekly pool spent, 16% of it by
  // Grok Build (this proxy) and 3% by Grok Chat on the web. The projection
  // divides Grok Build cost, so dividing by 19% reported $676.25 for a pool
  // actually worth ~$803 — and the number sank further the more the account was
  // used outside the proxy.
  test("divides xAI weekly projection by attributable usage, not the shared pool", () => {
    renderDetailModal({
      detailFile: {
        name: "xai-user.json",
        label: "xAI Grok",
        type: "xai",
        provider: "xai",
        size: 256,
      },
      modelsFileType: "xai",
      quotaState: {
        status: "success",
        planType: "supergrok",
        items: [],
        updatedAt: Date.now(),
      },
      detailTrend: {
        auth_index: "xai-auth",
        days: 7,
        hours: 5,
        request_total: 1848,
        cycle_request_total: 1213,
        cycle_cost_total: 128.4874,
        weekly_quota_used_percent: 19,
        projection_quota_used_percent: 16,
        projection_quota_attributable: true,
        cycle_known: true,
        cycle_start: "2026-08-20T06:45:51Z",
        daily_usage: [],
        hourly_usage: [],
        quota_series: [],
      },
    });

    // Total consumption still reads 19% — that is what the account spent.
    expectSummaryCard("Weekly quota used", "19%");
    // $128.4874 / 16% = $803.0462, not the $676.2496 that 19% produced.
    expectSummaryCard("Predicted weekly window quota", "$803.05");
    expect(screen.queryByText("$676.25")).not.toBeInTheDocument();

    // The two percentages differ on purpose, so the panel says which one the
    // projection used and how much of the pool went elsewhere.
    const projectionCard = screen.getByTestId("trend-predicted-weekly-quota");
    expect(within(projectionCard).getByText("Derived from the 16% this proxy consumed"))
      .toBeInTheDocument();
    expectSummaryCard("Consumed outside the proxy", "3%");
  });

  // No attributable window (upstream sent no product breakdown) must not zero
  // the projection out — the pool-wide figure is still better than nothing.
  test("falls back to pool-wide percent when xAI reports no attributable window", () => {
    renderDetailModal({
      detailFile: {
        name: "xai-user.json",
        label: "xAI Grok",
        type: "xai",
        provider: "xai",
        size: 256,
      },
      modelsFileType: "xai",
      quotaState: { status: "success", planType: "supergrok", items: [], updatedAt: Date.now() },
      detailTrend: {
        auth_index: "xai-auth",
        days: 7,
        hours: 5,
        request_total: 180,
        cycle_request_total: 180,
        cycle_cost_total: 7.352,
        weekly_quota_used_percent: 6,
        projection_quota_used_percent: null,
        projection_quota_attributable: true,
        cycle_known: true,
        cycle_start: "2026-07-12T05:05:02Z",
        daily_usage: [],
        hourly_usage: [],
        quota_series: [],
      },
    });

    expectSummaryCard("Predicted weekly window quota", "$122.53");
    // Nothing to attribute means nothing to explain or to call external.
    expect(
      screen.queryByText("Derived from the 6% this proxy consumed"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Consumed outside the proxy")).not.toBeInTheDocument();
  });

  test("enables usage trend with 5h and weekly predictions for Claude files", () => {
    renderDetailModal({
      detailFile: {
        name: "claude-user.json",
        label: "Claude Max",
        type: "claude",
        provider: "claude",
        size: 256,
      },
      modelsFileType: "claude",
      quotaState: {
        status: "success",
        planType: "max_20x",
        items: [],
        updatedAt: Date.now(),
      },
      detailTrend: {
        auth_index: "claude-auth",
        days: 7,
        hours: 5,
        request_total: 90,
        cycle_request_total: 42,
        cycle_cost_total: 1.2,
        weekly_quota_used_percent: 8,
        cycle_known: true,
        cycle_start: "2026-07-21T00:00:00Z",
        daily_usage: [{ date: "2026-07-24", requests: 42, cost: 1.2 }],
        hourly_usage: [{ hour: "2026-07-26 10:00", requests: 5, cost: 0.05 }],
        quota_series: [
          {
            quota_key: "five_hour",
            quota_label: "claude_quota.five_hour",
            window_seconds: 18000,
            points: [{ timestamp: "2026-07-26T10:00:00Z", percent: 80 }],
          },
        ],
      },
    });

    expect(screen.getByRole("tab", { name: "Usage" })).toBeInTheDocument();
    expect(screen.getByText("MAX 20X")).toBeInTheDocument();
    expectSummaryCard("Last 7 days requests", "90");
    expectSummaryCard("Current weekly cycle", "42");
    expectSummaryCard("Weekly quota used", "8%");
    // $1.2 / 8% = $15.0000 weekly budget; 5h remaining 80% => used 20%, $0.05 / 20% = $0.2500.
    expectSummaryCard("Predicted weekly window quota", "$15.00");
    expectSummaryCard("Predicted 5-hour window quota", "$0.25");
  });

  test("hides empty identity fingerprint field rows", () => {
    renderDetailModal({
      detailTab: "identity",
      detailFile: {
        name: "xai-user.json",
        label: "xAI Grok",
        type: "xai",
        provider: "xai",
        size: 256,
        identity_fingerprint_summary: {
          provider: "xai",
          account_key: "xai-account",
          enabled: true,
          primary_source: "learned",
          learned: true,
          learned_fields: 1,
          effective_fields: 2,
          source_counts: { learned: 1 },
          client_product: "grok-cli",
          version: "0.3.1",
        },
      },
      identityFingerprintDetail: {
        summary: {
          provider: "xai",
          account_key: "xai-account",
          enabled: true,
          primary_source: "learned",
          learned: true,
          learned_fields: 1,
          effective_fields: 2,
          source_counts: { learned: 1 },
          client_product: "grok-cli",
          version: "0.3.1",
        },
        effective: {
          provider: "xai",
          account_key: "xai-account",
          enabled: true,
          client_product: "grok-cli",
          version: "0.3.1",
          fields: {
            "user-agent": { value: "grok-cli/0.3.1", source: "learned" },
            "x-empty-header": { value: "", source: "preset" },
            "x-blank-header": { value: "   ", source: "builtin_default" },
          },
        },
        learned: {
          provider: "xai",
          account_key: "xai-account",
          client_product: "grok-cli",
          version: "0.3.1",
          fields: {
            "user-agent": "grok-cli/0.3.1",
            "x-empty-learned": "",
          },
          observed_headers: {
            "user-agent": "grok-cli/0.3.1",
            "x-empty-observed": "  ",
          },
          created_at: "2026-07-01T00:00:00Z",
          updated_at: "2026-07-08T00:00:00Z",
          last_seen_at: "2026-07-08T01:00:00Z",
        },
        preset: {},
        builtin_default: {},
      },
    });

    const fields = screen.getByTestId("auth-file-identity-fields");
    expect(within(fields).getAllByText("user-agent").length).toBeGreaterThanOrEqual(1);
    expect(within(fields).getAllByText("grok-cli/0.3.1").length).toBeGreaterThanOrEqual(1);
    expect(within(fields).queryByText("x-empty-header")).not.toBeInTheDocument();
    expect(within(fields).queryByText("x-blank-header")).not.toBeInTheDocument();
    expect(within(fields).queryByText("x-empty-learned")).not.toBeInTheDocument();
    expect(within(fields).queryByText("x-empty-observed")).not.toBeInTheDocument();
  });

  test("renders account identity fingerprint sources and learned request headers in mobile flow", () => {
    renderDetailModal({
      detailTab: "identity",
      detailFile: {
        name: "codex.json",
        label: "Codex Primary",
        type: "codex",
        size: 256,
        account_type: "oauth",
        identity_fingerprint_summary: codexIdentityFingerprintDetail.summary,
      },
      identityFingerprintDetail: codexIdentityFingerprintDetail,
    });

    const panel = screen.getByTestId("auth-file-identity-fingerprint");
    const summary = within(panel).getByTestId("auth-file-identity-summary");
    const fields = within(panel).getByTestId("auth-file-identity-fields");
    const scroller = screen.getByTestId("auth-file-detail-scroll");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Usage",
      "Identity",
      "Fields",
      "Models",
    ]);
    expect(screen.getByRole("tab", { name: "Identity" })).toBeInTheDocument();
    expect(scroller.className).toContain("overflow-y-auto");
    expect(scroller.className).toContain("lg:overflow-hidden");
    expect(panel.className).toContain("lg:h-full");
    expect(fields.className).toContain("flex");
    expect(summary).toHaveTextContent("codex-account-1");
    expect(within(summary).getByText("auth-subject-1")).toBeInTheDocument();
    expect(within(summary).getByText("codex-tui / terminal")).toBeInTheDocument();
    expect(within(summary).getByText("0.125.0")).toBeInTheDocument();
    expect(within(panel).getAllByText("Learned").length).toBeGreaterThanOrEqual(2);
    expect(within(panel).getAllByText("Account preset").length).toBeGreaterThanOrEqual(1);
    expect(within(panel).getAllByText("System default").length).toBeGreaterThanOrEqual(1);
    // 已彻底砍掉冗余「分组」列与厚灰表头，改用轻量分组小节 + 纯净两列键值表。
    expect(within(fields).queryByText("Section")).not.toBeInTheDocument();
    expect(within(fields).getByTestId("identity-fields-section-effective")).toBeInTheDocument();
    expect(within(fields).getByTestId("identity-fields-section-learned")).toBeInTheDocument();
    expect(within(fields).getByTestId("identity-fields-section-observed")).toBeInTheDocument();
    expect(within(fields).getByText("Effective Fields")).toBeInTheDocument();
    expect(within(fields).getByText("Learned Fields")).toBeInTheDocument();
    expect(within(fields).getByText("Observed Headers")).toBeInTheDocument();
    expect(within(fields).getAllByText("user-agent").length).toBeGreaterThanOrEqual(2);
    const uaValues = fields.querySelectorAll('[data-identity-field-value="user-agent"]');
    expect(uaValues.length).toBeGreaterThanOrEqual(2);
    for (const node of uaValues) {
      expect(node).toHaveTextContent("codex-cli/0.125.0");
      expect(node.className).not.toContain("truncate");
      expect(node.className).toContain("break-words");
      expect(node.className).toContain("[overflow-wrap:anywhere]");
    }
    expect(within(fields).getByText("session-mode")).toBeInTheDocument();
    expect(within(fields).getByText("server-stable")).toBeInTheDocument();
    expect(within(fields).getByText("websocket-beta")).toBeInTheDocument();
    expect(within(fields).getByText("realtime=v1")).toBeInTheDocument();
    expect(within(panel).queryByText("Custom")).not.toBeInTheDocument();
    expect(within(fields).getByTestId("auth-file-identity-kv-scroll")).toBeInTheDocument();
  });

  test("lists isolated Codex identities and selects exactly one outbound profile", async () => {
    const selectProfile = vi.fn(async () => undefined);
    const useCliPreferred = vi.fn(async () => undefined);
    const cliProfile = {
      summary: {
        ...codexIdentityFingerprintDetail.summary,
        profile_key: "codex_cli_rs",
        profile_family: "cli",
        client_product: "codex_cli_rs",
        client_variant: "codex_cli_rs",
        effective_fields: 3,
        source_counts: { learned: 3 },
      },
      effective: {
        ...codexIdentityFingerprintDetail.effective,
        profile_key: "codex_cli_rs",
        profile_family: "cli",
        client_product: "codex_cli_rs",
        client_variant: "codex_cli_rs",
        fields: {
          "user-agent": {
            value: "codex_cli_rs/0.144.1",
            source: "learned" as const,
          },
          originator: { value: "codex_cli_rs", source: "learned" as const },
          version: { value: "0.144.1", source: "learned" as const },
        },
      },
      learned: {
        ...codexIdentityFingerprintDetail.learned!,
        profile_key: "codex_cli_rs",
        profile_family: "cli",
        client_product: "codex_cli_rs",
        client_variant: "codex_cli_rs",
        version: "0.144.1",
        fields: {
          "user-agent": "codex_cli_rs/0.144.1",
          originator: "codex_cli_rs",
          version: "0.144.1",
        },
      },
    };
    const desktopProfile = {
      summary: {
        ...codexIdentityFingerprintDetail.summary,
        profile_key: "codex_desktop",
        profile_family: "desktop",
        client_product: "codex",
        client_variant: "Codex Desktop",
        version: "0.144.0",
        effective_fields: 4,
        source_counts: { learned: 4 },
      },
      effective: {
        ...codexIdentityFingerprintDetail.effective,
        profile_key: "codex_desktop",
        profile_family: "desktop",
        client_product: "codex",
        client_variant: "Codex Desktop",
        version: "0.144.0",
        fields: {
          "user-agent": {
            value: "Codex Desktop/0.144.0-alpha.4",
            source: "learned" as const,
          },
          originator: { value: "Codex Desktop", source: "learned" as const },
          version: { value: "0.144.0", source: "learned" as const },
          "x-codex-beta-features": {
            value: "remote_compaction_v2",
            source: "learned" as const,
          },
        },
      },
      learned: {
        ...codexIdentityFingerprintDetail.learned!,
        profile_key: "codex_desktop",
        profile_family: "desktop",
        client_product: "codex",
        client_variant: "Codex Desktop",
        version: "0.144.0",
        fields: {
          "user-agent": "Codex Desktop/0.144.0-alpha.4",
          originator: "Codex Desktop",
          version: "0.144.0",
          "x-codex-beta-features": "remote_compaction_v2",
        },
      },
    };

    const mixedProfile = {
      ...desktopProfile,
      selectable: false,
      selection_block_reason: "conflicting_identity_fields",
      summary: {
        ...desktopProfile.summary,
        profile_key: "codex_quarantined",
        profile_family: "unknown",
        client_product: "quarantined",
        client_variant: "conflicting",
      },
      effective: {
        ...desktopProfile.effective,
        profile_key: "codex_quarantined",
        profile_family: "unknown",
      },
      learned: {
        ...desktopProfile.learned,
        profile_key: "codex_quarantined",
        profile_family: "unknown",
      },
    };

    renderDetailModal({
      detailTab: "identity",
      detailFile: {
        name: "codex.json",
        label: "Codex Primary",
        type: "codex",
        size: 256,
        account_type: "oauth",
        identity_fingerprint_summary: cliProfile.summary,
      },
      identityFingerprintDetail: {
        ...codexIdentityFingerprintDetail,
        status_scope: "shared_subject",
        subject_scope: "shared",
        share_eligible: true,
        current_tenant_binding_count: 2,
        summary: cliProfile.summary,
        effective: cliProfile.effective,
        learned: cliProfile.learned,
        profiles: [cliProfile, desktopProfile, mixedProfile],
        policy: {
          provider: "codex",
          account_key: "codex-account-1",
          strategy: "cli_preferred",
          revision: 0,
        },
        selected_profile_key: "codex_cli_rs",
        selection_reason: "cli_preferred",
      },
      selectIdentityFingerprintProfile: selectProfile,
      useIdentityFingerprintCLIPreferred: useCliPreferred,
    });

    expect(screen.getByTestId("auth-file-identity-summary")).toBeInTheDocument();
    expect(screen.queryByText("Shared account")).not.toBeInTheDocument();
    const cliCard = screen.getByTestId("identity-profile-codex_cli_rs");
    expect(cliCard).toHaveTextContent("In use");
    // 同名 product/variant/key 去重，不再渲染 `codex_cli_rs / codex_cli_rs` 和重复副行。
    expect(cliCard).not.toHaveTextContent("codex_cli_rs / codex_cli_rs");
    expect(within(cliCard).getAllByText("codex_cli_rs")).toHaveLength(1);
    expect(screen.getByTestId("auth-file-identity-fields")).toHaveTextContent(
      "codex_cli_rs/0.144.1",
    );

    fireEvent.click(screen.getByTestId("identity-profile-codex_desktop"));
    const outboundRow = screen.getByText("Current outbound identity").closest("p");
    expect(outboundRow).not.toBeNull();
    expect(outboundRow).toHaveTextContent("codex_cli_rs");
    expect(screen.getByTestId("auth-file-identity-fields")).toHaveTextContent(
      "Codex Desktop/0.144.0-alpha.4",
    );
    expect(screen.getByTestId("auth-file-identity-fields")).not.toHaveTextContent(
      "codex_cli_rs/0.144.1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Use for outbound" }));
    expect(selectProfile).toHaveBeenCalledWith("codex_desktop");

    fireEvent.click(screen.getByTestId("identity-profile-codex_quarantined"));
    expect(screen.getByTestId("identity-profile-codex_quarantined")).toHaveTextContent(
      "Observe only",
    );
    expect(screen.getByRole("button", { name: "Use for outbound" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Prefer CLI" }));
    expect(useCliPreferred).toHaveBeenCalledTimes(1);
  });

  test("keeps identity fingerprint KV list independently scrollable on desktop", () => {
    mockMediaQueryMatches(true);

    renderDetailModal({
      detailTab: "identity",
      detailFile: {
        name: "codex.json",
        label: "Codex Primary",
        type: "codex",
        size: 256,
        account_type: "oauth",
        identity_fingerprint_summary: codexIdentityFingerprintDetail.summary,
      },
      identityFingerprintDetail: codexIdentityFingerprintDetail,
    });

    const summary = screen.getByTestId("auth-file-identity-summary");
    const fields = screen.getByTestId("auth-file-identity-fields");
    const kvScroll = within(fields).getByTestId("auth-file-identity-kv-scroll");
    expect(summary.className).not.toContain("bg-sn-subtle");
    expect(summary.className).toContain("lg:border-r");
    expect(kvScroll.className).toContain("min-h-0");
    expect(kvScroll.className).toContain("lg:overflow-y-auto");
  });

  test("five-hour trend uses only the latest five hourly buckets and maps quota timestamps to local hours", () => {
    const localQuotaAt15 = new Date(2026, 4, 1, 15, 9, 0).toISOString();
    const oldQuotaAt22 = new Date(2026, 3, 30, 22, 15, 0).toISOString();

    renderDetailModal({
      detailTrend: {
        auth_index: "auth-1",
        days: 7,
        hours: 5,
        request_total: 12,
        cycle_request_total: 12,
        cycle_cost_total: 0.008,
        weekly_quota_used_percent: 6,
        cycle_start: "2026-04-28T05:34:34Z",
        daily_usage: [],
        hourly_usage: [
          { hour: "2026-05-01 11:00", requests: 0, cost: 0 },
          { hour: "2026-05-01 12:00", requests: 2, cost: 0.002 },
          { hour: "2026-05-01 13:00", requests: 1, cost: 0.001 },
          { hour: "2026-05-01 14:00", requests: 1, cost: 0.001 },
          { hour: "2026-05-01 15:00", requests: 10, cost: 0.01 },
        ],
        quota_series: [
          {
            quota_key: "code_5h",
            quota_label: "GPT-5.3-Codex-Spark: 五小时",
            window_seconds: 18000,
            points: [
              { timestamp: oldQuotaAt22, percent: 100 },
              { timestamp: localQuotaAt15, percent: 94 },
            ],
          },
        ],
      },
    });

    const chart = screen.getByTestId("auth-file-trend-chart");
    expect(JSON.parse(chart.dataset.xAxis ?? "[]")).toEqual([
      "05-01 11:00",
      "05-01 12:00",
      "05-01 13:00",
      "05-01 14:00",
      "05-01 15:00",
    ]);

    const series = JSON.parse(chart.dataset.series ?? "[]");
    expect(series[0].data).toEqual([0, 2, 1, 1, 10]);
    expect(series[1].data).toEqual([0, 0.002, 0.001, 0.001, 0.01]);
    expect(series[2].name).toBe("五小时 used");
    expect(series[2].data).toEqual([null, null, null, null, 6]);
  });

  test("renders models grouped once per provider, deduplicates case-only aliases, and keeps refresh local", () => {
    renderDetailModal({
      detailTab: "models",
      modelsList: [
        { id: "gpt-5.1", display_name: "GPT 5.1", owned_by: "openai" },
        { id: "gpt-5.1-mini", display_name: "GPT-5.1-Mini", owned_by: "openai" },
        {
          id: "claude-sonnet-4-5-20250929",
          display_name: "Claude Sonnet 4.5",
          owned_by: "anthropic",
        },
      ],
    });

    const list = screen.getByTestId("auth-file-models-list");
    expect(within(list).getByText("gpt-5.1")).toBeInTheDocument();
    expect(within(list).getByText("gpt-5.1-mini")).toBeInTheDocument();
    // 仅大小写/空格差异的 display_name 自动去重；有额外语义信息的别名予以保留。
    expect(within(list).queryByText("GPT 5.1")).not.toBeInTheDocument();
    expect(within(list).queryByText("GPT-5.1-Mini")).not.toBeInTheDocument();
    expect(within(list).getByText("Claude Sonnet 4.5")).toBeInTheDocument();
    // provider 只在分组头出现一次，绝不每行贴重复胶囊。
    expect(within(list).getAllByText("openai")).toHaveLength(1);
    expect(within(list).getAllByText("anthropic")).toHaveLength(1);
    expect(screen.getByTestId("auth-file-models-count")).toHaveTextContent("3");
    expect(screen.queryByText("3 items")).not.toBeInTheDocument();
    expect(screen.queryByText(/display_name:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/owned_by:/)).not.toBeInTheDocument();

    // 刷新模型留在模型 Tab 局部顶栏，不再出现在弹窗底栏引起跳动。
    const footer = screen.getByTestId("auth-file-detail-footer");
    expect(within(footer).queryByRole("button", { name: "Refresh models" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh models" })).toBeInTheDocument();
  });

  test("renders structured skeleton instead of bare loading text while fields are loading", () => {
    renderDetailModal({
      detailTab: "fields",
      prefixProxyEditor: {
        ...basePrefixProxyEditor,
        loading: true,
        json: null,
      },
    });

    const skeleton = screen.getByTestId("auth-file-fields-loading");
    expect(skeleton.querySelectorAll(".sn-sk").length).toBeGreaterThanOrEqual(6);
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    // 加载态底栏不突兀挂出禁用 Save 按钮。
    const footer = screen.getByTestId("auth-file-detail-footer");
    expect(within(footer).queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(within(footer).getByRole("button", { name: "Download" })).toBeInTheDocument();
    expect(within(footer).getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  test("keeps field editing controls in a clean setting flow without gray card nesting or duplicate pills", () => {
    renderDetailModal({ detailTab: "fields" });

    const body = screen.getByTestId("auth-file-detail-body");
    const scroller = screen.getByTestId("auth-file-detail-scroll");
    const grid = screen.getByTestId("auth-file-fields-grid");
    expect(body.className).toContain("!overflow-hidden");
    expect(scroller.className).toContain("overflow-y-auto");
    expect(scroller).not.toContainElement(screen.getByRole("tablist"));
    expect(grid.querySelector("div.bg-sn-subtle, section.bg-sn-subtle")).toBeNull();
    // 开关项不出现重复的 Enabled/Disabled 状态胶囊。
    expect(within(grid).queryByText("Enabled")).not.toBeInTheDocument();
    expect(within(grid).queryByText("Disabled")).not.toBeInTheDocument();
    expect(within(grid).getByPlaceholderText("e.g. team-a")).toHaveValue("team-a");
    expect(within(grid).getByLabelText("proxy_id (proxy pool)")).toBeInTheDocument();
    // 已有的代理地址拆成结构化的协议 / 主机 / 端口回填，标题后跟独立的 Optional 标注。
    const proxyHeading = within(grid).getByText("Proxy address");
    expect(proxyHeading).toBeInTheDocument();
    expect(proxyHeading).toHaveTextContent("Optional");
    expect(within(grid).getByRole("radio", { name: "HTTP" })).toHaveAttribute("aria-checked", "true");
    expect(within(grid).getByLabelText("Host")).toHaveValue("127.0.0.1");
    expect(within(grid).getByLabelText("Port")).toHaveValue("7890");
    // 帮助说明图标使用精巧圆圈问号（不再回退为 info 圆圈 i）。
    expect(grid.querySelectorAll('[data-icon="help-circle"]').length).toBeGreaterThan(0);
    expect(grid.querySelector('[data-icon="info"]')).toBeNull();
    expect(within(grid).getByLabelText(/Subscription start/)).toBeInTheDocument();
    expect(screen.queryByTestId("auth-file-fields-preview")).not.toBeInTheDocument();
    expect(screen.queryByText(/"prefix"/)).not.toBeInTheDocument();
    const saveButton = screen.getByRole("button", { name: "Save" });
    expect(saveButton).toBeEnabled();
    // 移除误导性的盾牌图标。
    expect(saveButton.querySelector("svg")).toBeNull();
  });

  test("keeps the OAuth channel rename action available in fields", () => {
    const saveChannelEditor = vi.fn(async () => true);
    const props = renderDetailModal({
      detailTab: "fields",
      channelEditor: {
        open: true,
        fileName: "codex.json",
        label: "Codex Team A",
        saving: false,
        error: null,
      },
      saveChannelEditor,
    });

    fireEvent.change(screen.getByPlaceholderText("e.g. Gemini Primary"), {
      target: { value: "Codex Team B" },
    });
    expect(props.setChannelEditor).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saveChannelEditor).toHaveBeenCalled();
  });

  test("renders Codex OAuth admission controls and saves the dirty state", () => {
    const saveCodexOAuthAdmission = vi.fn(async () => true);
    const props = renderDetailModal({
      detailTab: "fields",
      prefixProxyDirty: false,
      codexOAuthAdmissionDirty: true,
      saveCodexOAuthAdmission,
    });

    const panel = screen.getByTestId("codex-oauth-admission-panel");
    expect(within(panel).getByText("Official Codex client admission")).toBeInTheDocument();
    expect(
      within(panel).getByRole("switch", {
        name: "Only allow official Codex clients",
      }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("codex-oauth-admission-preset-claude_code")).toBeChecked();
    expect(panel).toHaveTextContent("Claude Code");
    expect(panel).toHaveTextContent("Originator and User-Agent");
    expect(panel).toHaveTextContent("leave fingerprint fields empty");

    fireEvent.click(screen.getByTestId("codex-oauth-admission-preset-claude_code"));
    expect(props.setCodexOAuthAdmissionEditor).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saveCodexOAuthAdmission).toHaveBeenCalled();
  });

  test("renders Codex image generation bridge controls and saves the dirty state", () => {
    const saveCodexImageGenerationBridge = vi.fn(async () => true);
    const props = renderDetailModal({
      detailTab: "fields",
      prefixProxyDirty: false,
      codexImageGenerationBridgeDirty: true,
      codexImageGenerationBridgeEditor: {
        ...baseCodexImageGenerationBridgeEditor,
        enabled: true,
      },
      saveCodexImageGenerationBridge,
    });

    const panel = screen.getByTestId("codex-image-generation-bridge-panel");
    expect(within(panel).getByText("Codex image generation bridge")).toBeInTheDocument();
    expect(
      within(panel).getByRole("switch", {
        name: "Inject image_generation tool",
      }),
    ).toHaveAttribute("aria-checked", "true");

    fireEvent.click(
      within(panel).getByRole("switch", {
        name: "Inject image_generation tool",
      }),
    );
    expect(props.setCodexImageGenerationBridgeEditor).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saveCodexImageGenerationBridge).toHaveBeenCalled();
  });

  test("hides Codex OAuth admission controls when the server does not expose metadata", () => {
    renderDetailModal({
      detailTab: "fields",
      codexOAuthAdmissionEditor: {
        fileName: "codex-api-key.json",
        supported: false,
        enabled: false,
        allowedClients: [],
        availableAllowedClients: [],
        saving: false,
        error: null,
      },
      codexImageGenerationBridgeEditor: {
        fileName: "codex-api-key.json",
        supported: false,
        enabled: false,
        model: "",
        availableModels: [],
        saving: false,
        error: null,
      },
    });

    expect(screen.queryByTestId("codex-oauth-admission-panel")).not.toBeInTheDocument();
  });

  test("renders xAI endpoint controls and saves the dirty state", () => {
    const saveXAIEndpoint = vi.fn(async () => true);
    const props = renderDetailModal({
      detailTab: "fields",
      detailFile: {
        name: "xai-oauth.json",
        type: "xai",
        provider: "xai",
        account_type: "oauth",
        email: "grok@example.com",
        using_api: false,
        size: 256,
      },
      prefixProxyDirty: false,
      xaiEndpointDirty: true,
      xaiEndpointEditor: {
        fileName: "xai-oauth.json",
        supported: true,
        usingApi: true,
        saving: false,
        error: null,
      },
      saveXAIEndpoint,
    });

    const panel = screen.getByTestId("xai-endpoint-panel");
    expect(within(panel).getByText("Grok request endpoint")).toBeInTheDocument();
    expect(within(panel).getByLabelText("Endpoint mode")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saveXAIEndpoint).toHaveBeenCalled();
    expect(props.setXAIEndpointEditor).not.toHaveBeenCalled();
  });

  test("hides xAI endpoint controls when unsupported", () => {
    renderDetailModal({
      detailTab: "fields",
      xaiEndpointEditor: {
        fileName: "codex.json",
        supported: false,
        usingApi: false,
        saving: false,
        error: null,
      },
    });

    expect(screen.queryByTestId("xai-endpoint-panel")).not.toBeInTheDocument();
  });

  test("renders and edits account concurrency limit in fields tab", () => {
    const setPrefixProxyEditor = vi.fn();
    renderDetailModal({
      detailTab: "fields",
      detailFile: {
        name: "codex.json",
        label: "Codex Primary",
        type: "codex",
        size: 256,
      },
      prefixProxyEditor: {
        ...basePrefixProxyEditor,
        concurrencyLimit: "8",
      },
      setPrefixProxyEditor,
    });

    const input = screen.getByLabelText("Account Concurrency Limit");
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue(8);

    fireEvent.change(input, { target: { value: "12" } });
    expect(setPrefixProxyEditor).toHaveBeenCalled();
  });

  test("edits the account's 429 cooling override in fields tab", async () => {
    const setPrefixProxyEditor = vi.fn();
    renderDetailModal({
      detailTab: "fields",
      detailFile: {
        name: "codex.json",
        label: "Codex Primary",
        type: "codex",
        size: 256,
      },
      prefixProxyEditor: { ...basePrefixProxyEditor, disableCooling: "off" },
      setPrefixProxyEditor,
    });

    const select = screen.getByRole("combobox", { name: "429 / 5xx cooldown" });
    expect(select).toHaveTextContent("Cooldown off");
    fireEvent.click(select);
    fireEvent.click(await screen.findByRole("option", { name: "Follow global setting" }));

    const update = setPrefixProxyEditor.mock.calls.at(-1)?.[0];
    expect(update({ ...basePrefixProxyEditor, disableCooling: "off" })).toMatchObject({
      disableCooling: "",
    });
  });

  test("shows the channel alias editor for Kimi auth files without account_type metadata", () => {
    renderDetailModal({
      detailTab: "fields",
      detailFile: {
        name: "kimi-1770000000000.json",
        label: "Kimi Team A",
        type: "kimi",
        provider: "kimi",
        size: 256,
      },
      prefixProxyEditor: {
        ...basePrefixProxyEditor,
        fileName: "kimi-1770000000000.json",
        json: { type: "kimi", refresh_token: "kimi-refresh-token" },
        prefix: "",
        proxyUrl: "",
        proxyId: "",
      },
      channelEditor: {
        open: true,
        fileName: "kimi-1770000000000.json",
        label: "Kimi Team A",
        saving: false,
        error: null,
      },
    });

    expect(screen.getByText("Channel name")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("e.g. Gemini Primary")).toHaveValue("Kimi Team A");
  });
});
