import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";
import { ApiKeyUsagePage } from "../ApiKeyUsagePage";

const mocks = vi.hoisted(() => ({
  fetchPublicLogs: vi.fn(),
  fetchPublicUsageSummary: vi.fn(),
  fetchPublicChartData: vi.fn(),
  fetchAnnouncements: vi.fn(),
  fetchServiceStatus: vi.fn(),
  apiKeyBillingApi: {
    overview: vi.fn(),
    createOrder: vi.fn(),
    listOrders: vi.fn(),
    getOrder: vi.fn(),
  },
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  apiKeyBillingApi: mocks.apiKeyBillingApi,
}));

vi.mock("@features/portal-desk/data/publicUsageApi", () => ({
  fetchPublicLogs: mocks.fetchPublicLogs,
  fetchPublicUsageSummary: mocks.fetchPublicUsageSummary,
  fetchPublicChartData: mocks.fetchPublicChartData,
}));

vi.mock("@features/portal-desk/data/announcementsApi", () => ({
  fetchAnnouncements: mocks.fetchAnnouncements,
}));

vi.mock("@features/portal-desk/data/serviceStatusApi", () => ({
  fetchServiceStatus: mocks.fetchServiceStatus,
}));

function renderPage(at = "/key") {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <ThemeProvider>
        <ToastProvider>
          <ApiKeyUsagePage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const keyInput = () => screen.getByLabelText(i18n.t("apikey_lookup.api_key_label"));

describe("ApiKeyUsagePage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
    window.history.replaceState({}, "", "/manage/apikey-usage");
    window.localStorage.clear();
    mocks.fetchPublicLogs.mockReset();
    mocks.fetchPublicUsageSummary.mockReset();
    mocks.fetchPublicChartData.mockReset();
    mocks.fetchPublicChartData.mockResolvedValue({
      daily_series: [],
      heatmap_series: [],
      model_distribution: [],
      api_key_distribution: [],
    });
    mocks.fetchServiceStatus.mockReset();
    mocks.fetchServiceStatus.mockResolvedValue(null);
    // 旧后端没有公告接口：看服务状态里带的那条。
    mocks.fetchAnnouncements.mockReset().mockResolvedValue(null);
    mocks.apiKeyBillingApi.overview.mockReset();
    mocks.apiKeyBillingApi.createOrder.mockReset();
    mocks.apiKeyBillingApi.listOrders.mockReset();
    mocks.apiKeyBillingApi.getOrder.mockReset();
    mocks.apiKeyBillingApi.overview.mockRejectedValue(new Error("not enabled"));
    mocks.fetchPublicLogs.mockResolvedValue({
      items: [
        {
          id: 1,
          timestamp: "2026-07-22T01:00:00Z",
          model: "gpt-test",
          failed: false,
          latency_ms: 100,
          input_tokens: 1,
          output_tokens: 2,
          cached_tokens: 0,
          total_tokens: 3,
          cost: 0,
          has_content: false,
        },
      ],
      total: 1,
      page: 1,
      size: 50,
      api_key_name: "张军宝",
      stats: { total: 1, success_rate: 100, total_tokens: 3, total_cost: 0 },
      filters: {
        api_key_ids: [],
        api_key_id_names: {},
        api_key_id_counts: {},
        models: ["gpt-test"],
        channels: [],
        statuses: ["success", "failed"],
      },
    });
    mocks.fetchPublicUsageSummary.mockResolvedValue({
      found: true,
      range: "today",
      stats: { total_calls: 1, quota_cost: 0.12 },
      limits: {
        "daily-spending-limit": 10,
        "daily-spending-used": 1.25,
      },
      "quota-scopes": [],
    });
  });

  test("keeps the tenant on every way back to sign-in", async () => {
    renderPage("/key?tenant=acme-labs&invite=FRIEND88&api_key=sk-secret");

    const back = (await screen.findAllByRole("link")).map((link) => link.getAttribute("href"));
    const portal = back.filter((href) => href?.startsWith("/portal"));
    expect(portal).toHaveLength(2);
    expect(new Set(portal)).toEqual(new Set(["/portal?tenant=acme-labs&invite=FRIEND88"]));
  });

  test("shows the figures the administrator lets this key's holder see, and no costs otherwise", async () => {
    const display = { "today-usage": true, "requests-left": true, balance: false, "request-costs": false };
    const logs = await mocks.fetchPublicLogs();
    mocks.fetchPublicLogs.mockReset();
    mocks.fetchPublicLogs.mockResolvedValue({ ...logs, display });
    mocks.fetchPublicChartData.mockResolvedValue({
      daily_series: [],
      heatmap_series: [],
      model_distribution: [],
      stats: { total: 1, success_rate: 100, total_tokens: 3, total_cost: 0 },
      display,
    });
    mocks.fetchPublicUsageSummary.mockResolvedValue({
      found: true,
      range: "today",
      stats: { total_calls: 12, total_tokens: 3_000, quota_cost: 0.6 },
      "quota-scopes": [{ scope: "key", "period-spending": [], "daily-spending-used": 0, "lifetime-spending-used": 0, "quota-limits": { requests: { day: 50 } }, "quota-usage": { total: { requests: { day: 12 } } } }],
      "quota-left": [{ metric: "requests", window: "day", left: 38 }],
      display,
    });
    window.history.replaceState({}, "", "/manage/apikey-usage?api_key=sk-demo");
    renderPage();

    const figures = await screen.findByTestId("portal-figures");
    expect(within(figures).getByTestId("portal-figure-today-usage")).toHaveTextContent("$0.60");
    expect(within(figures).getByTestId("portal-figure-requests-left")).toHaveTextContent("38");
    expect(within(figures).queryByTestId("portal-figure-balance")).toBeNull();
    const ledger = await screen.findByTestId("portal-ledger");
    expect(ledger).toHaveTextContent("共 1 次，100% 成功");
    expect(within(ledger).queryByRole("columnheader", { name: "费用" })).toBeNull();
    expect(ledger).not.toHaveTextContent("$");
    expect(screen.getByTestId("portal-spend")).not.toHaveTextContent("$");
  });

  test("takes the key on the page itself, remembers it, and signs out", async () => {
    renderPage();

    expect(screen.getByTestId("apikey-usage-header")).toHaveTextContent("API 密钥用量查询");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.type(keyInput(), "sk-demo");
    await userEvent.click(screen.getByTestId("apikey-usage-submit"));

    expect(await screen.findByTestId("portal-ledger")).toHaveTextContent("gpt-test");
    expect(mocks.fetchPublicLogs.mock.calls[0][0]).toMatchObject({ apiKey: "sk-demo", page: 1 });
    expect(mocks.fetchPublicUsageSummary).toHaveBeenCalledWith(expect.objectContaining({ apiKey: "sk-demo" }));
    // 水箱给出今天还剩多少；页头是这把 Key 的名字。
    expect(screen.getByTestId("portal-quota")).toHaveTextContent("8.75");
    expect(screen.getByTestId("apikey-usage-key-menu")).toHaveTextContent("张军宝");
    expect(JSON.parse(window.localStorage.getItem("apiKeyUsage.lastApiKey.v1") || "{}")).toEqual({
      apiKey: "sk-demo",
      name: "张军宝",
    });

    await userEvent.click(screen.getByTestId("apikey-usage-key-menu"));
    await userEvent.click(await screen.findByTestId("apikey-usage-logout"));
    expect(window.localStorage.getItem("apiKeyUsage.lastApiKey.v1")).toBeNull();
    expect(await screen.findByTestId("apikey-usage-empty")).toBeInTheDocument();
    expect(keyInput()).toHaveValue("");
  });

  test("flags an empty key in place", async () => {
    renderPage();
    await userEvent.click(screen.getByTestId("apikey-usage-submit"));
    expect(mocks.fetchPublicLogs).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("这一项必填");
    await waitFor(() => expect(keyInput()).toHaveFocus());
    expect(keyInput()).toBeInvalid();
  });

  test("an unknown key stays on the entry page with the reason and is not remembered", async () => {
    mocks.fetchPublicLogs.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      size: 50,
      stats: { total: 0, success_rate: 0, total_tokens: 0, total_cost: 0 },
      filters: { api_key_ids: [], api_key_id_names: {}, models: [], channels: [], statuses: [] },
    });
    mocks.fetchPublicUsageSummary.mockResolvedValue({ found: false });
    renderPage();
    await userEvent.type(keyInput(), "sk-typo");
    await userEvent.click(screen.getByTestId("apikey-usage-submit"));

    expect(await screen.findByRole("alert")).toHaveTextContent(i18n.t("portal_desk.entry.key_not_found"));
    expect(screen.getByTestId("apikey-usage-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("portal-ledger")).not.toBeInTheDocument();
    expect(window.localStorage.getItem("apiKeyUsage.lastApiKey.v1")).toBeNull();
  });

  test("a disabled key still shows its history, and says that it is off", async () => {
    mocks.fetchPublicUsageSummary.mockResolvedValue({ found: false });
    window.localStorage.setItem("apiKeyUsage.lastApiKey.v1", JSON.stringify({ apiKey: "sk-off" }));
    renderPage();
    expect(await screen.findByText(i18n.t("portal_desk.key_disabled"))).toBeInTheDocument();
    expect(screen.getByTestId("portal-ledger")).toHaveTextContent("gpt-test");
  });

  test("shows the published service state and the operator's notice next to the balance", async () => {
    mocks.fetchServiceStatus.mockResolvedValue({
      enabled: true,
      pools: true,
      notice: "今晚 23:00 维护 10 分钟",
      state: "degraded",
      vendors: [
        {
          id: "codex",
          state: "degraded",
          window_minutes: 15,
          success_rate: 91,
          hours: [],
          pools: [{ window_key: "5h", window_seconds: 18_000, remaining_percent: 42 }],
        },
      ],
    });
    window.localStorage.setItem("apiKeyUsage.lastApiKey.v1", JSON.stringify({ apiKey: "sk-demo" }));
    renderPage();
    expect(await screen.findByTestId("portal-service-notice")).toHaveTextContent("今晚 23:00 维护 10 分钟");
    expect(screen.getByTestId("portal-service-status")).toHaveTextContent("42%");
  });

  test("the announcements for this key replace the single notice of an older backend", async () => {
    mocks.fetchServiceStatus.mockResolvedValue({ enabled: false, pools: false, notice: "Old notice" });
    const item = { published_at: "2026-12-29T01:00:00Z", revision: "2026-12-29T01:00:00Z" };
    mocks.fetchAnnouncements.mockResolvedValue([
      { ...item, id: "1", title: "Maintenance", body: "From 23:00", level: "important" },
      { ...item, id: "2", body: "For this key only", level: "normal" },
    ]);
    window.localStorage.setItem("apiKeyUsage.lastApiKey.v1", JSON.stringify({ apiKey: "sk-demo" }));
    renderPage();
    const letters = await screen.findAllByTestId("portal-service-notice");
    expect(letters.map((letter) => letter.querySelector("p")!.textContent)).toEqual([
      "Maintenance\nFrom 23:00",
      "For this key only",
    ]);
    expect(mocks.fetchAnnouncements).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: "sk-demo", portalAccount: false }),
    );
  });

  test("restores the last API key from localStorage", async () => {
    window.localStorage.setItem(
      "apiKeyUsage.lastApiKey.v1",
      JSON.stringify({ apiKey: "sk-restored", name: "restored-name" }),
    );

    renderPage();

    await waitFor(() => {
      expect(mocks.fetchPublicLogs).toHaveBeenCalled();
    });
    expect(mocks.fetchPublicLogs.mock.calls[0][0]).toMatchObject({
      apiKey: "sk-restored",
      page: 1,
    });
    expect(await screen.findByTestId("portal-ledger")).toBeInTheDocument();
    expect(screen.getByTestId("apikey-usage-key-menu")).toHaveTextContent("张军宝");
    expect(screen.queryByTestId("apikey-usage-empty")).not.toBeInTheDocument();
  });

  test("shows when the subscription ends, the billing tab, plans, and payment history for a bound key", async () => {
    const expiresIso = new Date(Date.now() + 34 * 24 * 3600 * 1000).toISOString();
    mocks.apiKeyBillingApi.overview.mockResolvedValue({
      enabled: true,
      has_billing_info: true,
      currency: "CNY",
      channels: ["wechat"],
      orders_count: 1,
      target: {
        binding_id: "bind-1",
        target_kind: "api_key",
        target_id: "key-1",
        label: "曹俊涛",
        key_masked: "sk-b****78o1",
        expires_at: expiresIso,
        lifetime_limit_usd: 0,
        lifetime_used_usd: 100,
        note: "续费自动顺延",
        plans: [
          {
            id: "plan-1",
            name: "codex 套餐1",
            description: "包月续费",
            kind: "subscription",
            price_cents: 20400,
            duration_days: 30,
            quota_amount_usd: 0,
            quota_requests: 0,
            quota_tokens: 0,
            rate_usd_per_cny: 0,
            min_amount_cents: 0,
            max_amount_cents: 0,
            badge: "推荐",
          },
        ],
      },
    });
    mocks.apiKeyBillingApi.listOrders.mockResolvedValue({
      items: [
        {
          id: "ord-hist",
          order_no: "ORD20261026120000MANUAL01",
          tenant_id: "t1",
          binding_id: "bind-1",
          target_kind: "api_key",
          target_id: "key-1",
          target_label: "曹俊涛",
          end_user_id: "u1",
          plan_id: "plan-1",
          plan_name: "codex 套餐1",
          plan_kind: "subscription",
          plan_snapshot: {
            id: "plan-1",
            tenant_id: "t1",
            name: "codex 套餐1",
            description: "",
            kind: "subscription",
            price_cents: 20400,
            duration_days: 30,
            quota_amount_usd: 0,
            quota_requests: 0,
            quota_tokens: 0,
            rate_usd_per_cny: 0,
            min_amount_cents: 0,
            max_amount_cents: 0,
            permission_profile_id: "",
            badge: "",
            sort_order: 0,
            enabled: true,
            created_at: "",
            updated_at: "",
          },
          provider: "manual",
          pay_channel: "manual",
          amount_cents: 40000,
          currency: "CNY",
          status: "fulfilled",
          fulfillment_summary: "历史线下收款补录（2个月）",
          source: "admin_manual",
          expires_at: "2026-10-26T04:00:00Z",
          paid_at: "2026-10-26T04:00:00Z",
          created_at: "2026-10-26T04:00:00Z",
          updated_at: "2026-10-26T04:00:00Z",
        },
      ],
      total: 1,
      page: 1,
      size: 30,
      summary: {
        today_amount_cents: 0,
        month_amount_cents: 0,
        total_amount_cents: 40000,
        paid_count: 1,
        pending_count: 0,
        failed_count: 0,
      },
    });
    mocks.apiKeyBillingApi.createOrder.mockResolvedValue({
      id: "ord-new",
      order_no: "ORD202611229999",
      tenant_id: "t1",
      binding_id: "bind-1",
      target_kind: "api_key",
      target_id: "key-1",
      target_label: "曹俊涛",
      end_user_id: "u1",
      plan_id: "plan-1",
      plan_name: "codex 套餐1",
      plan_kind: "subscription",
      plan_snapshot: {} as never,
      provider: "xunhupay",
      pay_channel: "wechat",
      amount_cents: 20400,
      currency: "CNY",
      status: "pending",
      qrcode_url: "https://api.xunhupay.com/qr.png",
      pay_url: "https://api.xunhupay.com/pay/ORD202611229999",
      source: "apikey_usage",
      expires_at: new Date(Date.now() + 900_000).toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    window.localStorage.setItem(
      "apiKeyUsage.lastApiKey.v1",
      JSON.stringify({ apiKey: "sk-bound-key", name: "曹俊涛" }),
    );
    renderPage();

    // The expiry date sits on the quota deck, with the way to renew right next to it.
    expect(await screen.findByTestId("portal-expiry")).toHaveTextContent(/34 天/);
    const nav = screen.getByTestId("portal-nav");
    expect(within(nav).getAllByRole("tab").map((el) => el.textContent)).toEqual(["用量", "可用模型", "充值续费"]);

    await userEvent.click(screen.getByTestId("apikey-usage-renew"));
    expect(await screen.findByText("codex 套餐1")).toBeInTheDocument();
    expect(await screen.findByText("ORD20261026120000MANUAL01")).toBeInTheDocument();
    expect(screen.getByText("¥400.00")).toBeInTheDocument();

    // Create a live checkout order and verify QR modal pops up.
    await userEvent.click(screen.getByRole("button", { name: /立即支付 ¥204\.00/ }));
    await waitFor(() => {
      expect(mocks.apiKeyBillingApi.createOrder).toHaveBeenCalledWith("sk-bound-key", {
        plan_id: "plan-1",
        pay_channel: "wechat",
      });
    });
    expect(await screen.findByText("扫码完成支付")).toBeInTheDocument();
  });

  test("keeps itself fresh without a spinner, and keeps the last data when a background read fails", async () => {
    window.localStorage.setItem("apiKeyUsage.lastApiKey.v1", JSON.stringify({ apiKey: "sk-demo" }));
    renderPage();
    const ledger = await screen.findByTestId("portal-ledger");
    await waitFor(() => expect(ledger).toHaveTextContent("gpt-test"));
    await waitFor(() => expect(screen.getByTestId("portal-quota")).toHaveTextContent("8.75"));

    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start + 30_000);
    const comeBack = async () => {
      const before = mocks.fetchPublicLogs.mock.calls.length;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await waitFor(() => expect(mocks.fetchPublicLogs.mock.calls.length).toBe(before + 1));
    };
    try {
      mocks.fetchPublicUsageSummary.mockRejectedValue(new Error("offline"));
      mocks.fetchPublicChartData.mockRejectedValue(new Error("offline"));
      mocks.fetchPublicLogs.mockRejectedValueOnce(new Error("offline"));
      await comeBack();
      expect(screen.getByTestId("portal-ledger")).toHaveTextContent("gpt-test");
      expect(screen.getByTestId("portal-quota")).toHaveTextContent("8.75");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      clock.mockReturnValue(start + 60_000);
      mocks.fetchPublicUsageSummary.mockResolvedValue({
        found: true,
        limits: { "daily-spending-limit": 10, "daily-spending-used": 4.25 },
        "quota-scopes": [],
      });
      await comeBack();
      await waitFor(() => expect(screen.getByTestId("portal-quota")).toHaveTextContent("5.75"));
    } finally {
      clock.mockRestore();
    }
  });
});
