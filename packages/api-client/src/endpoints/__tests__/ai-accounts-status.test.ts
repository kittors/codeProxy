import { beforeEach, describe, expect, test, vi } from "vitest";

const getMock = vi.fn();
const postMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: {
    get: getMock,
    post: postMock,
  },
}));

describe("aiAccountsStatusApi (authoritative contract)", () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
  });

  test("GET /ai-accounts/status normalizes items[]", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      items: [
        {
          auth_subject_id: "sub-1",
          auth_index: "auth-1",
          provider: "codex",
          refresh_state: "idle",
          health_status: "ok",
          plan_type: "plus",
          status_scope: "shared_subject",
          subject_scope: "shared",
          share_eligible: true,
          subject_seed_kind: "account_id",
          current_tenant_binding_count: 2,
          subscription_started_at: "2026-07-01T00:00:00Z",
          subscription_expires_at: "2026-08-01T00:00:00Z",
          subscription_source: "signed_claims",
          quotas: [
            {
              quota_key: "code_5h",
              quota_label: "m_quota.code_5h",
              percent: 42,
              reset_at: "2026-07-16T05:00:00Z",
              value: "42%",
              meta: "extra",
            },
          ],
          usage: {
            auth_subject_id: "sub-1",
            request_total: 120,
            success_total: 108,
            failure_total: 12,
            cost_total: 4.2,
            success_rate: 0.9,
            projected_since: "2026-06-01T00:00:00Z",
            history_complete: false,
            request_total_30d: 100,
            success_total_30d: 90,
            failure_total_30d: 10,
            cycle_request_total: 9,
            cycle_cost_total: 1.2,
            cycle_total_tokens: 123456,
            weekly_quota_used_percent: 11,
            cycle_known: true,
          },
          reset_credit_count: 2,
          reset_credit_expirations: ["2026-08-01T00:00:00Z"],
          upstream_checked_at: "2026-07-16T01:00:00Z",
          usage_updated_at: "2026-07-16T01:05:00Z",
          version: 3,
          updated_at: "2026-07-16T01:06:00Z",
        },
      ],
    });

    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(getMock).toHaveBeenCalledWith("/ai-accounts/status", { signal: undefined });
    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]?.auth_subject_id).toBe("sub-1");
    expect(snapshot.items[0]?.quotas[0]?.quota_key).toBe("code_5h");
    expect(snapshot.items[0]?.quotas[0]?.value).toBe("42%");
    expect(snapshot.items[0]?.usage?.request_total_30d).toBe(100);
    expect(snapshot.items[0]?.usage?.request_total).toBe(120);
    expect(snapshot.items[0]?.usage?.success_rate).toBe(0.9);
    expect(snapshot.items[0]?.usage?.history_complete).toBe(false);
    expect(snapshot.items[0]?.usage?.cycle_total_tokens).toBe(123456);
    expect(snapshot.items[0]?.subject_scope).toBe("shared");
    expect(snapshot.items[0]?.current_tenant_binding_count).toBe(2);
    expect(snapshot.items[0]?.subscription_source).toBe("signed_claims");
    expect(snapshot.items[0]?.reset_credit_count).toBe(2);
  });

  test("normalizes camelCase cycle tokens and preserves missing versus zero", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      items: [
        { auth_index: "auth-zero", quotas: [], usage: { cycleTotalTokens: 0 } },
        { auth_index: "auth-missing", quotas: [], usage: {} },
      ],
    });

    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.items[0]?.usage?.cycle_total_tokens).toBe(0);
    expect(snapshot.items[1]?.usage?.cycle_total_tokens).toBeNull();
  });

  // This allow-list is the runtime contract. A field the DTO type declares but
  // that normalizeQuotaItem/normalizeLatestStatus never copies reaches the UI as
  // undefined — which is how quota observation timestamps were silently dropped
  // while every downstream test kept passing on mocked getStatus results.
  test("carries quota observation timestamps through normalization", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      items: [
        {
          auth_index: "auth-1",
          quota_observed_at: "2026-08-07T23:47:21.299320202Z",
          quotas: [
            {
              quota_key: "code_week",
              percent: 13,
              observed_at: "2026-08-07T23:47:21.299320202Z",
            },
          ],
        },
      ],
    });

    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.items[0]?.quota_observed_at).toBe("2026-08-07T23:47:21.299320202Z");
    expect(snapshot.items[0]?.quotas[0]?.observed_at).toBe("2026-08-07T23:47:21.299320202Z");
  });

  test("accepts camelCase observation timestamps", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      items: [
        {
          auth_index: "auth-1",
          quotaObservedAt: "2026-08-07T10:00:00Z",
          quotas: [{ quota_key: "code_week", percent: 5, observedAt: "2026-08-07T10:00:00Z" }],
        },
      ],
    });

    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.items[0]?.quota_observed_at).toBe("2026-08-07T10:00:00Z");
    expect(snapshot.items[0]?.quotas[0]?.observed_at).toBe("2026-08-07T10:00:00Z");
  });

  test("leaves observation timestamps null when the backend omits them", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      items: [{ auth_index: "auth-1", quotas: [{ quota_key: "code_week", percent: 5 }] }],
    });

    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.items[0]?.quota_observed_at).toBeNull();
    expect(snapshot.items[0]?.quotas[0]?.observed_at).toBeNull();
  });

  // CliRelay#1103: each window may carry what the proxy spent inside it. The
  // allow-list above is the contract, so the field has to be copied here or the
  // card never sees it; a zero must stay a zero and an absent one stay absent.
  test("carries window spend and the backend's capabilities through normalization", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      capabilities: { "quota-window-spend": true, unrelated: "yes" },
      items: [
        {
          auth_index: "auth-1",
          quotas: [
            { quota_key: "code_5h", percent: 60, used_cost_usd: 12.5 },
            { quota_key: "code_week", percent: 90, usedCostUsd: 0 },
            { quota_key: "review_5h", percent: 100 },
          ],
        },
      ],
    });

    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.capabilities).toEqual({ "quota-window-spend": true });
    const quotas = snapshot.items[0]?.quotas ?? [];
    expect(quotas.map((quota) => quota.used_cost_usd)).toEqual([12.5, 0, null]);
  });

  test("reports no capabilities from a backend that sends none", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({ items: [] });
    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.capabilities).toBeUndefined();
  });

  test("filters status snapshot by auth_index query params", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({ items: [] });
    await aiAccountsStatusApi.getStatus({
      authIndexes: ["a1", "a2", "a1"],
    });
    expect(getMock).toHaveBeenCalledWith(
      "/ai-accounts/status?auth_index=a1&auth_index=a2",
      { signal: undefined },
    );
  });

  test("normalizes restriction_summary string and skipped string[]", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      items: [
        {
          auth_index: "auth-1",
          restriction_summary: "quota exceeded until tomorrow",
          quotas: [],
        },
      ],
    });
    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.items[0]?.restriction_summary).toBe("quota exceeded until tomorrow");

    postMock.mockResolvedValue({
      job_id: "job-2",
      accepted: 1,
      deduplicated: 0,
      skipped: ["auth-x", "auth-y"],
    });
    const accepted = await aiAccountsStatusApi.startStatusRefresh({
      auth_indexes: ["auth-1"],
      force: false,
    });
    expect(accepted.skipped).toEqual(["auth-x", "auth-y"]);
  });

  test("rejects snapshot without items[]", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({ accounts: [] });
    await expect(aiAccountsStatusApi.getStatus()).rejects.toThrow(
      "invalid_ai_accounts_status_items",
    );
  });

  test("POST refresh + GET job results shape", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    postMock.mockResolvedValue({
      job_id: "job-1",
      accepted: 2,
      deduplicated: 0,
      skipped: ["a3"],
    });
    getMock.mockResolvedValue({
      job_id: "job-1",
      tenant_id: "t1",
      state: "running",
      total: 2,
      completed: 1,
      failed: 0,
      results: [
        {
          auth_index: "a1",
          auth_subject_id: "sub-a",
          state: "success",
          result: {
            auth_index: "a1",
            auth_subject_id: "sub-a",
            quotas: [{ quota_key: "code_5h", percent: 10 }],
          },
        },
        { auth_index: "a2", state: "running" },
      ],
    });

    const accepted = await aiAccountsStatusApi.startStatusRefresh({
      auth_indexes: ["a1", "a2", "a1"],
      force: true,
    });
    expect(postMock).toHaveBeenCalledWith(
      "/ai-accounts/status-refresh",
      { auth_indexes: ["a1", "a2"], force: true },
      { signal: undefined },
    );
    expect(accepted.job_id).toBe("job-1");
    expect(accepted.skipped).toEqual(["a3"]);

    const job = await aiAccountsStatusApi.getStatusRefreshJob("job-1");
    expect(getMock).toHaveBeenCalledWith("/ai-accounts/status-refresh/job-1", {
      signal: undefined,
    });
    expect(job.results[0]?.state).toBe("success");
    expect(job.results[0]?.result?.quotas[0]?.percent).toBe(10);
  });

  test("normalizes xAI JWT bot_flagged and bot_flag_source fields", async () => {
    const { aiAccountsStatusApi } = await import("../ai-accounts-status");
    getMock.mockResolvedValue({
      capabilities: { "xai-bot-flag": true },
      items: [
        {
          auth_index: "xai-1",
          provider: "xai",
          bot_flagged: true,
          bot_flag_source: 2,
          quotas: [],
        },
      ],
    });
    const snapshot = await aiAccountsStatusApi.getStatus();
    expect(snapshot.capabilities?.["xai-bot-flag"]).toBe(true);
    expect(snapshot.items[0]?.bot_flagged).toBe(true);
    expect(snapshot.items[0]?.bot_flag_source).toBe(2);
  });
});
