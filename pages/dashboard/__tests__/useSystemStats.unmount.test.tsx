import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

const getSpy = vi.hoisted(() => vi.fn());
const isAuthUsableSpy = vi.hoisted(() => vi.fn(() => true));

vi.mock("@code-proxy/api-client", async () => {
  const actual = await vi.importActual<typeof import("@code-proxy/api-client")>(
    "@code-proxy/api-client",
  );
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      get: getSpy,
      isAuthUsable: isAuthUsableSpy,
    },
  };
});

vi.mock("@/app/providers/AuthProvider", () => ({
  useAuth: () => ({
    state: {
      apiBase: "http://127.0.0.1:8317",
      managementKey: "cps_test_token",
    },
  }),
}));

import { useSystemStats } from "../useSystemStats";

describe("useSystemStats unmount cleanup", () => {
  const originalWebSocket = globalThis.WebSocket;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    getSpy.mockReset();
    globalThis.WebSocket = originalWebSocket;
  });

  test("does not start HTTP fallback interval if unmounted while WS close probe is in flight", async () => {
    vi.useFakeTimers();

    let activeSocket: { onclose?: (ev: CloseEvent) => void; close: ReturnType<typeof vi.fn> } | null =
      null;
    class FakeWebSocket {
      onopen?: () => void;
      onmessage?: (ev: MessageEvent) => void;
      onerror?: () => void;
      onclose?: (ev: CloseEvent) => void;
      close = vi.fn();
      constructor() {
        activeSocket = this;
      }
    }
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;

    let resolveProbe!: (value: unknown) => void;
    getSpy.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveProbe = resolve;
        }),
    );

    const { unmount } = renderHook(() => useSystemStats(3, true));

    act(() => {
      activeSocket?.onclose?.({ code: 1006 } as CloseEvent);
    });
    expect(getSpy).toHaveBeenCalledTimes(1);

    unmount();

    await act(async () => {
      resolveProbe({ cpu: { usage_percent: 10 } });
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    // No leaked setInterval should fire after unmount.
    expect(getSpy).toHaveBeenCalledTimes(1);
  });
});
