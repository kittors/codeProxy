import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "@code-proxy/api-client";
import { useQuotaResets } from "../useQuotaResets";

const mocks = vi.hoisted(() => ({ portal: vi.fn(), byKey: vi.fn() }));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  portalClient: { post: mocks.portal },
  publicApiClient: { post: mocks.byKey },
}));

const ACCOUNT = { apiKey: "", portal: true, accountId: "u1" };
const BY_KEY = { apiKey: "sk-test", portal: false };

describe("useQuotaResets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.portal.mockResolvedValue({ enabled: true, pool: { resets: [] } });
    mocks.byKey.mockResolvedValue({ enabled: false });
  });

  test("asks nothing for somebody who may not see it", () => {
    const { result } = renderHook(() => useQuotaResets(null));
    expect(result.current[0]).toBeNull();
    expect(mocks.portal).not.toHaveBeenCalled();
    expect(mocks.byKey).not.toHaveBeenCalled();
  });

  test("reads as the signed-in account, else as the key; not enabled means there is nothing", async () => {
    const view = renderHook(({ subject }) => useQuotaResets(subject), {
      initialProps: { subject: ACCOUNT as typeof ACCOUNT | typeof BY_KEY },
    });
    await waitFor(() => expect(view.result.current[0]).toMatchObject({ enabled: true }));
    expect(mocks.byKey).not.toHaveBeenCalled();
    view.rerender({ subject: BY_KEY });
    await waitFor(() => expect(view.result.current[0]).toBeNull());
    expect(mocks.byKey).toHaveBeenCalledWith(
      "/quota-resets",
      { api_key: "sk-test" },
      expect.anything(),
    );
  });

  test("an older backend is asked once and then left alone", async () => {
    mocks.portal.mockRejectedValue(new ApiError({ message: "not found", status: 404 }));
    const { result } = renderHook(() => useQuotaResets(ACCOUNT));
    await waitFor(() => expect(result.current[0]).toBeNull());
    result.current[1]();
    expect(mocks.portal).toHaveBeenCalledTimes(1);
  });
});
