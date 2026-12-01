import { beforeEach, describe, expect, test, vi } from "vitest";

const getMock = vi.fn();
const postMock = vi.fn();
const postFormMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    postForm: postFormMock,
  },
}));

describe("OAuth proxy id serialization", () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    postFormMock.mockReset();
  });

  test("passes proxy_id when starting a web OAuth authorization", async () => {
    const { oauthApi } = await import("@code-proxy/api-client/endpoints/oauth");
    getMock.mockResolvedValue({
      url: "https://auth.example",
      state: "state-1",
    });

    await oauthApi.startAuth("codex", { proxyId: "hk" });

    expect(getMock).toHaveBeenCalledWith("/codex-auth-url", {
      params: { is_webui: true, proxy_id: "hk" },
    });
  });

  test("passes reauth_file alongside proxy_id when re-authorizing an existing account", async () => {
    const { oauthApi } = await import("@code-proxy/api-client/endpoints/oauth");
    getMock.mockResolvedValue({
      url: "https://auth.example",
      state: "state-reauth",
    });

    await oauthApi.startAuth("codex", {
      proxyId: "us-west-res",
      reauthFile: "codex-user-pro.json",
    });

    expect(getMock).toHaveBeenCalledWith("/codex-auth-url", {
      params: {
        is_webui: true,
        proxy_id: "us-west-res",
        reauth_file: "codex-user-pro.json",
      },
    });
  });

  test("serializes the selected xAI endpoint mode", async () => {
    const { oauthApi } = await import("@code-proxy/api-client/endpoints/oauth");
    getMock.mockResolvedValue({
      url: "https://auth.x.ai",
      state: "state-1",
    });

    await oauthApi.startAuth("xai");
    await oauthApi.startAuth("xai", { usingApi: true });

    expect(getMock).toHaveBeenNthCalledWith(1, "/xai-auth-url", {
      params: { is_webui: true, using_api: false },
    });
    expect(getMock).toHaveBeenNthCalledWith(2, "/xai-auth-url", {
      params: { is_webui: true, using_api: true },
    });
  });

  test("passes proxy_id when submitting an OAuth callback", async () => {
    const { oauthApi } = await import("@code-proxy/api-client/endpoints/oauth");
    postMock.mockResolvedValue({ status: "ok" });

    await oauthApi.submitCallback("codex", "https://callback.example", {
      proxyId: "hk",
    });

    expect(postMock).toHaveBeenCalledWith("/oauth-callback", {
      provider: "codex",
      redirect_url: "https://callback.example",
      proxy_id: "hk",
    });
  });

  test("submits OAuth callback code and state directly", async () => {
    const { oauthApi } = await import("@code-proxy/api-client/endpoints/oauth");
    postMock.mockResolvedValue({ status: "ok" });

    await oauthApi.submitCallback("xai", {
      code: "manual-code",
      state: "state-1",
    });

    expect(postMock).toHaveBeenCalledWith("/oauth-callback", {
      provider: "xai",
      code: "manual-code",
      state: "state-1",
    });
  });

  test("passes proxy_id when importing iFlow Cookie auth", async () => {
    const { oauthApi } = await import("@code-proxy/api-client/endpoints/oauth");
    postMock.mockResolvedValue({ status: "ok" });

    await oauthApi.iflowCookieAuth("cookie=value", { proxyId: "hk" });

    expect(postMock).toHaveBeenCalledWith("/iflow-auth-url", {
      cookie: "cookie=value",
      proxy_id: "hk",
    });
  });

  test("passes proxy_id when importing Vertex credentials", async () => {
    const { vertexApi } =
      await import("@code-proxy/api-client/endpoints/vertex");
    const file = new File(["{}"], "vertex.json", { type: "application/json" });
    postFormMock.mockResolvedValue({ status: "ok" });

    await vertexApi.importCredential(file, "us-central1", { proxyId: "hk" });

    const formData = postFormMock.mock.calls[0]?.[1] as FormData;
    expect(postFormMock).toHaveBeenCalledWith(
      "/vertex/import",
      expect.any(FormData),
    );
    expect(formData.get("location")).toBe("us-central1");
    expect(formData.get("proxy_id")).toBe("hk");
  });
});
