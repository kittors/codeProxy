import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { useConfigCapabilities } from "@features/backend-capabilities";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn<() => Promise<Record<string, unknown>>>(),
  me: vi.fn<() => Promise<Record<string, unknown>>>(),
  login: false,
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    apiClient: { usesLoginSession: () => mocks.login },
    configApi: { getConfig: mocks.getConfig },
    identityApi: { me: mocks.me },
  };
});

describe("useConfigCapabilities", () => {
  beforeEach(() => {
    mocks.getConfig.mockReset();
    mocks.me.mockReset();
    mocks.login = false;
  });

  test("reports what GET /config declares, and nothing it does not", async () => {
    mocks.getConfig.mockResolvedValue({ capabilities: { alerts: true } });
    const { result } = renderHook(() => useConfigCapabilities());
    expect(result.current.status).toBe("loading");

    await waitFor(() => expect(result.current.status).toBe("ready"));
    if (result.current.status !== "ready") throw new Error("expected ready");
    expect(result.current.capabilities.alerts).toBe(true);
    expect(result.current.capabilities.poolCapacity).toBe(false);
  });

  test("a login session learns them without the permission GET /config takes", async () => {
    mocks.login = true;
    mocks.me.mockResolvedValue({ capabilities: { "portal-access": true } });
    const { result } = renderHook(() => useConfigCapabilities());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    if (result.current.status !== "ready") throw new Error("expected ready");
    expect(result.current.capabilities.portalAccess).toBe(true);
    expect(mocks.getConfig).not.toHaveBeenCalled();
  });

  test("an older backend whose /auth/me has none is asked through GET /config", async () => {
    mocks.login = true;
    mocks.me.mockResolvedValue({ user: {} });
    mocks.getConfig.mockResolvedValue({ capabilities: { alerts: true } });
    const { result } = renderHook(() => useConfigCapabilities());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    if (result.current.status !== "ready") throw new Error("expected ready");
    expect(result.current.capabilities.alerts).toBe(true);
  });

  test("an older backend that declares nothing is ready with every capability off", async () => {
    mocks.getConfig.mockResolvedValue({ debug: false });
    const { result } = renderHook(() => useConfigCapabilities());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    if (result.current.status !== "ready") throw new Error("expected ready");
    expect(result.current.capabilities).toEqual({
      payloadRulesDryRun: false,
      alerts: false,
      poolCapacity: false,
      privacyMasking: false,
      nodeMetrics: false,
      billing: false,
      serviceStatus: false,
      portalAccess: false,
      portalFeatures: false,
      portalSubjects: false,
      portalAppearance: false,
      portalKeys: false,
      quotaResets: false,
      announcements: false,
      tutorials: false,
      registration: false,
    });
  });

  test("a failed read is an error that can be retried, not a missing capability", async () => {
    mocks.getConfig.mockRejectedValueOnce(new Error("network down"));
    const { result } = renderHook(() => useConfigCapabilities());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current).toMatchObject({ status: "error", message: "network down" });

    mocks.getConfig.mockResolvedValueOnce({ capabilities: { "pool-capacity": true } });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    if (result.current.status !== "ready") throw new Error("expected ready");
    expect(result.current.capabilities.poolCapacity).toBe(true);
    expect(mocks.getConfig).toHaveBeenCalledTimes(2);
  });
});
