import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { portalClient } from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { emptyModelPricing } from "@features/model-availability";
import type { PublicModelItem } from "@features/portal-desk/data/publicUsageApi";
import { PortalModels } from "../PortalModels";
import { usePublicModels, type PublicModels } from "../usePublicModels";

const model = (id: string, extras?: Partial<PublicModelItem>): PublicModelItem => ({
  id,
  description: "",
  ownedBy: "",
  pricing: emptyModelPricing(),
  inputModalities: ["text"],
  outputModalities: ["text"],
  supportsVision: false,
  ...extras,
});

const MODELS = [
  model("gpt-5.4", {
    description: "OpenAI flagship",
    pricing: {
      ...emptyModelPricing(),
      inputPricePerMillion: 2.5,
      outputPricePerMillion: 10,
      cacheReadPricePerMillion: 0.25,
    },
  }),
  model("gpt-image-2", { pricing: { ...emptyModelPricing(), mode: "call", pricePerCall: 0.04 } }),
  model("qwen3.5-plus"),
  model("deepseek-chat"),
];

function Harness({ models = MODELS, refresh = async () => true }: { models?: PublicModelItem[]; refresh?: PublicModels["refresh"] }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <PortalModels source={{ models, loading: false, error: null, refresh }} />
      </ToastProvider>
    </ThemeProvider>
  );
}

const shownModels = () =>
  screen.getAllByTestId("apikey-lookup-model-card").map((row) => within(row).getAllByRole("button")[0].textContent);

describe("PortalModels", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  test("groups models by vendor, spells vendor names properly and lines the prices up", () => {
    render(<Harness />);
    const table = screen.getByTestId("apikey-lookup-model-grid");
    for (const vendor of ["GPT", "Qwen", "DeepSeek"]) {
      expect(within(table).getByRole("columnheader", { name: vendor })).toBeInTheDocument();
    }
    const flagship = screen.getAllByTestId("apikey-lookup-model-card").find((row) => row.textContent?.includes("gpt-5.4"));
    expect(flagship).toHaveTextContent("OpenAI flagship");
    for (const price of ["$2.5", "$10", "$0.25"]) expect(flagship).toHaveTextContent(price);
    // 按次计费的只有一个价，没有价格的照实写。
    expect(screen.getByText(/\$0\.04/)).toBeInTheDocument();
    expect(screen.getAllByText("No price set")).toHaveLength(2);
  });

  test("narrows by vendor and by search, and says so when nothing matches", async () => {
    render(<Harness />);
    const vendors = screen.getByRole("group", { name: "Vendor" });
    await userEvent.click(within(vendors).getByRole("button", { name: /Qwen/ }));
    expect(shownModels()).toEqual(["qwen3.5-plus"]);

    await userEvent.click(within(vendors).getByRole("button", { name: /All/ }));
    await userEvent.type(screen.getByRole("searchbox"), "deep");
    expect(shownModels()).toEqual(["deepseek-chat"]);

    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.queryByTestId("apikey-lookup-model-grid")).not.toBeInTheDocument();
    expect(screen.getByText(i18n.t("model_plaza.no_match"))).toBeInTheDocument();
  });

  test("copies a model name in place", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Copy model name gpt-5.4" }));
    expect(await screen.findByRole("status")).toHaveTextContent(i18n.t("model_plaza.copied"));
    expect(await navigator.clipboard.readText()).toBe("gpt-5.4");
  });

  test("a vendor that disappears after a refresh falls back to all models", async () => {
    const refresh = vi.fn(async () => true);
    const { rerender } = render(<Harness refresh={refresh} />);
    await userEvent.click(screen.getByRole("button", { name: /Qwen/ }));
    await userEvent.click(screen.getByRole("button", { name: i18n.t("common.refresh") }));
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(<Harness models={[MODELS[0], MODELS[3]]} refresh={refresh} />);
    await waitFor(() => expect(shownModels()).toEqual(["gpt-5.4", "deepseek-chat"]));
  });

  test("says at which rate a price is; a backend that does not say has no such column", () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryByRole("columnheader", { name: "Rate" })).toBeNull();
    unmount();

    render(
      <Harness
        models={[
          { ...MODELS[0], rate: 0.6 },
          { ...MODELS[1], rate: 1 },
          { ...MODELS[2], pricing: MODELS[0].pricing, rate: 1.5 },
          MODELS[3],
        ]}
      />,
    );
    const rate = (name: string) =>
      screen
        .getAllByTestId("apikey-lookup-model-card")
        .find((row) => row.textContent?.includes(name))
        ?.querySelector(".dk-rate");
    expect(rate("gpt-5.4")).toHaveTextContent(i18n.t("billing_rate.value", { rate: 0.6 }));
    expect(rate("gpt-5.4")).toHaveAttribute("data-rate", "less");
    expect(rate("gpt-image-2")).not.toHaveAttribute("data-rate");
    expect(rate("qwen3.5-plus")).toHaveAttribute("data-rate", "more");
    // 没定价的谈不上按几倍算。
    expect(rate("deepseek-chat")).toBeNull();
    expect(screen.getByText(/already include the rate/)).toBeInTheDocument();
  });
});

describe("usePublicModels", () => {
  const answer = (id: string) =>
    new Response(JSON.stringify({ data: [{ id, pricing: { input_price_per_million: 3, billing_rate: 0.6 } }] }));

  beforeEach(() => window.sessionStorage.clear());

  test("reads only while the page is open, and never shows another key's models", async () => {
    const asked = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) =>
      answer(new Headers(init?.headers).get("Authorization") === "Bearer sk-one" ? "gpt-one" : "gpt-two"),
    );
    const { result, rerender } = renderHook(({ key, open }) => usePublicModels(key, open), {
      initialProps: { key: "sk-one", open: false },
    });
    expect(asked).not.toHaveBeenCalled();
    rerender({ key: "sk-one", open: true });
    await waitFor(() => expect(result.current.models).toHaveLength(1));
    expect(result.current.models[0]).toMatchObject({ id: "gpt-one", rate: 0.6 });
    rerender({ key: "sk-two", open: true });
    expect(result.current.models).toHaveLength(0);
    await waitFor(() => expect(result.current.models[0]?.id).toBe("gpt-two"));
  });

  test("the owner's prices and the key's own are asked for and kept apart", async () => {
    portalClient.setSession({ apiBase: "http://relay.test", accessToken: "cpt_1", refreshToken: "", remember: false, expiresAt: Date.now() + 600_000 });
    const asked = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) =>
      answer(new Headers(init?.headers).has("X-Portal-Token") ? "at-account-rate" : "at-key-rate"),
    );
    const { result, rerender } = renderHook(({ forAccount }) => usePublicModels("sk-four", true, forAccount), {
      initialProps: { forAccount: false },
    });
    await waitFor(() => expect(result.current.models[0]?.id).toBe("at-key-rate"));
    rerender({ forAccount: true });
    // 换成账号的价格时，不能先拿这把 Key 的顶着。
    expect(result.current.models).toHaveLength(0);
    await waitFor(() => expect(result.current.models[0]?.id).toBe("at-account-rate"));
    expect(new Headers(asked.mock.calls.at(-1)![1]?.headers).get("Authorization")).toBe("Bearer sk-four");
    portalClient.clearSession();
  });

  test("a failure is told, unless it happened in the background", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("nope", { status: 500 }));
    const { result } = renderHook(() => usePublicModels("sk-three", true));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    let read = true;
    await act(async () => {
      read = await result.current.refresh({ quiet: true });
    });
    expect(read).toBe(false);
    expect(result.current.error).toBeNull();
  });
});
