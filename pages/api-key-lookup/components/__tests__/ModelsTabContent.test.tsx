import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { emptyModelPricing } from "@features/model-availability";
import type { PublicModelItem } from "@features/portal-desk/data/publicUsageApi";
import { ModelsTabContent } from "../ModelsTabContent";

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

function Harness({ models = MODELS, onRefresh = () => {} }: { models?: PublicModelItem[]; onRefresh?: () => void }) {
  const [search, setSearch] = useState("");
  return (
    <ThemeProvider>
      <ToastProvider>
        <ModelsTabContent
          models={models}
          loading={false}
          error={null}
          searchFilter={search}
          onSearchChange={setSearch}
          onRefresh={onRefresh}
        />
      </ToastProvider>
    </ThemeProvider>
  );
}

const shownModels = () =>
  screen.getAllByTestId("apikey-lookup-model-card").map((row) => within(row).getAllByRole("button")[0].textContent);

describe("ModelsTabContent", () => {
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
    const vendors = screen.getByRole("group", { name: /filter by vendor/i });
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
    const onRefresh = vi.fn();
    const { rerender } = render(<Harness onRefresh={onRefresh} />);
    await userEvent.click(screen.getByRole("button", { name: /Qwen/ }));
    await userEvent.click(screen.getByRole("button", { name: i18n.t("common.refresh") }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    rerender(<Harness models={[MODELS[0], MODELS[3]]} onRefresh={onRefresh} />);
    await waitFor(() => expect(shownModels()).toEqual(["gpt-5.4", "deepseek-chat"]));
  });
});
