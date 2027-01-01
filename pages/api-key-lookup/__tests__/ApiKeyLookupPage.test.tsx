import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ApiKeyLookupPage } from "../ApiKeyLookupPage";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";
import type {
  ChartDataResponse,
  PublicLogItem,
  PublicLogsResponse,
  PublicUsageSummaryResponse,
} from "@features/portal-desk/data/types";

const mocks = vi.hoisted(() => ({
  fetchAnnouncements: vi.fn(async (): Promise<unknown[] | null> => null),
  fetchServiceStatus: vi.fn(async (): Promise<unknown> => null),
  fetchPublicLogs: vi.fn(
    async (_params?: Record<string, unknown>): Promise<PublicLogsResponse> => ({
      items: [],
      total: 0,
      page: 1,
      size: 50,
      api_key_name: "Primary key",
      stats: {
        total: 0,
        success_rate: 0,
        total_tokens: 0,
        total_sessions: 0,
        total_cost: 0,
      },
      filters: { models: [], channels: [], statuses: ["success", "failed"] },
    }),
  ),
  fetchPublicChartData: vi.fn(
    async (_params?: {
      apiKey: string;
      portalAccount?: boolean;
      days?: number;
      signal?: AbortSignal;
    }): Promise<ChartDataResponse> => ({
      daily_series: [],
      heatmap_series: [],
      model_distribution: [],
      api_key_name: "Primary key",
      stats: {
        total: 0,
        success_rate: 0,
        total_tokens: 0,
        total_sessions: 0,
        total_cost: 0,
      },
    }),
  ),
  fetchAvailableModels: vi.fn(
    async (): Promise<
      Array<{
        id: string;
        description: string;
        ownedBy: string;
        pricing: {
          mode: "token" | "call";
          inputPricePerMillion: number;
          outputPricePerMillion: number;
          cachedPricePerMillion: number;
          cacheReadPricePerMillion: number;
          cacheWritePricePerMillion: number;
          pricePerCall: number;
        };
        inputModalities: string[];
        outputModalities: string[];
        supportsVision: boolean;
      }>
    > => [],
  ),
  fetchPublicUsageSummary: vi.fn(
    async (): Promise<PublicUsageSummaryResponse> => ({
      found: true,
      range: "today",
      stats: { total_calls: 0, quota_cost: 0 },
      limits: null,
    }),
  ),
}));

type ChartResponse = Awaited<ReturnType<typeof mocks.fetchPublicChartData>>;

const chartResponse = (total: number, apiKeyName = "Primary key"): ChartResponse => ({
  daily_series: [],
  heatmap_series: [],
  model_distribution: [],
  api_key_name: apiKeyName,
  stats: {
    total,
    success_rate: 100,
    total_tokens: total * 10,
    total_sessions: 1,
    total_cost: 0,
  },
});

vi.mock("@features/portal-desk/data/publicUsageApi", () => ({
  fetchPublicLogs: mocks.fetchPublicLogs,
  fetchPublicChartData: mocks.fetchPublicChartData,
  fetchAvailableModels: mocks.fetchAvailableModels,
  fetchPublicUsageSummary: mocks.fetchPublicUsageSummary,
}));

vi.mock("@features/portal-desk/data/announcementsApi", () => ({
  fetchAnnouncements: mocks.fetchAnnouncements,
}));

vi.mock("@features/portal-desk/data/serviceStatusApi", () => ({
  fetchServiceStatus: mocks.fetchServiceStatus,
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    portalApi: {
      loadSession: vi.fn(() => null),
      clearSession: () => undefined,
      listSavedAccounts: vi.fn(() => []),
      removeSavedAccount: vi.fn(),
      beginAddAccount: vi.fn(),
      switchAccount: vi.fn(() => null),
      client: { setSession: vi.fn() },
      login: vi.fn(),
      logout: vi.fn(async () => undefined),
      me: vi.fn(),
      listKeys: vi.fn(async () => ({ items: [] })),
      keySecret: vi.fn(),
      createKey: vi.fn(),
      updateKey: vi.fn(),
      resetKeyPeriodSpending: vi.fn(),
      rotateKey: vi.fn(),
      deleteKey: vi.fn(),
      changePassword: vi.fn(),
    },
    privacyMaskingPortalApi: {
      getSummary: vi.fn(),
      listRecords: vi.fn(),
      getRecord: vi.fn(),
      getSettings: vi.fn(),
      preview: vi.fn(),
    },
    portalAccessFreezesApi: { list: vi.fn() },
    portalInvitesApi: { get: vi.fn() },
  };
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <ApiKeyLookupPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

const openTab = async (name: string) =>
  userEvent.click(await within(await screen.findByTestId("portal-nav")).findByRole("tab", { name }));

/** 落地页上直接登录，不弹窗。 */
const signIn = async (password = "password123") => {
  const landing = screen.getByTestId("apikey-lookup-landing");
  await userEvent.type(within(landing).getByLabelText("Username"), "alice");
  await userEvent.type(within(landing).getByLabelText("Password"), password);
  await userEvent.click(within(landing).getByRole("button", { name: "Sign in" }));
};

/** 用量页那句话：这段时间花了多少、多少次请求。 */
const summary = () => screen.getByTestId("portal-spend-summary");
/** 「请求」那一格的数。滚动时每一位都是一列数字，读 aria-label 才是最终值。 */
const requestCount = () => summary().querySelector('[data-metric="requests"] .sn-nf')?.getAttribute("aria-label");

describe("ApiKeyLookupPage", () => {
  beforeEach(async () => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.history.replaceState({}, "", "/manage/apikey-lookup");
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    window.scrollTo = vi.fn();
    const { portalApi } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.loadSession).mockReturnValue(null);
  });

  test("signs in on the landing page itself", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.login).mockResolvedValue({
      user: {
        id: "u1",
        tenant_id: "t1",
        username: "alice",
        display_name: "Alice",
        status: "active",
        must_change_password: false,
        failed_login_count: 0,
        lock_stage: 0,
        created_at: "",
        updated_at: "",
        version: 1,
      },
      access_token: "cpt_test",
      refresh_token: "cpr_test",
      must_change_password: false,
    } as never);
    vi.mocked(portalApi.listKeys).mockResolvedValue({
      items: [
        {
          id: "k1",
          tenant_id: "t1",
          end_user_id: "u1",
          name: "default",
          key_masked: "sk-****",
          disabled: false,
          is_default: true,
          created_at: "",
          updated_at: "",
        },
      ],
    } as never);
    vi.mocked(portalApi.keySecret).mockResolvedValue({ id: "k1", key: "sk-new-key" });

    renderPage();

    const landing = screen.getByTestId("apikey-lookup-landing");
    // 词标把品牌名拆成两个字重片段，因此断言整块文本而不是单个文本节点。
    expect(screen.getByTestId("apikey-lookup-header").textContent).toContain("CliRelay");
    expect(within(landing).getByRole("heading", { level: 1 })).toHaveTextContent("See what is left of your quota");
    // 只有一把 Key 的人有自己的入口。
    expect(within(landing).getByRole("link", { name: "Only have a key?" })).toHaveAttribute("href", "/key");
    await signIn();

    await waitFor(() => {
      expect(portalApi.login).toHaveBeenCalledWith("alice", "password123", true);
    });
    await waitFor(() => {
      expect(screen.queryByTestId("apikey-lookup-landing")).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId("portal-quota")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("an empty field is flagged in place and gets the focus", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    renderPage();
    await userEvent.type(screen.getByLabelText("Username"), "alice");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByLabelText("Password")).toHaveFocus());
    expect(screen.getByLabelText("Password")).toBeInvalid();
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(i18n.t("validation.required"));
    expect(portalApi.login).not.toHaveBeenCalled();
  });

  test("localizes invalid credentials on portal login failure", async () => {
    const { portalApi, ApiClientError } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.login).mockRejectedValue(
      new ApiClientError({
        message: "invalid credentials",
        status: 401,
        data: { error: { code: "invalid_credentials", message: "invalid credentials" } },
      }),
    );

    renderPage();

    await signIn("bad-pass");
    expect(await screen.findByRole("alert")).toHaveTextContent(/incorrect username or password/i);
    expect(screen.queryByText(/invalid credentials/i)).not.toBeInTheDocument();
    // 输入的东西还在，改一处就能再试。
    expect(screen.getByLabelText("Username")).toHaveValue("alice");
  });

  test("loads an explicit legacy API key from the URL without persisting the secret", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");

    renderPage();

    await waitFor(() => {
      expect(mocks.fetchPublicChartData).toHaveBeenCalledWith(
        expect.objectContaining({ apiKey: "sk-restored-key" }),
      );
    });
    expect(mocks.fetchPublicLogs).not.toHaveBeenCalled();
    expect(await screen.findByTestId("apikey-lookup-account-menu")).toBeInTheDocument();
    expect(window.sessionStorage.getItem("apiKeyLookup.lastApiKey.v1")).toBeNull();
    expect(window.location.search).toBe("");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("portal user usage ignores a stale stored secret and does not expose set-default", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    window.sessionStorage.setItem("apiKeyLookup.lastApiKey.v1", "sk-stale-empty-key");
    vi.mocked(portalApi.loadSession).mockReturnValue({
      apiBase: "http://relay.test",
      accessToken: "cpt_account",
      refreshToken: "cpr_account",
      remember: false,
      expiresAt: Date.now() + 60_000,
    });
    vi.mocked(portalApi.me).mockResolvedValue({
      user: {
        id: "u-account",
        tenant_id: "t-account",
        username: "alice",
        display_name: "Alice",
        status: "active",
        must_change_password: false,
        created_at: "",
        updated_at: "",
        version: 1,
      },
    } as never);
    vi.mocked(portalApi.listKeys).mockResolvedValue({
      items: [
        {
          id: "k-empty",
          tenant_id: "t-account",
          end_user_id: "u-account",
          name: "New empty key",
          key_masked: "sk-****",
          disabled: false,
          is_default: false,
        },
      ],
    } as never);
    vi.mocked(portalApi.keySecret).mockResolvedValue({ id: "k-empty", key: "sk-empty" });
    mocks.fetchPublicChartData.mockResolvedValueOnce(chartResponse(37, "Alice"));

    renderPage();

    // Stored portal session must not flash the public landing before /me resolves.
    expect(screen.queryByTestId("apikey-lookup-landing")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mocks.fetchPublicChartData).toHaveBeenCalledWith(
        expect.objectContaining({ apiKey: "", portalAccount: true }),
      );
    });
    await screen.findByTestId("portal-spend-summary");
    expect(requestCount()).toBe("37");
    expect(window.sessionStorage.getItem("apiKeyLookup.lastApiKey.v1")).toBeNull();

    await openTab("My keys");
    expect(
      screen.queryByRole("button", { name: /set as default|设默认/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^default$|^默认$/i)).not.toBeInTheDocument();
  });

  // 门户的隐私脱敏一律只读：后端在 capabilities 里声明了就给标签，旧后端没有
  test.each([
    ["a backend that serves it", true],
    ["an older backend", false],
  ] as const)("privacy masking tab on %s", async (_name, supported) => {
    const { portalApi, privacyMaskingPortalApi } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.loadSession).mockReturnValue({
      apiBase: "http://relay.test",
      accessToken: "cpt_account",
      refreshToken: "cpr_account",
      remember: false,
      expiresAt: Date.now() + 60_000,
    });
    vi.mocked(portalApi.me).mockResolvedValue({
      user: { id: "u-account", tenant_id: "t-account", username: "alice", display_name: "Alice", status: "active", must_change_password: false, created_at: "", updated_at: "", version: 1 },
      privacyMasking: supported,
    } as never);
    vi.mocked(portalApi.listKeys).mockResolvedValue({ items: [] } as never);
    vi.mocked(privacyMaskingPortalApi.getSummary).mockResolvedValue({ days: [], places: 0, distinct: 0, requests: 0, blocked: 0, warned: 0, kinds: [], clients: [], channels: [], values: [] });
    vi.mocked(privacyMaskingPortalApi.listRecords).mockResolvedValue({ items: [] });
    vi.mocked(privacyMaskingPortalApi.getSettings).mockResolvedValue({
      policy: { secrets: true, personal: false, kinds: {}, words: [], words_any_case: false, words_whole: false, rules: [], allow: [], actions: {} },
    });

    renderPage();
    await screen.findByRole("tab", { name: "My keys" });
    const tab = screen.queryByRole("tab", { name: i18n.t("apikey_lookup.privacy_tab") });
    if (!supported) {
      // 旧后端没有门户脱敏：不给标签，也不去请求它的接口
      expect(tab).not.toBeInTheDocument();
      expect(privacyMaskingPortalApi.listRecords).not.toHaveBeenCalled();
      return;
    }
    // 第一次点开才请求：只看用量的门户用户不该在后台每 15 秒查一次脱敏记录
    expect(privacyMaskingPortalApi.listRecords).not.toHaveBeenCalled();
    await userEvent.click(tab!);
    // 脱敏界面 lazy 加载，等这次 import 落定再找，不用 findByRole 的 1 秒（原因见 PortalSelfServiceTabs.test.tsx）
    await act(() => vi.dynamicImportSettled());
    expect(screen.getByRole("tab", { name: /rules in effect|生效的规则/i })).toBeVisible();
    await waitFor(() => expect(privacyMaskingPortalApi.listRecords).toHaveBeenCalled());
  });

  // 管理员建的账号第一次登录要先改密码，改完就该看到全部标签，不用刷新
  test("shows what the account may use right after a forced password change", async () => {
    const { portalApi, portalInvitesApi } = await import("@code-proxy/api-client");
    const user = (must_change_password: boolean) => ({
      id: "u-new",
      tenant_id: "t1",
      username: "alice",
      display_name: "Alice",
      status: "active",
      must_change_password,
      created_at: "",
      updated_at: "",
      version: 1,
    });
    vi.mocked(portalApi.login).mockResolvedValue({ user: user(true), must_change_password: true, access_token: "cpt_x", refresh_token: "cpr_x" } as never);
    vi.mocked(portalApi.changePassword).mockResolvedValue({ status: "ok" } as never);
    vi.mocked(portalApi.me).mockResolvedValue({ user: user(false), invitesEnabled: true } as never);
    vi.mocked(portalApi.listKeys).mockResolvedValue({ items: [] } as never);
    vi.mocked(portalInvitesApi.get).mockReturnValue(new Promise(() => {}));

    renderPage();
    await signIn();
    const dialog = await screen.findByRole("dialog", { name: "Change password" });
    expect(screen.queryByRole("tab", { name: i18n.t("portal_desk.nav.invites"), hidden: true })).toBeNull();
    await userEvent.click(within(dialog).getByLabelText(/Current password/));
    await userEvent.type(within(dialog).getByLabelText(/Current password/), "Given-Passw0rd");
    await userEvent.type(within(dialog).getByLabelText(/^New password/), "Chosen-Passw0rd");
    await userEvent.type(within(dialog).getByLabelText(/Confirm new password/), "Chosen-Passw0rd");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save new password" }));

    expect(await screen.findByRole("tab", { name: i18n.t("portal_desk.nav.invites") })).toBeInTheDocument();
  });

  // 每个账号的租户开没开邀请各不相同：换到没开的那个账号，标签要走，人也不能停在上面
  test("the invite tab follows the account, and is never left standing on", async () => {
    const { portalApi, portalInvitesApi } = await import("@code-proxy/api-client");
    const saved = (id: string, name: string) => ({
      accountKey: `http://relay.test\0${id}`,
      apiBase: "http://relay.test",
      accessToken: `cpt_${id}`,
      refreshToken: `cpr_${id}`,
      remember: true,
      expiresAt: Date.now() + 60_000,
      lastUsedAt: Date.now(),
      user: { id, username: name.toLowerCase(), display_name: name },
    });
    const accounts = [saved("u-a", "Alice"), saved("u-b", "Bob")];
    let current = accounts[0]!;
    vi.mocked(portalApi.loadSession).mockImplementation(() => current as never);
    vi.mocked(portalApi.listSavedAccounts).mockReturnValue(accounts as never);
    vi.mocked(portalApi.switchAccount).mockImplementation((key: string) => {
      current = accounts.find((account) => account.accountKey === key)!;
      return current as never;
    });
    vi.mocked(portalApi.me).mockImplementation(
      async () =>
        ({
          user: { ...current.user, tenant_id: "t1", status: "active", must_change_password: false, created_at: "", updated_at: "", version: 1 },
          // 旧后端没有这一项，和没开一样。
          ...(current.user.id === "u-a" ? { invitesEnabled: true } : {}),
        }) as never,
    );
    vi.mocked(portalApi.listKeys).mockResolvedValue({ items: [] } as never);
    vi.mocked(portalInvitesApi.get).mockResolvedValue({
      code: "K7WQ3M9T",
      tenant_slug: "acme",
      enabled: true,
      terms: { rules: [], max_people: 0, max_usd: 0 },
      reward_applies: true,
      summary: { people: 0, earned_usd: 0, pending_usd: 0 },
      people: [],
      total: 0,
    });

    renderPage();
    const name = i18n.t("portal_desk.nav.invites");
    await screen.findByRole("tab", { name });
    // 没点开之前不去问。
    expect(portalInvitesApi.get).not.toHaveBeenCalled();
    await openTab(name);
    expect(await screen.findByText("K7WQ3M9T")).toBeVisible();

    await userEvent.click(await screen.findByTestId("apikey-lookup-account-menu"));
    await userEvent.click(await screen.findByTestId("apikey-lookup-switch-account-trigger"));
    await userEvent.click(await screen.findByTestId("apikey-lookup-switch-u-b"));

    await waitFor(() => expect(screen.queryByRole("tab", { name })).not.toBeInTheDocument());
    expect(screen.queryByTestId("portal-invites")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName(i18n.t("portal_desk.nav.usage"));
    expect(portalInvitesApi.get).toHaveBeenCalledOnce();
  });

  // 被上游冻结的账号在门户里看到说明：后端在 capabilities 里声明了才去请求，旧后端没有这个接口
  test.each([
    ["a backend that serves access freezes", true],
    ["an older backend", false],
  ] as const)("frozen upstreams card on %s", async (_name, supported) => {
    const { portalApi, portalAccessFreezesApi, NO_ACCESS_POLICY_CAPABILITIES } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.loadSession).mockReturnValue({
      apiBase: "http://relay.test",
      accessToken: "cpt_account",
      refreshToken: "cpr_account",
      remember: false,
      expiresAt: Date.now() + 60_000,
    });
    vi.mocked(portalApi.me).mockResolvedValue({
      user: { id: "u-account", tenant_id: "t-account", username: "alice", display_name: "Alice", status: "active", must_change_password: false, created_at: "", updated_at: "", version: 1 },
      capabilities: { ...NO_ACCESS_POLICY_CAPABILITIES, accessFreezes: supported },
    } as never);
    vi.mocked(portalApi.listKeys).mockResolvedValue({ items: [] } as never);
    vi.mocked(portalAccessFreezesApi.list).mockResolvedValue([
      {
        provider: "codex",
        provider_name: "Codex",
        reason_code: "cyber_policy",
        model: "gpt-6.1-sol",
        frozen_at: "2026-11-13T02:00:00Z",
        notice: "Access to Codex is frozen for this account. 本账号的 Codex 使用权限已冻结。",
      },
    ]);

    renderPage();
    await screen.findByRole("tab", { name: "My keys" });
    if (!supported) {
      expect(screen.queryByTestId("portal-access-freezes")).not.toBeInTheDocument();
      expect(portalAccessFreezesApi.list).not.toHaveBeenCalled();
      return;
    }
    const card = await screen.findByTestId("portal-access-freezes");
    expect(card).toHaveTextContent("Codex");
    expect(card).toHaveTextContent("本账号的 Codex 使用权限已冻结。");
    // 说明在内容最上面，换到别的标签也还在
    const deck = screen.getByTestId("portal-quota");
    expect(card.compareDocumentPosition(deck) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await openTab("My keys");
    expect(screen.getByTestId("portal-access-freezes")).toBeInTheDocument();
  });

  test("hides channel controls and keeps input/output cells non-interactive on public logs", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    mocks.fetchPublicLogs.mockResolvedValueOnce({
      items: [
        {
          id: 1,
          timestamp: new Date("2026-07-05T03:01:18Z").toISOString(),
          channel_name: "owner@example.com",
          provider: "codex",
          auth_type: "oauth",
          model: "gpt-5.5",
          failed: false,
          streaming: true,
          latency_ms: 1000,
          first_token_ms: 100,
          input_tokens: 12_345,
          cached_tokens: 0,
          output_tokens: 6_789,
          total_tokens: 19_134,
          cost: 0,
          has_content: true,
        },
      ],
      total: 1,
      page: 1,
      size: 50,
      api_key_name: "Primary key",
      stats: {
        total: 1,
        success_rate: 100,
        total_tokens: 19_134,
        total_sessions: 1,
        total_cost: 0,
      },
      filters: {
        models: ["gpt-5.5"],
        channels: ["owner@example.com"],
        channel_options: [
          {
            value: "authsub_codex_owner",
            label: "owner@example.com",
            provider: "codex",
            auth_type: "oauth",
          },
        ],
        statuses: ["success", "failed"],
      },
    });

    renderPage();

    await openTab("Requests");
    await waitFor(() => {
      expect(mocks.fetchPublicLogs).toHaveBeenCalled();
    });

    expect(screen.queryByRole("columnheader", { name: /channel|渠道/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /filter by channel/i })).not.toBeInTheDocument();
    expect(screen.queryByText("owner@example.com")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "12,345" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "6,789" })).not.toBeInTheDocument();
    // 格子里写短（12.3K），精确值在悬停提示里。
    expect(screen.getByText("12.3K")).toBeInTheDocument();
    expect(screen.getByText("6.8K")).toBeInTheDocument();
  });

  test("loads public logs only after switching to the request logs tab", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    const quotaSummary: PublicUsageSummaryResponse = {
      found: true,
      range: "today",
      stats: { total_calls: 25, quota_cost: 0 },
      limits: { "daily-limit": 100, "daily-used": 25 },
    };
    mocks.fetchPublicUsageSummary
      .mockResolvedValueOnce(quotaSummary)
      .mockResolvedValueOnce(quotaSummary)
      .mockResolvedValueOnce(quotaSummary);
    const logItem: PublicLogItem = {
      id: 1,
      timestamp: new Date("2026-07-05T03:01:18Z").toISOString(),
      channel_name: "Codex 主渠道",
      api_key_name: "Alice",
      end_user_display_name: "Alice",
      api_key_own_name: "Laptop",
      model: "gpt-5.5",
      failed: false,
      streaming: true,
      latency_ms: 15100,
      first_token_ms: 1650,
      input_tokens: 54908,
      cached_tokens: 50048,
      output_tokens: 649,
      total_tokens: 55557,
      cost: 0.0688,
      has_content: false,
    };
    mocks.fetchPublicLogs.mockResolvedValueOnce({
      items: [logItem],
      total: 1,
      page: 1,
      size: 50,
      api_key_name: "Primary key",
      stats: {
        total: 1,
        success_rate: 100,
        total_tokens: 55557,
        total_sessions: 1,
        total_cost: 0.0688,
      },
      filters: {
        models: ["gpt-5.5"],
        channels: ["Codex 主渠道"],
        channel_options: [
          {
            value: "authsub_codex_main",
            label: "Codex 主渠道",
            provider: "codex",
            auth_type: "oauth",
          },
        ],
        statuses: ["success", "failed"],
      },
    });

    renderPage();

    await waitFor(() => {
      expect(mocks.fetchPublicChartData).toHaveBeenCalledWith(
        expect.objectContaining({ apiKey: "sk-restored-key" }),
      );
    });
    expect(mocks.fetchPublicLogs).not.toHaveBeenCalled();

    await openTab("Requests");

    await waitFor(() => {
      expect(mocks.fetchPublicLogs).toHaveBeenCalledWith(
        expect.objectContaining({ apiKey: "sk-restored-key", page: 1 }),
      );
    });
    expect(await screen.findByRole("columnheader", { name: "Time taken" })).toBeInTheDocument();
    expect(screen.queryByText("Codex 主渠道")).not.toBeInTheDocument();
    // 只有一把 Key 时不占一列；展开一条，小票上写着是哪把。
    expect(screen.queryByRole("columnheader", { name: "Key" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Open the gpt-5.5 request/ }));
    expect(screen.getByText("Laptop")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();

    // 看不到水箱的页面，顶栏接着写还剩多少。
    expect(await screen.findByTestId("portal-quota-chip")).toHaveTextContent("75");
    expect(mocks.fetchPublicUsageSummary).toHaveBeenCalledTimes(2);

    await userEvent.click(screen.getByRole("button", { name: /refresh/i }));
    await waitFor(() => {
      expect(mocks.fetchPublicUsageSummary).toHaveBeenCalledTimes(3);
    });
  });

  test("uses the shared linked request-log filters on the public logs tab", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    mocks.fetchPublicLogs
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        page: 1,
        size: 50,
        api_key_name: "Primary key",
        stats: {
          total: 0,
          success_rate: 0,
          total_tokens: 0,
          total_sessions: 0,
          total_cost: 0,
        },
        filters: {
          api_key_ids: ["key-laptop", "key-auto"],
          api_key_id_names: { "key-laptop": "Laptop", "key-auto": "Automation" },
          api_key_id_counts: { "key-laptop": 12, "key-auto": 37 },
          models: ["gpt-5.5"],
          channels: ["Codex 主渠道", "OpenCode"],
          statuses: ["success", "failed"],
        },
      })
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        page: 1,
        size: 50,
        api_key_name: "Primary key",
        stats: {
          total: 0,
          success_rate: 0,
          total_tokens: 0,
          total_sessions: 0,
          total_cost: 0,
        },
        filters: {
          api_key_ids: ["key-laptop", "key-auto"],
          api_key_id_names: { "key-laptop": "Laptop", "key-auto": "Automation" },
          api_key_id_counts: { "key-laptop": 12, "key-auto": 37 },
          models: ["gpt-5.5"],
          channels: ["Codex 主渠道"],
          statuses: ["success"],
        },
      });

    renderPage();

    await openTab("Requests");

    // 筛选区：状态 + 分面按钮（Key 名称、模型）；公开查询不暴露渠道。
    const ledger = await screen.findByTestId("portal-ledger");
    const keyFacet = await within(ledger).findByRole("button", { name: /^key name/i });
    expect(within(ledger).getByRole("button", { name: /^model/i })).toBeInTheDocument();
    expect(within(ledger).queryByRole("button", { name: /^channel/i })).not.toBeInTheDocument();
    expect(within(ledger).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(keyFacet);
    const dialog = await screen.findByRole("dialog");
    const keyOptions = within(dialog).getAllByRole("checkbox");
    // 按调用次数从多到少排，后面带次数；选项里不出现 Key 明文。
    expect(keyOptions[0]).toHaveAccessibleName(/Automation/);
    expect(keyOptions[1]).toHaveAccessibleName(/Laptop/);
    expect(dialog).toHaveTextContent("37");
    expect(dialog).not.toHaveTextContent("sk-restored-key");

    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Laptop/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(mocks.fetchPublicLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          apiKey: "sk-restored-key",
          apiKeyIds: ["key-laptop"],
        }),
      );
    });
  });

  test("keeps cached models visible while refreshing the available models tab", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    const asModel = (id: string) => ({
      id,
      description: "",
      ownedBy: "",
      pricing: {
        mode: "token" as const,
        inputPricePerMillion: 0,
        outputPricePerMillion: 0,
        cachedPricePerMillion: 0,
        cacheReadPricePerMillion: 0,
        cacheWritePricePerMillion: 0,
        pricePerCall: 0,
      },
      inputModalities: ["text"],
      outputModalities: ["text"],
      supportsVision: false,
    });
    let resolveModelsRefresh: (value: ReturnType<typeof asModel>[]) => void = () => {};
    mocks.fetchAvailableModels
      .mockResolvedValueOnce([asModel("gpt-5.3-codex"), asModel("claude-sonnet-4-5")])
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveModelsRefresh = resolve;
        }),
      );

    renderPage();

    await screen.findByTestId("portal-quota");
    await openTab("Models");

    expect(await screen.findByText("gpt-5.3-codex")).toBeInTheDocument();

    await openTab("Usage");
    await openTab("Models");

    expect(screen.getByText("gpt-5.3-codex")).toBeInTheDocument();
    expect(mocks.fetchAvailableModels).toHaveBeenCalledTimes(2);

    resolveModelsRefresh([
      asModel("gpt-5.3-codex"),
      asModel("claude-sonnet-4-5"),
      asModel("deepseek-v4"),
    ]);
    expect(await screen.findByText("deepseek-v4")).toBeInTheDocument();
  });

  test("does not duplicate the current key in the header menu", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");

    renderPage();

    await userEvent.click(await screen.findByTestId("apikey-lookup-account-menu"));
    const menu = await screen.findByTestId("apikey-lookup-account-menu-content");
    expect(within(menu).queryByText(/primary key/i)).not.toBeInTheDocument();
    expect(within(menu).getByText(/logout|退出登录|登出/i)).toBeInTheDocument();
  });

  test("refreshes the managed key and active secret when opening the key tab", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    const user = {
      id: "u1",
      tenant_id: "t1",
      username: "alice",
      display_name: "Alice",
      status: "active",
      must_change_password: false,
      failed_login_count: 0,
      lock_stage: 0,
      created_at: "",
      updated_at: "",
      version: 1,
    };
    const oldKey = {
      id: "k1",
      tenant_id: "t1",
      end_user_id: "u1",
      name: "primary",
      key_masked: "sk-old****111",
      disabled: false,
      is_default: true,
      created_at: "",
      updated_at: "",
    };
    const rotatedKey = { ...oldKey, key_masked: "sk-new****999" };
    vi.mocked(portalApi.login).mockResolvedValue({
      user,
      access_token: "cpt_test",
      refresh_token: "cpr_test",
      must_change_password: false,
    } as never);
    vi.mocked(portalApi.listKeys)
      .mockResolvedValueOnce({ items: [oldKey] } as never)
      .mockResolvedValueOnce({ items: [rotatedKey] } as never);
    vi.mocked(portalApi.keySecret)
      .mockResolvedValueOnce({ id: "k1", key: "sk-old-secret" })
      .mockResolvedValueOnce({ id: "k1", key: "sk-new-secret" });

    renderPage();

    await signIn();

    await openTab("My keys");

    expect(await screen.findByText("sk-new****999")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new key/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(portalApi.listKeys).toHaveBeenCalledTimes(2);
      expect(portalApi.keySecret).toHaveBeenLastCalledWith("k1");
    });
  });

  test("edits quota and resets selected periods from a key's tag", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    const user = {
      id: "u1",
      tenant_id: "t1",
      username: "alice",
      display_name: "Alice",
      status: "active",
      must_change_password: false,
      failed_login_count: 0,
      lock_stage: 0,
      created_at: "",
      updated_at: "",
      version: 1,
      "daily-spending-limit": 300,
      "period-spending-limits": { "5h": 100, day: 300, week: 800, month: 4000 },
    };
    const key = {
      id: "k1",
      tenant_id: "t1",
      end_user_id: "u1",
      name: "primary",
      key_masked: "sk-****111",
      disabled: false,
      is_default: true,
      created_at: "2026-07-20T00:00:00Z",
      updated_at: "",
      "daily-spending-limit": 100,
      "period-spending-limits": { "5h": 50, day: 100, week: 300, month: 1000 },
      "period-spending": [{ period: "day" as const, limit: 100, used: 20, remaining: 80 }],
      "daily-spending-used": 20,
      "lifetime-spending-used": 300.12,
      "daily-spending-reset-count": 2,
    };
    vi.mocked(portalApi.login).mockResolvedValue({
      user,
      access_token: "cpt_test",
      refresh_token: "cpr_test",
      must_change_password: false,
    } as never);
    // 真实的 portalApi.listKeys 会归一化（补齐额度矩阵与规则）；这里被替换了，手动归一化。
    const { normalizeEndUserAPIKey } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.listKeys).mockResolvedValue({ items: [normalizeEndUserAPIKey(key)] } as never);
    vi.mocked(portalApi.keySecret).mockResolvedValue({ id: "k1", key: "sk-primary" });
    vi.mocked(portalApi.updateKey).mockResolvedValue({ ...key, name: "renamed" } as never);
    vi.mocked(portalApi.resetKeyPeriodSpending).mockResolvedValue({ status: "ok" } as never);

    renderPage();

    await signIn();
    await openTab("My keys");

    const tag = await screen.findByTestId("portal-key-tag");
    expect(tag).toHaveTextContent("Spent today$20.00");
    expect(tag).toHaveTextContent("Spent in total$300.12");

    await userEvent.click(screen.getByRole("button", { name: "Edit Key quota" }));
    const editDialog = await screen.findByRole("dialog", { name: "Edit Key quota" });
    await userEvent.click(within(editDialog).getByRole("tab", { name: /Quota/ }));
    // 旧后端（没有声明访问策略）只开放美元四周期子额度。
    expect(within(editDialog).queryByRole("textbox", { name: "Tokens · Daily" })).toBeNull();
    const dayInput = within(editDialog).getByRole("textbox", { name: "Spend · Daily" });
    await userEvent.clear(dayInput);
    await userEvent.type(dayInput, "80");
    await userEvent.click(within(editDialog).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(portalApi.updateKey).toHaveBeenCalledWith("k1", {
        "daily-spending-limit": 80,
        "period-spending-limits": { "5h": 50, day: 80, week: 300, month: 1000 },
      });
    });

    await userEvent.click(within(tag).getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Reset this Key quota" }));
    const resetDialog = await screen.findByRole("dialog", { name: "Reset Key quota" });
    await userEvent.click(within(resetDialog).getByRole("checkbox", { name: "Reset Day quota" }));
    await userEvent.click(within(resetDialog).getByRole("checkbox", { name: "Reset Week quota" }));
    await userEvent.click(
      within(resetDialog).getByRole("button", { name: "Reset selected quotas" }),
    );
    await waitFor(() => {
      expect(portalApi.resetKeyPeriodSpending).toHaveBeenCalledWith("k1", ["day", "week"]);
    });
  });

  test("confirms before deleting a managed API key", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    const keys = [
      {
        id: "k1",
        tenant_id: "t1",
        end_user_id: "u1",
        name: "primary",
        key_masked: "sk-****1",
        disabled: false,
        is_default: true,
        created_at: "",
        updated_at: "",
      },
      {
        id: "k2",
        tenant_id: "t1",
        end_user_id: "u1",
        name: "secondary",
        key_masked: "sk-****2",
        disabled: false,
        is_default: false,
        created_at: "",
        updated_at: "",
      },
    ];
    vi.mocked(portalApi.login).mockResolvedValue({
      user: {
        id: "u1",
        tenant_id: "t1",
        username: "alice",
        display_name: "Alice",
        status: "active",
        must_change_password: false,
        failed_login_count: 0,
        lock_stage: 0,
        created_at: "",
        updated_at: "",
        version: 1,
      },
      access_token: "cpt_test",
      refresh_token: "cpr_test",
      must_change_password: false,
    } as never);
    vi.mocked(portalApi.listKeys)
      .mockResolvedValueOnce({ items: keys } as never)
      .mockResolvedValueOnce({ items: keys } as never)
      .mockResolvedValue({ items: [keys[0]] } as never);
    vi.mocked(portalApi.keySecret).mockResolvedValue({ id: "k1", key: "sk-primary" });
    vi.mocked(portalApi.deleteKey).mockResolvedValue(undefined as never);

    renderPage();

    await signIn();
    await waitFor(() => {
      expect(screen.queryByTestId("apikey-lookup-landing")).not.toBeInTheDocument();
    });

    await openTab("My keys");
    expect(await screen.findByText("secondary")).toBeInTheDocument();
    const secondaryRow = screen.getByText("secondary").closest("li");
    expect(secondaryRow).not.toBeNull();
    await userEvent.click(
      within(secondaryRow as HTMLElement).getByRole("button", { name: "More actions" }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: /^(delete|删除)$/i }));

    expect(portalApi.deleteKey).not.toHaveBeenCalled();
    const confirmDialog = await screen.findByRole("dialog");
    expect(confirmDialog).toHaveTextContent(/delete api key|删除 api key/i);
    expect(confirmDialog).toHaveTextContent("secondary");

    await userEvent.click(within(confirmDialog).getByRole("button", { name: /^(cancel|取消)$/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(portalApi.deleteKey).not.toHaveBeenCalled();

    await userEvent.click(
      within(secondaryRow as HTMLElement).getByRole("button", { name: "More actions" }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: /^(delete|删除)$/i }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: /^(delete|删除)$/i,
      }),
    );

    await waitFor(() => {
      expect(portalApi.deleteKey).toHaveBeenCalledWith("k2");
    });
  });

  test("says so when rotating a key fails", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    vi.mocked(portalApi.login).mockResolvedValue({
      user: { id: "u1", tenant_id: "t1", username: "alice", display_name: "Alice", status: "active", must_change_password: false },
      access_token: "cpt_test",
      refresh_token: "cpr_test",
      must_change_password: false,
    } as never);
    vi.mocked(portalApi.listKeys).mockResolvedValue({
      items: [{ id: "k1", tenant_id: "t1", end_user_id: "u1", name: "primary", key_masked: "sk-****1", disabled: false, is_default: true }],
    } as never);
    vi.mocked(portalApi.keySecret).mockResolvedValue({ id: "k1", key: "sk-primary" });
    vi.mocked(portalApi.rotateKey).mockRejectedValue(new Error("key is locked"));
    renderPage();
    await signIn();
    await openTab("My keys");
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: i18n.t("end_users.rotate_key") }));
    expect(await screen.findByText("key is locked")).toBeInTheDocument();
  });

  test("logs out from the header menu and returns to the landing page", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");

    renderPage();

    await userEvent.click(await screen.findByTestId("apikey-lookup-account-menu"));
    await userEvent.click(
      within(await screen.findByTestId("apikey-lookup-account-menu-content")).getByText(
        /logout|退出登录|登出/i,
      ),
    );

    expect(window.sessionStorage.getItem("apiKeyLookup.lastApiKey.v1")).toBeNull();
    expect(screen.getByTestId("apikey-lookup-landing")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("shows cached usage data while refreshing chart data", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    // Legacy v1 unscoped chart cache migrates into the default tenant bucket.
    window.sessionStorage.setItem(
      "apiKeyLookup.chartCache.v1",
      JSON.stringify({
        "sk-restored-key|7": {
          daily_series: [],
          heatmap_series: [],
          model_distribution: [],
          api_key_name: "Cached key",
          stats: {
            total: 12,
            success_rate: 50,
            total_tokens: 120,
            total_sessions: 2,
            total_cost: 1,
          },
        },
      }),
    );

    let resolveChart: (
      value: Awaited<ReturnType<typeof mocks.fetchPublicChartData>>,
    ) => void = () => {};
    mocks.fetchPublicChartData.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveChart = resolve;
      }),
    );

    renderPage();

    // 先用缓存画出来，水箱旁的刷新键在转。
    await screen.findByTestId("portal-spend-summary");
    expect(requestCount()).toBe("12");
    expect(screen.getByTestId("portal-quota")).toHaveAttribute("data-busy");

    resolveChart({
      daily_series: [],
      heatmap_series: [],
      model_distribution: [],
      api_key_name: "Fresh key",
      stats: {
        total: 24,
        success_rate: 75,
        total_tokens: 240,
        total_sessions: 4,
        total_cost: 2,
      },
    });

    await waitFor(() => expect(requestCount()).toBe("24"));
    // After refresh, data is written under the tenant-scoped v2 key.
    expect(window.sessionStorage.getItem("apiKeyLookup.chartCache.v2")).toContain('"total":24');
    expect(window.sessionStorage.getItem("apiKeyLookup.chartCache.v1")).toBeNull();
  });

  test("keeps warm account chart cache when switching portal users", async () => {
    const { portalApi } = await import("@code-proxy/api-client");
    const accountA = {
      accountKey: "http://relay.test\0u-a",
      apiBase: "http://relay.test",
      accessToken: "cpt_a",
      refreshToken: "cpr_a",
      remember: true,
      expiresAt: Date.now() + 60_000,
      lastUsedAt: Date.now(),
      user: { id: "u-a", username: "alice", display_name: "Alice" },
    };
    const accountB = {
      accountKey: "http://relay.test\0u-b",
      apiBase: "http://relay.test",
      accessToken: "cpt_b",
      refreshToken: "cpr_b",
      remember: true,
      expiresAt: Date.now() + 60_000,
      lastUsedAt: Date.now() - 1_000,
      user: { id: "u-b", username: "bob", display_name: "Bob" },
    };

    vi.mocked(portalApi.loadSession).mockReturnValue({
      apiBase: accountA.apiBase,
      accessToken: accountA.accessToken,
      refreshToken: accountA.refreshToken,
      remember: true,
      expiresAt: accountA.expiresAt,
      user: accountA.user,
    });
    vi.mocked(portalApi.listSavedAccounts).mockReturnValue([accountA, accountB] as never);
    vi.mocked(portalApi.switchAccount).mockImplementation((key: string) => {
      const target =
        key === accountB.accountKey ? accountB : key === accountA.accountKey ? accountA : null;
      if (!target) return null;
      vi.mocked(portalApi.loadSession).mockReturnValue({
        apiBase: target.apiBase,
        accessToken: target.accessToken,
        refreshToken: target.refreshToken,
        remember: true,
        expiresAt: target.expiresAt,
        user: target.user,
      });
      return target as never;
    });
    vi.mocked(portalApi.me).mockImplementation(async () => {
      const snap = portalApi.loadSession();
      const id = snap?.user?.id === "u-b" ? "u-b" : "u-a";
      return {
        user: {
          id,
          tenant_id: "t1",
          username: id === "u-b" ? "bob" : "alice",
          display_name: id === "u-b" ? "Bob" : "Alice",
          status: "active",
          must_change_password: false,
          created_at: "",
          updated_at: "",
          version: 1,
        },
      } as never;
    });
    vi.mocked(portalApi.listKeys).mockResolvedValue({
      items: [
        {
          id: "k1",
          tenant_id: "t1",
          end_user_id: "u-a",
          name: "default",
          key_masked: "sk-****",
          disabled: false,
          is_default: true,
        },
      ],
    } as never);
    vi.mocked(portalApi.keySecret).mockResolvedValue({ id: "k1", key: "sk-op" });

    window.sessionStorage.setItem(
      "apiKeyLookup.chartCache.v2",
      JSON.stringify({
        byTenant: {
          default: {
            "account:u-a|7": chartResponse(11, "Alice"),
            "account:u-b|7": chartResponse(77, "Bob"),
          },
        },
      }),
    );

    let resolveBChart: (value: ChartResponse) => void = () => {};
    mocks.fetchPublicChartData.mockImplementation(async (params?: { portalAccount?: boolean }) => {
      if (!params?.portalAccount) return chartResponse(0);
      const snap = portalApi.loadSession();
      if (snap?.user?.id === "u-b") {
        return new Promise<ChartResponse>((resolve) => {
          resolveBChart = resolve;
        });
      }
      return chartResponse(11, "Alice");
    });

    renderPage();

    await waitFor(() => expect(requestCount()).toBe("11"));

    const accountMenuTrigger = await screen.findByTestId("apikey-lookup-account-menu");
    await userEvent.click(accountMenuTrigger);
    await userEvent.click(await screen.findByTestId("apikey-lookup-switch-account-trigger"));
    await userEvent.click(await screen.findByTestId("apikey-lookup-switch-u-b"));

    await waitFor(() => expect(accountMenuTrigger).not.toHaveFocus());

    // Warm B: paint cached stats immediately (no skeleton / no-stats flash).
    await waitFor(() => expect(requestCount()).toBe("77"));
    // Multi-account chart cache must survive the switch wipe path.
    expect(window.sessionStorage.getItem("apiKeyLookup.chartCache.v2")).toContain("account:u-b|7");
    expect(window.sessionStorage.getItem("apiKeyLookup.chartCache.v2")).toContain('"total":77');

    resolveBChart(chartResponse(88, "Bob fresh"));
    await waitFor(() => expect(requestCount()).toBe("88"));
  });

  test("ignores stale chart responses after rapid time range changes", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    const pending: Array<{
      days: number;
      signal?: AbortSignal;
      resolve: (value: ChartResponse) => void;
    }> = [];
    mocks.fetchPublicChartData.mockImplementation(
      (params?: { apiKey: string; portalAccount?: boolean; days?: number; signal?: AbortSignal }) =>
        new Promise<ChartResponse>((resolve) => {
          pending.push({
            days: params?.days ?? 7,
            signal: params?.signal,
            resolve,
          });
        }),
    );

    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "30 days" }));
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    await userEvent.click(screen.getByRole("button", { name: "7 days" }));

    await waitFor(() => expect(pending.at(-1)?.days).toBe(7));
    const latest = pending.at(-1);
    if (!latest) throw new Error("missing latest chart request");

    latest.resolve(chartResponse(7, "Range 7"));
    await waitFor(() => expect(requestCount()).toBe("7"));

    for (const request of pending) {
      if (request !== latest) {
        request.resolve(chartResponse(request.days * 100, `Range ${request.days}`));
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requestCount()).toBe("7");
    expect(pending.some((request) => request.days === 30 && request.signal?.aborted)).toBe(true);
  });

  test("the balance opens the page, and the published service state sits next to it", async () => {
    window.history.replaceState({}, "", "/manage/apikey-lookup?api_key=sk-restored-key");
    mocks.fetchPublicUsageSummary.mockResolvedValueOnce({
      found: true,
      range: "today",
      stats: { total_calls: 25, quota_cost: 0 },
      limits: { "daily-spending-limit": 10, "daily-spending-used": 9.5 },
    });
    // 旧后端没有公告接口：看服务状态里带的那条。
    mocks.fetchAnnouncements.mockResolvedValue(null);
    mocks.fetchServiceStatus.mockResolvedValue({
      enabled: true,
      pools: true,
      notice: "Maintenance tonight",
      state: "down",
      vendors: [
        {
          id: "claude",
          state: "down",
          window_minutes: 15,
          success_rate: 12,
          hours: [],
          pools: [{ window_key: "5h", window_seconds: 18_000, remaining_percent: 8 }],
        },
      ],
    });
    renderPage();
    const deck = await screen.findByTestId("portal-quota");
    await waitFor(() => expect(within(deck).getByRole("meter")).toHaveAttribute("aria-valuenow", "5"));
    expect(deck).toHaveTextContent("Left today");
    expect(deck).toHaveTextContent("$9.50 used of $10.00");
    const service = await screen.findByTestId("portal-service-status");
    expect(service).toHaveTextContent("The service is down");
    expect(service).toHaveTextContent("What is left in the account pool5 hours8%");
    expect(screen.getByTestId("portal-service-notice")).toHaveTextContent("Maintenance tonight");
  });
});
