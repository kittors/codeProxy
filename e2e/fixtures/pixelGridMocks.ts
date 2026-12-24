import type { Page } from "@playwright/test";
import {
  PIXEL_GRID_VIEWPORT,
  authFiles,
  buildClusterStatus,
  buildMonitorOverview,
  configPayload,
  configYaml,
  dashboardSummary,
  endUsers,
  monitorInFlight,
  monitorRealtime,
  principal,
  requestLogItems,
  systemStats,
} from "./pixelGridMocksData";

export { PIXEL_GRID_VIEWPORT };

export interface PixelGridAppearanceOverrides {
  textScale?: number;
  weightShift?: number;
}

function buildStoredAppearance(uiScale: number | null, overrides?: PixelGridAppearanceOverrides) {
  const textScale = overrides?.textScale ?? 1;
  const weightShift = overrides?.weightShift ?? 0;
  const vars: Record<string, string> = {};
  if (uiScale !== null) {
    vars["--sn-pref-ui-scale"] = String(uiScale);
  }
  if (textScale !== 1) {
    vars["--sn-pref-text-scale"] = String(textScale);
  }
  if (weightShift !== 0) {
    vars["--sn-pref-weight-shift"] = String(weightShift);
  }
  return {
    version: 2,
    settings: {
      palette: "quiet",
      icons: "mono",
      bars: "semantic",
      charts: "colorful",
      accent: "ink",
      status: { success: null, warning: null, danger: null },
      controlRadius: "pill",
      barThickness: 8,
      uiScale,
      textScale,
      weightShift,
    },
    attrs: {
      palette: "quiet",
      icons: "mono",
      bars: "semantic",
    },
    vars,
  };
}

export async function setupPixelGridMocks(
  page: Page,
  uiScale: number | null,
  overrides?: PixelGridAppearanceOverrides,
): Promise<void> {
  const storedAppearance = buildStoredAppearance(uiScale, overrides);

  await page.addInitScript((appearance) => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
    localStorage.setItem("code-proxy-admin-theme", "light");
    localStorage.setItem("code-proxy-admin-appearance", JSON.stringify(appearance));
    localStorage.setItem("authFilesPage.quotaAutoRefreshMs.v1", JSON.stringify(0));
  }, storedAppearance);

  await page.routeWebSocket("**/v0/management/system-stats/ws**", (ws) => {
    ws.onMessage(() => {
      ws.send(JSON.stringify(systemStats));
    });
    ws.send(JSON.stringify(systemStats));
  });

  await page.route("**/v0/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

    if (pathname.endsWith("/auth/me")) return json({ principal });
    if (pathname.endsWith("/update/check")) return json({ has_update: false });
    if (pathname.endsWith("/system-stats")) return json(systemStats);
    if (pathname.endsWith("/dashboard-summary")) return json(dashboardSummary);
    if (pathname.endsWith("/cluster")) return json(buildClusterStatus());

    if (pathname.endsWith("/usage/monitor/overview")) {
      return json(buildMonitorOverview(url.searchParams.get("range") ?? "24h"));
    }
    if (pathname.endsWith("/usage/monitor/realtime")) return json(monitorRealtime);
    if (pathname.endsWith("/usage/monitor/in-flight")) return json(monitorInFlight);

    if (pathname.endsWith("/usage/logs")) {
      return json({
        items: requestLogItems,
        total: requestLogItems.length,
        page: 1,
        size: 50,
        capabilities: { "api-key-id-filters": true, "loop-guard": true, "request-log-clients": true },
        filters: {
          api_key_ids: ["qa-key-0", "qa-key-1", "qa-key-2"],
          api_key_id_names: { "qa-key-0": "研发密钥 0", "qa-key-1": "研发密钥 1", "qa-key-2": "研发密钥 2" },
          models: ["gpt-5.1-codex-max", "claude-sonnet-5-5-20261001"],
          channels: ["OpenAI fallback relay", "Anthropic main pool (Tokyo)"],
          statuses: ["success", "failed"],
          guard_kinds: [],
          client_names: ["claude-code", "codex-desktop", "__unknown__"],
          client_name_counts: { "claude-code": 4, "codex-desktop": 4, __unknown__: 4 },
        },
        stats: { total: requestLogItems.length, success_rate: 99.46, total_tokens: 1_840_000, total_cost: 14_791.39 },
      });
    }
    if (pathname.endsWith("/request-log-storage/store-content")) return json({ enabled: true });

    if (pathname.endsWith("/auth-files")) return json({ files: authFiles.map((item) => item.file) });
    if (pathname.endsWith("/ai-accounts/status")) return json({ items: authFiles.map((item) => item.status) });
    if (pathname.includes("/ai-accounts/status-refresh")) {
      return json({ job_id: "job-1", state: "completed", total: 0, completed: 0, failed: 0, results: [] });
    }
    if (pathname.endsWith("/usage/entity-stats")) return json({ source: [], auth_index: [] });
    if (pathname.endsWith("/usage/auth-file-trend")) return json({ points: [] });

    if (pathname.endsWith("/end-users")) return json({ items: endUsers });

    if (pathname.endsWith("/config.yaml")) {
      return route.fulfill({
        status: 200,
        contentType: "text/yaml; charset=utf-8",
        body: configYaml,
      });
    }
    if (pathname.endsWith("/config")) return json(configPayload);
    if (pathname.endsWith("/proxy-url")) return json({ "proxy-url": "" });
    if (pathname.endsWith("/codex-oauth-admission")) {
      return json({ allowed_clients: [], available_allowed_clients: [] });
    }

    return json({
      items: [],
      files: [],
      points: [],
      logs: [],
      entries: [],
      data: [],
      results: [],
      source: [],
      auth_index: [],
      total: 0,
      config: {},
    });
  });
}
