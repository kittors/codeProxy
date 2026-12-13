import { describe, expect, test } from "vitest";
import {
  applyAccountStatuses,
  isAccountStatusFresher,
  mapAccountStatusToQuotaState,
  readAccountStatusFreshness,
} from "../mapAccountStatusToUi";
import { mergeQuotaState } from "../mergeQuotaState";
import type { AiAccountLatestStatusDto } from "@code-proxy/api-client";

describe("mapAccountStatusToUi", () => {
  test("maps quota + lifetime usage + reset credits by subject/index", () => {
    const accounts: AiAccountLatestStatusDto[] = [
      {
        auth_subject_id: "sub-77",
        auth_index: "77",
        plan_type: "plus",
        health_status: "ok",
        quotas: [
          {
            quota_key: "code_5h",
            quota_label: "m_quota.code_5h",
            percent: 55,
            value: "55%",
            meta: "meta",
          },
        ],
        usage: {
          request_total: 100,
          success_total: 90,
          failure_total: 10,
          request_total_30d: 80,
          success_total_30d: 72,
          failure_total_30d: 8,
          cycle_request_total: 4,
          cycle_cost_total: 0.5,
          cycle_total_tokens: 123456,
          weekly_quota_used_percent: 12,
          cycle_known: true,
        },
        reset_credit_count: 3,
        reset_credit_expirations: ["2026-08-01T00:00:00Z"],
        upstream_checked_at: "2026-07-16T12:00:00.000Z",
      },
    ];

    const patch = applyAccountStatuses(accounts);
    expect(patch.quotaByKey["sub-77"]?.status).toBe("success");
    expect(patch.quotaByKey["77"]?.items[0]?.percent).toBe(55);
    expect(patch.quotaByKey["77"]?.items[0]?.value).toBe("55%");
    expect(patch.quotaByKey["77"]?.resetCreditCount).toBe(3);
    expect(patch.cycleByKey["77"]?.calls).toBe(4);
    expect(patch.cycleByKey["77"]?.cycleTotalTokens).toBe(123456);
    expect(patch.entityStats.auth_index[0]).toMatchObject({
      entity_name: "77",
      requests: 100,
      failed: 10,
    });
    expect(patch.planTypeByKey["sub-77"]).toBe("plus");
  });

  test("carries each window's spend, keeping zero apart from unknown", () => {
    const state = mapAccountStatusToQuotaState({
      auth_index: "x",
      health_status: "ok",
      quotas: [
        { quota_key: "code_5h", percent: 40, used_cost_usd: 12.5 },
        { quota_key: "code_week", percent: 90, used_cost_usd: 0 },
        { quota_key: "review_5h", percent: 100, used_cost_usd: null },
        { quota_key: "code_subscription_2592000", percent: 80 },
      ],
    });
    expect(state.items.map((item) => item.usedCostUsd)).toEqual([12.5, 0, undefined, undefined]);
  });

  test("error health preserves structured errorCode, errorSummary, and errorDetail", () => {
    const state = mapAccountStatusToQuotaState({
      auth_index: "x",
      health_status: "error",
      error_code: "proxy_auth_failed",
      error_summary: "出站代理 HK-01 认证失败",
      error_message: "proxy_auth_failed",
      error_detail: "socks5://***@203.0.113.1:1080: username/password authentication failed",
      quotas: [],
    });
    expect(state.status).toBe("error");
    expect(state.error).toBe("出站代理 HK-01 认证失败");
    expect(state.errorCode).toBe("proxy_auth_failed");
    expect(state.errorDetail).toContain("username/password authentication failed");
  });

  test("error health without quotas becomes error state", () => {
    const state = mapAccountStatusToQuotaState({
      auth_index: "x",
      health_status: "error",
      error_message: "upstream_timeout",
      quotas: [],
    });
    expect(state.status).toBe("error");
    expect(state.error).toBe("upstream_timeout");
  });

  test("unknown cycle does not emit a cycle snapshot that would wipe local 本周期", () => {
    const patch = applyAccountStatuses([
      {
        auth_index: "77",
        auth_subject_id: "sub-77",
        quotas: [],
        usage: {
          cycle_known: false,
          cycle_request_total: 0,
          request_total: 89,
        },
      },
    ]);
    expect(patch.cycleByKey["77"]).toBeUndefined();
    expect(patch.cycleByKey["sub-77"]).toBeUndefined();
  });

  test("partial usage totals do not emit a zero-filled success-rate shell", () => {
    const patch = applyAccountStatuses([
      {
        auth_index: "77",
        quotas: [],
        usage: {
          request_total: 200,
          cycle_known: true,
          cycle_request_total: 98,
        },
      },
    ]);

    expect(patch.cycleByKey["77"]?.calls).toBe(98);
    expect(patch.entityStats.auth_index).toEqual([]);
  });

  test("isAccountStatusFresher prefers version then time", () => {
    expect(
      isAccountStatusFresher({ version: 2, timeMs: 1 }, { version: 1, timeMs: 99 }),
    ).toBe(true);
    expect(
      isAccountStatusFresher({ version: 1, timeMs: 99 }, { version: 2, timeMs: 1 }),
    ).toBe(false);
    expect(
      isAccountStatusFresher(
        { version: null, timeMs: 200 },
        { version: null, timeMs: 100 },
      ),
    ).toBe(true);
    expect(
      isAccountStatusFresher(
        { version: null, timeMs: 100 },
        { version: null, timeMs: 200 },
      ),
    ).toBe(false);
    // Unstamped progressive/final must not be blocked by stamped first paint.
    expect(
      isAccountStatusFresher(
        { version: null, timeMs: null },
        { version: null, timeMs: 100 },
      ),
    ).toBe(true);
    expect(isAccountStatusFresher({ version: 1, timeMs: null }, null)).toBe(true);
  });

  test("allows usage updates when the status version does not change", () => {
    const current = readAccountStatusFreshness({
      version: 7,
      updated_at: "2026-07-16T12:00:00.000Z",
      usage: {
        updated_at: "2026-07-16T11:00:00.000Z",
        cycle_request_total: 10,
      },
    });
    const newerUsage = readAccountStatusFreshness({
      version: 7,
      updated_at: "2026-07-16T10:00:00.000Z",
      usage: {
        updated_at: "2026-07-16T13:00:00.000Z",
        cycle_request_total: 10,
      },
    });
    const changedCycle = readAccountStatusFreshness({
      version: 7,
      updated_at: "2026-07-16T10:00:00.000Z",
      usage: { cycle_request_total: 11 },
    });

    expect(isAccountStatusFresher(newerUsage, current)).toBe(true);
    expect(isAccountStatusFresher(changedCycle, current)).toBe(true);
    expect(
      applyAccountStatuses([
        {
          auth_index: "77",
          version: 7,
          quotas: [],
          usage: { cycle_known: true, cycle_request_total: 11 },
        },
      ]).cycleByKey["77"]?.calls,
    ).toBe(11);
  });

  test("readAccountStatusFreshness uses server fields only", () => {
    expect(
      readAccountStatusFreshness({
        version: "7",
        upstream_checked_at: "2026-07-16T12:00:00.000Z",
        updated_at: "2026-07-16T11:00:00.000Z",
      }),
    ).toEqual({
      version: 7,
      timeMs: Date.parse("2026-07-16T12:00:00.000Z"),
      usageTimeMs: null,
      cycleRequestTotal: null,
    });
  });

  test("maps xAI bot_flagged and clears stale flags on fresh clean status", () => {
    const flagged = mapAccountStatusToQuotaState({
      auth_index: "xai-1",
      provider: "xai",
      health_status: "ok",
      bot_flagged: true,
      bot_flag_source: 2,
      quotas: [],
    });
    expect(flagged.botFlagged).toBe(true);
    expect(flagged.botFlagSource).toBe(2);

    const cleared = mapAccountStatusToQuotaState({
      auth_index: "xai-1",
      provider: "xai",
      health_status: "ok",
      quotas: [],
    });
    const merged = mergeQuotaState(flagged, cleared);
    expect(merged.botFlagged).toBeUndefined();
    expect(merged.botFlagSource).toBeUndefined();
  });
});
