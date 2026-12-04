import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ManagementPrincipal } from "@code-proxy/api-client";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  logout: vi.fn().mockResolvedValue(undefined),
  me: vi.fn(),
  setConfig: vi.fn(),
  setTenantOverride: vi.fn(),
  getAuthGeneration: vi.fn(() => 1),
  adoptRotatedTokens: vi.fn(),
  getConfig: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async () => {
  const actual = await vi.importActual<typeof import("@code-proxy/api-client")>(
    "@code-proxy/api-client",
  );
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      setConfig: mocks.setConfig,
      setTenantOverride: mocks.setTenantOverride,
      getAuthGeneration: mocks.getAuthGeneration,
      adoptRotatedTokens: mocks.adoptRotatedTokens,
    },
    identityApi: {
      login: mocks.login,
      logout: mocks.logout,
      me: mocks.me,
    },
    configApi: {
      getConfig: mocks.getConfig,
    },
  };
});

import { AuthProvider, useAuth } from "../AuthProvider";

function makePrincipal(effectiveTenantId: string, userId = "u-admin"): ManagementPrincipal {
  return {
    user: {
      id: userId,
      username: "admin",
      display_name: "Admin",
      must_change_password: false,
      status: "active",
    },
    home_tenant: { id: "t-home", name: "Home", slug: "home" },
    effective_tenant: { id: effectiveTenantId, name: effectiveTenantId, slug: effectiveTenantId },
    platform_admin: true,
    roles: ["platform_super_admin"],
    permissions: ["*"],
    menus: [],
  } as unknown as ManagementPrincipal;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("AuthProvider concurrency guards", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    mocks.logout.mockResolvedValue(undefined);
    mocks.getAuthGeneration.mockReturnValue(1);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  const wrapper = ({ children }: PropsWithChildren) => <AuthProvider>{children}</AuthProvider>;

  test("in-flight bootstrap cannot overwrite a subsequent logout or login", async () => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "cps_old_token",
        rememberPassword: true,
        expiresAt: Date.now() + 3_600_000,
      }),
    );

    const bootstrapMe = deferred<{ principal: ManagementPrincipal }>();
    mocks.me.mockReturnValueOnce(bootstrapMe.promise);

    const { result } = renderHook(() => useAuth(), { wrapper });

    // Logout occurs while initial bootstrap /me is still in flight.
    act(() => {
      result.current.actions.logout();
    });

    await act(async () => {
      bootstrapMe.resolve({ principal: makePrincipal("t-home", "u-stale") });
      await bootstrapMe.promise;
    });

    expect(result.current.state.isAuthenticated).toBe(false);
    expect(result.current.state.isRestoring).toBe(false);
    expect(result.current.state.principal).toBeNull();
  });

  test("unauthorized event during bootstrap /me does not deadlock isRestoring at true", async () => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "cps_expired_token",
        rememberPassword: true,
        expiresAt: Date.now() + 3_600_000,
      }),
    );

    mocks.me.mockImplementationOnce(async () => {
      // Simulate apiClient.suspendIfFatal synchronously firing unauthorized before rejecting.
      window.dispatchEvent(
        new CustomEvent("unauthorized", {
          detail: { code: "session_expired", authGeneration: 1 },
        }),
      );
      throw new Error("401 unauthorized");
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.state.isAuthenticated).toBe(false);
    expect(result.current.state.isRestoring).toBe(false);
    expect(result.current.state.principal).toBeNull();
  });

  test("login completing during an older bootstrap clears isRestoring", async () => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "cps_old_token",
        rememberPassword: true,
        expiresAt: Date.now() + 3_600_000,
      }),
    );

    const bootstrapMe = deferred<{ principal: ManagementPrincipal }>();
    mocks.me.mockReturnValueOnce(bootstrapMe.promise);
    mocks.login.mockResolvedValueOnce({
      access_token: "cps_fresh_token",
      refresh_token: "cpr_fresh_refresh",
      principal: makePrincipal("t-home", "u-fresh"),
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.actions.login({
        apiBase: "http://127.0.0.1:8317",
        username: "admin",
        password: "secret",
        rememberPassword: true,
      });
    });

    expect(result.current.state.isAuthenticated).toBe(true);
    expect(result.current.state.isRestoring).toBe(false);
    expect(result.current.state.principal?.user.id).toBe("u-fresh");
  });

  test("stale switchTenant response or error cannot overwrite newer switch or logout", async () => {
    mocks.login.mockResolvedValueOnce({
      access_token: "cps_live_token",
      refresh_token: "cpr_live_refresh",
      principal: makePrincipal("t-home"),
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.actions.login({
        apiBase: "http://127.0.0.1:8317",
        username: "admin",
        password: "secret",
        rememberPassword: true,
      });
    });

    const switchA = deferred<{ principal: ManagementPrincipal }>();
    const switchB = deferred<{ principal: ManagementPrincipal }>();
    mocks.me.mockReturnValueOnce(switchA.promise).mockReturnValueOnce(switchB.promise);

    let promiseA!: Promise<void>;
    let promiseB!: Promise<void>;
    act(() => {
      promiseA = result.current.actions.switchTenant("t-alpha");
      promiseB = result.current.actions.switchTenant("t-beta");
    });

    await act(async () => {
      switchB.resolve({ principal: makePrincipal("t-beta") });
      await promiseB;
    });

    // Stale switch A resolves later — must be ignored so t-beta stays active.
    await act(async () => {
      switchA.resolve({ principal: makePrincipal("t-alpha") });
      await promiseA;
    });

    expect(result.current.state.principal?.effective_tenant.id).toBe("t-beta");

    // Start switch C, then logout before it rejects — catch rollback must not restore t-beta.
    const switchC = deferred<{ principal: ManagementPrincipal }>();
    mocks.me.mockReturnValueOnce(switchC.promise);
    mocks.setTenantOverride.mockClear();

    let promiseC!: Promise<void>;
    act(() => {
      promiseC = result.current.actions.switchTenant("t-gamma");
    });
    act(() => {
      result.current.actions.logout();
    });
    await act(async () => {
      switchC.reject(new Error("aborted"));
      await promiseC;
    });

    expect(result.current.state.isAuthenticated).toBe(false);
    expect(result.current.state.principal).toBeNull();
    // Last tenant override call must be the empty clear from logout, not a rollback to t-beta.
    expect(mocks.setTenantOverride.mock.calls.at(-1)?.[0]).toBe("");
  });
});
