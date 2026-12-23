import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ProxiesPage } from "../ProxiesPage";
import { ThemeProvider } from "@code-proxy/ui";
import { ToastProvider } from "@code-proxy/ui";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiPost: vi.fn(),
  egressStatus: vi.fn(),
}));

const proxyCheckCacheKeyV1 = "proxiesPage.checkState.v1";

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    apiClient: {
      get: mocks.apiGet,
      put: mocks.apiPut,
      patch: mocks.apiPatch,
      post: mocks.apiPost,
    },
  };
});

vi.mock("@code-proxy/api-client/endpoints/proxies", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client/endpoints/proxies")>();
  return {
    ...mod,
    proxiesApi: {
      list: async () => {
        const payload = await mocks.apiGet("/proxy-pool");
        const items = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
            ? payload.items
            : [];
        return items.map(mod.normalizeProxyEntry).filter(Boolean);
      },
      listWithSharing: async () => mod.normalizeProxyPoolListing(await mocks.apiGet("/proxy-pool")),
      egressStatus: () => mocks.egressStatus(),
      saveAll: (entries: unknown[]) => mocks.apiPut("/proxy-pool", { items: entries }),
      update: (id: string, entry: unknown) => mocks.apiPatch(`/proxy-pool/${id}`, entry),
      check: async (request: { id?: string; url?: string; testUrl?: string }) =>
        mod.normalizeProxyCheckResult(
          await mocks.apiPost(
            "/proxy-pool/check",
            {
              ...(request.id ? { id: request.id } : {}),
              ...(request.url ? { url: request.url } : {}),
              ...(request.testUrl ? { test_url: request.testUrl } : {}),
            },
            { timeoutMs: 12000 },
          ),
        ),
    },
  };
});

function renderPage() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <ProxiesPage />
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe("ProxiesPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    window.sessionStorage.clear();
    mocks.apiGet.mockReset();
    mocks.apiPut.mockReset();
    mocks.apiPatch.mockReset();
    mocks.apiPost.mockReset();
    mocks.egressStatus.mockReset();
    // Older backends have no egress endpoint; the page must look as it did before.
    mocks.egressStatus.mockResolvedValue({ supported: false, enabled: false, items: [] });
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "hk",
          name: "HK Proxy",
          url: "socks5://user:pass@127.0.0.1:1080",
          masked_url: "socks5://127.0.0.1:1080",
          enabled: true,
          description: "Codex egress",
        },
      ],
    });
    mocks.apiPut.mockResolvedValue({ status: "ok" });
    mocks.apiPatch.mockResolvedValue({ status: "ok" });
    mocks.apiPost.mockResolvedValue({ ok: true, status_code: 204, latency_ms: 31 });
  });

  test("loads proxy entries with protocol, IP, remark, and no proxy URL", async () => {
    renderPage();

    expect(await screen.findByRole("table", { name: /proxy pool table/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /name/i })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /proxy url/i })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /protocol.*ip/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /server latency/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /remark/i })).toBeInTheDocument();

    expect(await screen.findByText("HK Proxy")).toBeInTheDocument();
    expect(screen.getByText("SOCKS5")).toBeInTheDocument();
    expect(screen.getByText("127.0.0.1:1080")).toBeInTheDocument();
    expect(screen.queryByText("socks5://127.0.0.1:1080")).not.toBeInTheDocument();
    expect(screen.queryByText("socks5://user:pass@127.0.0.1:1080")).not.toBeInTheDocument();
    expect(screen.getByText("Codex egress")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /check hk proxy/i })).toBeInTheDocument();
  });

  test("checks all proxy entries after loading the page", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "hk",
          name: "HK Proxy",
          url: "socks5://user:pass@127.0.0.1:1080",
          enabled: true,
        },
        {
          id: "us",
          name: "US Proxy",
          url: "http://127.0.0.1:7890",
          enabled: true,
        },
      ],
    });

    renderPage();

    await screen.findByText("HK Proxy");
    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledTimes(2));
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/proxy-pool/check",
      { id: "hk" },
      expect.objectContaining({ timeoutMs: 12000 }),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/proxy-pool/check",
      { id: "us" },
      expect.objectContaining({ timeoutMs: 12000 }),
    );
  });

  test("keeps the previous check result visible while refreshing checks", async () => {
    let resolveNextCheck: ((value: unknown) => void) | undefined;
    mocks.apiPost
      .mockResolvedValueOnce({ ok: true, status_code: 204, latency_ms: 31 })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveNextCheck = resolve;
          }),
      );

    renderPage();

    expect(await screen.findByText(/31 ms/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^refresh$/i }));

    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/31 ms/i)).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();

    resolveNextCheck?.({ ok: true, status_code: 204, latency_ms: 44 });

    expect(await screen.findByText(/44 ms/i)).toBeInTheDocument();
  });

  test("spins the row refresh icon while a proxy check is in progress", async () => {
    let resolveNextCheck: ((value: unknown) => void) | undefined;
    mocks.apiPost
      .mockResolvedValueOnce({ ok: true, status_code: 204, latency_ms: 31 })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveNextCheck = resolve;
          }),
      );

    renderPage();

    expect(await screen.findByText(/31 ms/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^refresh$/i }));

    await waitFor(() => {
      const button = screen.getByRole("button", { name: /check hk proxy/i });
      expect(button.querySelector("svg")).toHaveClass("animate-spin");
    });

    resolveNextCheck?.({ ok: true, status_code: 204, latency_ms: 44 });

    expect(await screen.findByText(/44 ms/i)).toBeInTheDocument();
  });

  test("renders cached check results on page entry while refreshing them in the background", async () => {
    let resolveNextCheck: ((value: unknown) => void) | undefined;
    // Legacy v1 unscoped shape migrates into the default tenant bucket only.
    window.sessionStorage.setItem(
      proxyCheckCacheKeyV1,
      JSON.stringify({
        hk: { ok: true, statusCode: 204, latencyMs: 31 },
      }),
    );
    mocks.apiPost.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNextCheck = resolve;
        }),
    );

    renderPage();

    expect(await screen.findByText(/31 ms/i)).toBeInTheDocument();
    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();

    resolveNextCheck?.({ ok: true, status_code: 204, latency_ms: 44 });

    expect(await screen.findByText(/44 ms/i)).toBeInTheDocument();
  });

  test("keeps the proxy table chrome minimal when empty", async () => {
    mocks.apiGet.mockResolvedValue({ items: [] });

    renderPage();

    const table = await screen.findByRole("table", { name: /proxy pool table/i });
    expect(table).toBeInTheDocument();
    // 外壳内容区就是页面面板：表格自己的圆角外框是这一页唯一的一层卡片，外面不再套卡片。
    const frame = table.closest(".sn-tbl-wrap");
    expect(frame).toBeInTheDocument();
    expect(frame).not.toHaveClass("sn-plain");
    expect(frame?.parentElement?.closest("section.border-sn-line")).toBeNull();
    expect(screen.queryByText("Proxy Pool")).not.toBeInTheDocument();
    expect(screen.queryByText(/Manage proxy entries in a compact table/i)).not.toBeInTheDocument();
    expect(screen.getByText("No proxies yet")).toBeInTheDocument();
    expect(screen.queryByText(/Add HTTP, HTTPS, or SOCKS5 proxies/i)).not.toBeInTheDocument();
  });

  test("adds a proxy and persists through the proxy pool API", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /new proxy/i }));
    const dialog = await screen.findByRole("dialog", { name: /new proxy/i });

    await userEvent.type(within(dialog).getByLabelText(/^name/i), "US Proxy");
    // 把整串地址粘进「主机」框，会自动拆成协议 / 主机 / 端口。
    await userEvent.click(within(dialog).getByLabelText("Host"));
    await userEvent.paste("http://127.0.0.1:7890");
    expect(within(dialog).getByRole("radio", { name: "HTTP" })).toHaveAttribute("aria-checked", "true");
    expect(within(dialog).getByLabelText("Port")).toHaveValue("7890");
    await userEvent.type(within(dialog).getByLabelText(/remark/i), "OpenAI egress");
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        "/proxy-pool",
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({
              name: "US Proxy",
              url: "http://127.0.0.1:7890",
              description: "OpenAI egress",
              enabled: true,
            }),
          ]),
        }),
      );
    });
  });

  test("creates CJK-named proxies without colliding on id=ip", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "ip",
          name: "住宅 ip",
          url: "socks5://user:pass@69.17.3.25:1080",
          enabled: true,
        },
      ],
    });

    renderPage();
    await screen.findByText("住宅 ip");

    await userEvent.click(await screen.findByRole("button", { name: /new proxy/i }));
    const dialog = await screen.findByRole("dialog", { name: /new proxy/i });
    await userEvent.type(within(dialog).getByLabelText(/^name/i), "洛杉矶 ip");
    await userEvent.click(within(dialog).getByLabelText("Host"));
    await userEvent.paste("socks5://user:pass@1.2.3.4:1080");
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalled();
    });
    const putBody = mocks.apiPut.mock.calls.at(-1)?.[1] as {
      items: Array<{ id: string; name: string }>;
    };
    const ids = putBody.items.map((item) => item.id);
    expect(ids).toContain("ip");
    expect(ids.filter((id) => id === "ip")).toHaveLength(1);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  test("deletes a proxy only after confirmation", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /delete hk proxy/i }));

    const dialog = await screen.findByRole("dialog", { name: /delete proxy/i });
    expect(within(dialog).getByText(/HK Proxy/)).toBeInTheDocument();
    expect(mocks.apiPut).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith("/proxy-pool", { items: [] });
    });
  });

  test("edits an existing proxy through the single-item patch API without appending a new row", async () => {
    mocks.apiGet
      .mockResolvedValueOnce({
        items: [
          {
            id: "hk",
            name: "HK Proxy",
            url: "socks5://user:pass@127.0.0.1:1080",
            masked_url: "socks5://127.0.0.1:1080",
            enabled: true,
            description: "Codex egress",
          },
        ],
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "hk",
            name: "Updated HK Proxy",
            url: "http://127.0.0.1:7891",
            masked_url: "http://127.0.0.1:7891",
            enabled: false,
            description: "Rotated egress",
          },
        ],
      });

    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /edit hk proxy/i }));
    const dialog = await screen.findByRole("dialog", { name: /edit proxy/i });

    const nameInput = within(dialog).getByLabelText(/^name/i);
    const remarkInput = within(dialog).getByLabelText(/remark/i);

    // 编辑时把原地址拆成各项回填。
    expect(within(dialog).getByRole("radio", { name: "SOCKS5" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(dialog).getByLabelText("Host")).toHaveValue("127.0.0.1");
    expect(within(dialog).getByLabelText(/^username/i)).toHaveValue("user");

    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Updated HK Proxy");
    await userEvent.click(within(dialog).getByRole("button", { name: /paste full address/i }));
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /paste proxy address/i }),
      "http://127.0.0.1:7891{Enter}",
    );
    await userEvent.clear(remarkInput);
    await userEvent.type(remarkInput, "Rotated egress");
    await userEvent.click(within(dialog).getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.apiPatch).toHaveBeenCalledWith("/proxy-pool/hk", {
        name: "Updated HK Proxy",
        url: "http://127.0.0.1:7891",
        enabled: true,
        description: "Rotated egress",
      });
    });
    expect(mocks.apiPut).not.toHaveBeenCalled();
    expect(await screen.findByText("Updated HK Proxy")).toBeInTheDocument();
    expect(screen.queryByText("HK Proxy")).not.toBeInTheDocument();
  });

  test("validates the structured address before saving", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /new proxy/i }));
    const dialog = await screen.findByRole("dialog", { name: /new proxy/i });

    // 什么都没填就保存：名称与主机就地报错，焦点落到第一处，不发请求。
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));
    expect(await within(dialog).findAllByText("Required")).toHaveLength(2);
    // 焦点在错误渲染出来的下一帧才移动。
    await waitFor(() => expect(within(dialog).getByLabelText(/^name/i)).toHaveFocus());
    expect(mocks.apiPut).not.toHaveBeenCalled();

    await userEvent.type(within(dialog).getByLabelText(/^name/i), "Tokyo");
    await userEvent.type(within(dialog).getByLabelText("Host"), "198.51.100.9");
    await userEvent.type(within(dialog).getByLabelText(/^password/i), "p@ss:word/1");
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));
    // SOCKS5/SOCKS5H 必须有端口；有密码就得有用户名。
    expect(within(dialog).getByText("Port is required for SOCKS5 / SOCKS5H proxies")).toBeInTheDocument();
    expect(within(dialog).getByText("A password needs a username too")).toBeInTheDocument();
    expect(mocks.apiPut).not.toHaveBeenCalled();

    await userEvent.type(within(dialog).getByLabelText("Port"), "1080");
    await userEvent.type(within(dialog).getByLabelText(/^username/i), "me@corp");
    await userEvent.click(within(dialog).getByRole("button", { name: /^create$/i }));

    await waitFor(() => expect(mocks.apiPut).toHaveBeenCalled());
    const putBody = mocks.apiPut.mock.calls.at(-1)?.[1] as { items: Array<{ url: string }> };
    // 账号密码里的 @ : / 自动编码，后端 url.Parse 会原样解码回来。
    expect(putBody.items.at(-1)?.url).toBe("socks5://me%40corp:p%40ss%3Aword%2F1@198.51.100.9:1080");
  });

  test("an address with an unsupported protocol is not split into the fields", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /new proxy/i }));
    const dialog = await screen.findByRole("dialog", { name: /new proxy/i });
    await userEvent.click(within(dialog).getByRole("button", { name: /paste full address/i }));
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /paste proxy address/i }),
      "ftp://203.0.113.7:21{Enter}",
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/only http \/ https \/ socks5 \/ socks5h/i);
    expect(within(dialog).getByLabelText("Host")).toHaveValue("");
  });

  test("a pasted address with an invalid port shows the exact port validation error", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /new proxy/i }));
    const dialog = await screen.findByRole("dialog", { name: /new proxy/i });
    await userEvent.click(within(dialog).getByRole("button", { name: /paste full address/i }));
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /paste proxy address/i }),
      "socks5://203.0.113.7:99999{Enter}",
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/1 and 65535/i);
  });

  test("checks a proxy and renders the last check result", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /check hk proxy/i }));

    const latency = await screen.findByText(/^31 ms$/i);
    expect(latency).toBeInTheDocument();
    expect(latency.closest("[data-latency-tone]")).toHaveAttribute("data-latency-tone", "fast");
    expect(screen.queryByText(/204/)).not.toBeInTheDocument();
    await userEvent.hover(latency);
    const tooltip = (await screen.findAllByRole("tooltip")).find((node) =>
      /http status:\s*204/i.test(node.textContent ?? ""),
    );
    expect(tooltip).toBeDefined();
    expect(tooltip).toHaveTextContent(/reachable/i);
    expect(tooltip).toHaveTextContent(/http status:\s*204/i);
    expect(tooltip).toHaveTextContent(/current deployed server/i);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/proxy-pool/check",
      { id: "hk" },
      expect.objectContaining({ timeoutMs: 12000 }),
    );
  });

  test("uses a different latency tone for slow health checks", async () => {
    mocks.apiPost.mockResolvedValue({ ok: true, latency_ms: 1800 });

    renderPage();

    const latency = await screen.findByText(/1800 ms/i);

    expect(latency.closest("[data-latency-tone]")).toHaveAttribute("data-latency-tone", "slow");
  });

  test("renders failed proxy checks with the backend message", async () => {
    mocks.apiPost.mockResolvedValue({
      ok: false,
      status_code: 0,
      latency_ms: 12001,
      message: "proxy dial timeout",
    });

    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /check hk proxy/i }));

    const failedBadge = await screen.findByText(/proxy timeout/i);
    expect(failedBadge).toBeInTheDocument();
    expect(failedBadge.closest("[data-error-code]")).toHaveAttribute("data-error-code", "proxy_timeout");
    expect(screen.queryByText(/proxy dial timeout/i)).not.toBeInTheDocument();
    await userEvent.hover(failedBadge);
    const tooltip = (await screen.findAllByRole("tooltip")).find((node) =>
      /proxy dial timeout/i.test(node.textContent ?? ""),
    );
    expect(tooltip).toBeDefined();
    expect(tooltip).toHaveTextContent(/proxy dial timeout/i);
    expect(tooltip).toHaveTextContent(/latency:\s*12001 ms/i);
  });

  test("renders proxy authentication failures with actionable badge and sanitized details", async () => {
    mocks.apiPost.mockResolvedValue({
      ok: false,
      code: "proxy_auth_failed",
      status_code: 407,
      latency_ms: 42,
      error_summary: "Egress proxy rejected credentials",
      error_detail: "socks5://alice:topsecret@203.0.113.7:1080: username/password authentication failed",
      message: "Egress proxy rejected credentials",
    });

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /check hk proxy/i }));

    const failedBadge = await screen.findByText(/proxy auth failed/i);
    expect(failedBadge.closest("[data-error-code]")).toHaveAttribute("data-error-code", "proxy_auth_failed");
    await userEvent.hover(failedBadge);
    const tooltip = (await screen.findAllByRole("tooltip")).find((node) =>
      /username\/password authentication failed/i.test(node.textContent ?? ""),
    );
    expect(tooltip).toBeDefined();
    expect(tooltip?.textContent ?? "").not.toContain("topsecret");
  });
  describe("egress breaker", () => {
    const withTwoProxies = () =>
      mocks.apiGet.mockResolvedValue({
        items: [
          { id: "hk", name: "HK Proxy", url: "socks5://u:p@127.0.0.1:1080", enabled: true },
          { id: "sg", name: "SG Proxy", url: "socks5://u:p@127.0.0.2:1080", enabled: true },
          { id: "us", name: "US Proxy", url: "socks5://u:p@127.0.0.3:1080", enabled: false },
        ],
      });

    test("shows which proxies the breaker refuses requests through", async () => {
      withTwoProxies();
      mocks.egressStatus.mockResolvedValue({
        supported: true,
        enabled: true,
        items: [
          {
            id: "hk",
            shared: false,
            fault: "auth_rejected",
            since: "2026-11-11T08:17:00Z",
            nextProbeAt: new Date(Date.now() + 60_000).toISOString(),
            probing: false,
            refused: 12,
            failedProbes: 2,
          },
          // The same ID on a platform proxy belongs to the shared table, not this one.
          { id: "sg", shared: true, fault: "unreachable", since: "", nextProbeAt: "", probing: false, refused: 0, failedProbes: 0 },
        ],
      });
      renderPage();

      expect(await screen.findByRole("columnheader", { name: /^egress$/i })).toBeInTheDocument();
      const hkRow = (await screen.findByText("HK Proxy")).closest("tr") as HTMLElement;
      expect(within(hkRow).getByTestId("proxy-egress-open")).toHaveTextContent("Tripped · login rejected");
      expect(within(hkRow).getByText(/next probe/i)).toBeInTheDocument();
      const sgRow = screen.getByText("SG Proxy").closest("tr") as HTMLElement;
      expect(within(sgRow).getByText("Working")).toBeInTheDocument();
      // A switched-off proxy carries no traffic: no state either way.
      const usRow = screen.getByText("US Proxy").closest("tr") as HTMLElement;
      expect(within(usRow).queryByText("Working")).not.toBeInTheDocument();
    });

    test("the column sits next to the latency column even when the state comes in late", async () => {
      withTwoProxies();
      let answer: (value: unknown) => void = () => {};
      mocks.egressStatus.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      renderPage();

      expect(await screen.findByText("HK Proxy")).toBeInTheDocument();
      answer({ supported: true, enabled: true, items: [] });
      await screen.findAllByText("Working");
      const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent ?? "");
      const latency = headers.findIndex((text) => /server latency/i.test(text));
      expect(latency).toBeGreaterThan(-1);
      expect(headers[latency + 1]).toMatch(/egress/i);
    });

    test("an outage nobody probed yet says the next request will", async () => {
      withTwoProxies();
      mocks.egressStatus.mockResolvedValue({
        supported: true,
        enabled: true,
        items: [
          {
            id: "sg",
            shared: false,
            fault: "unreachable",
            since: "2026-11-11T08:17:00Z",
            nextProbeAt: "2026-11-11T08:17:15Z",
            probing: false,
            refused: 3,
            failedProbes: 0,
          },
        ],
      });
      renderPage();

      const sgRow = (await screen.findByText("SG Proxy")).closest("tr") as HTMLElement;
      expect(await within(sgRow).findByText(/the next request probes it/i)).toBeInTheDocument();
      expect(within(sgRow).getByTestId("proxy-egress-open")).toHaveTextContent("Tripped · unreachable");
    });

    test("hides the column on a backend without the breaker endpoint", async () => {
      withTwoProxies();
      renderPage();

      expect(await screen.findByText("HK Proxy")).toBeInTheDocument();
      await waitFor(() => expect(mocks.egressStatus).toHaveBeenCalled());
      // The column holds its place until the backend answers, then goes.
      await waitFor(() =>
        expect(screen.queryByRole("columnheader", { name: /^egress$/i })).not.toBeInTheDocument(),
      );
      expect(screen.queryByText("Working")).not.toBeInTheDocument();
    });

    test("says so when the breaker is switched off on the node", async () => {
      withTwoProxies();
      mocks.egressStatus.mockResolvedValue({ supported: true, enabled: false, items: [] });
      renderPage();

      expect(await screen.findByText(/CLIRELAY_EGRESS_BREAKER=off/)).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.queryByRole("columnheader", { name: /^egress$/i })).not.toBeInTheDocument(),
      );
    });

    test("the refresh button also refreshes the breaker state", async () => {
      withTwoProxies();
      mocks.egressStatus.mockResolvedValue({ supported: true, enabled: true, items: [] });
      renderPage();

      expect(await screen.findByRole("columnheader", { name: /^egress$/i })).toBeInTheDocument();
      const before = mocks.egressStatus.mock.calls.length;
      await userEvent.click(screen.getByRole("button", { name: /refresh/i }));
      await waitFor(() => expect(mocks.egressStatus.mock.calls.length).toBe(before + 1));
    });
  });
});
