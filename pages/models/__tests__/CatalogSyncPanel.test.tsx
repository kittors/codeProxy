import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { CatalogSyncButton } from "@pages/models/components/CatalogSyncButton";
import { ModelFormModal } from "@pages/models/components/ModelFormModal";
import {
  buildModelPayload,
  defaultOpenRouterSyncState,
  toFormState,
  writeOpenRouterSyncCache,
} from "@pages/models/modelsUtils";
import type { ModelFormState, ModelItem } from "@pages/models/types";

/**
 * 价格自动更新的界面：旧后端没有这一块时不出现；开关只改它自己；立即核对有变动才刷新列表；
 * 编辑模型时自己改了价格就算手工定价。
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }));

vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiClient: { get: mocks.get, put: mocks.put, post: mocks.post },
}));

const sync = { enabled: false, interval_minutes: 1440, last_sync_at: "", last_seen: 20 };
const price = (input: number, output: number, read = 0.2, write = 0) => ({
  input,
  output,
  cache_read: read,
  cache_write: write,
});
const refresh = {
  enabled: true,
  interval_minutes: 30,
  checked_at: new Date(Date.now() - 12 * 60_000).toISOString(),
  error: "",
  changes: [
    { model_id: "gpt-6.2", at: "2026-12-27T06:30:00Z", old: price(2, 10), new: price(1.5, 10) },
    {
      model_id: "claude-sonnet-5-6",
      at: "2026-12-27T06:30:00Z",
      old: price(3, 15, 0.3, 3.75),
      new: price(4, 15, 0.3, 5),
    },
  ],
};

async function setup(state: Record<string, unknown>) {
  mocks.get.mockResolvedValue(state);
  const onCatalogChanged = vi.fn(async () => undefined);
  render(
    <ThemeProvider>
      <ToastProvider>
        <CatalogSyncButton onCatalogChanged={onCatalogChanged} />
      </ToastProvider>
    </ThemeProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: /^Auto update/ }));
  return { onCatalogChanged };
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
  for (const mock of Object.values(mocks)) mock.mockReset();
  writeOpenRouterSyncCache("", defaultOpenRouterSyncState);
});

describe("CatalogSyncPanel", () => {
  test("shows only the catalog sync on a backend without price updates", async () => {
    await setup(sync);
    expect(await screen.findByText(/seen 20/i)).toBeInTheDocument();
    expect(screen.queryByText("Automatic price updates")).not.toBeInTheDocument();
  });

  test("turns price updates off without touching the catalog sync", async () => {
    await setup({ ...sync, price_refresh: refresh });
    const toggle = await screen.findByRole("switch", { name: "Automatic price updates" });
    expect(toggle).toBeChecked();
    expect(screen.getByText("Last check: 12 minutes ago")).toBeInTheDocument();
    mocks.put.mockResolvedValueOnce({ ...sync, price_refresh: { ...refresh, enabled: false } });
    await userEvent.click(toggle);
    expect(mocks.put).toHaveBeenCalledExactlyOnceWith("/model-openrouter-sync", {
      price_refresh_enabled: false,
    });
    await waitFor(() => expect(toggle).not.toBeChecked());
  });

  test("checks prices now and reloads the list only when some changed", async () => {
    const { onCatalogChanged } = await setup({
      ...sync,
      price_refresh: { ...refresh, changes: [], error: "connection refused" },
    });
    expect(await screen.findByText(/connection refused/)).toBeInTheDocument();
    const check = screen.getByRole("button", { name: "Check now" });
    mocks.post.mockResolvedValueOnce({
      changed: 0,
      state: { ...sync, price_refresh: { ...refresh, changes: [] } },
    });
    await userEvent.click(check);
    expect(mocks.post).toHaveBeenCalledWith("/model-openrouter-sync/run?scope=prices");
    expect(await screen.findByText("All prices are up to date")).toBeInTheDocument();
    expect(onCatalogChanged).not.toHaveBeenCalled();
    expect(screen.queryByText(/connection refused/)).not.toBeInTheDocument();

    mocks.post.mockResolvedValueOnce({ changed: 2, state: { ...sync, price_refresh: refresh } });
    await userEvent.click(check);
    expect(await screen.findByText("Updated the prices of 2 models")).toBeInTheDocument();
    expect(onCatalogChanged).toHaveBeenCalledTimes(1);
  });

  test("lists which prices moved, and by how much", async () => {
    await setup({ ...sync, price_refresh: refresh });
    await userEvent.click(await screen.findByRole("button", { name: /Recent changes/ }));
    const dialog = await screen.findByRole("dialog", { name: /Recent changes/i });
    const row = (name: string) => within(dialog).getByText(name).closest("li")!;
    expect(row("gpt-6.2")).toHaveTextContent("Input$2$1.525%");
    expect(row("gpt-6.2")).not.toHaveTextContent("Output");
    expect(row("claude-sonnet-5-6")).toHaveTextContent("Input$3$433%Cache write$3.75$533%");
  });

  test("saves the interval only when it was changed", async () => {
    await setup(sync);
    const interval = await screen.findByLabelText(/sync interval/i);
    await userEvent.click(interval);
    await userEvent.tab();
    expect(mocks.put).not.toHaveBeenCalled();
    mocks.put.mockResolvedValueOnce({ ...sync, interval_minutes: 720 });
    await userEvent.clear(interval);
    await userEvent.type(interval, "12");
    await userEvent.tab();
    expect(mocks.put).toHaveBeenCalledExactlyOnceWith("/model-openrouter-sync", {
      enabled: false,
      interval_minutes: 720,
    });
  });
});

const model: ModelItem = {
  id: "claude-sonnet-5-6",
  owned_by: "anthropic",
  description: "",
  enabled: true,
  source: "openrouter",
  priceLocked: false,
  pricing: {
    mode: "token",
    inputPricePerMillion: 3,
    outputPricePerMillion: 15,
    cachedPricePerMillion: 0,
    cacheReadPricePerMillion: 0.3,
    cacheWritePricePerMillion: 3.75,
    pricePerCall: 0,
  },
  inputModalities: [],
  outputModalities: [],
  supportsVision: false,
};

function EditModel({ item }: { item: ModelItem }) {
  const [form, setForm] = useState<ModelFormState | null>(() => toFormState(item));
  return (
    <ThemeProvider>
      <ModelFormModal
        form={form}
        activeTab="library"
        saving={false}
        ownerOptions={[]}
        reusableModelCandidates={[]}
        showReusableModelCandidates={false}
        onClose={() => {}}
        onSave={() => {}}
        onApplyReusableModel={() => {}}
        onSuggestionsOpenChange={() => {}}
        onUpdateForm={(patch) =>
          setForm((current) => (current ? { ...current, ...patch } : current))
        }
      />
      <output>{form ? JSON.stringify(buildModelPayload(form)) : ""}</output>
    </ThemeProvider>
  );
}

const payload = () =>
  JSON.parse(screen.getByRole("status").textContent!) as ReturnType<typeof buildModelPayload>;

describe("editing a model's price", () => {
  test("keeps both cache prices when something else is edited", () => {
    render(<EditModel item={model} />);
    expect(payload()).toMatchObject({
      price_locked: false,
      pricing: {
        cache_read_price_per_million: 0.3,
        cached_price_per_million: 0.3,
        cache_write_price_per_million: 3.75,
      },
    });
  });

  test("a price typed in counts as set by hand until it is put back", async () => {
    render(<EditModel item={model} />);
    const follow = screen.getByRole("switch", { name: "Update this price automatically" });
    const input = screen.getByLabelText(/^input price/i);
    await userEvent.clear(input);
    await userEvent.type(input, "2");
    expect(follow).not.toBeChecked();
    expect(payload()).toMatchObject({
      price_locked: true,
      pricing: { input_price_per_million: 2 },
    });
    await userEvent.clear(input);
    await userEvent.type(input, "3");
    expect(follow).toBeChecked();
    await userEvent.click(follow);
    expect(payload()).toMatchObject({
      price_locked: true,
      pricing: { input_price_per_million: 3 },
    });
  });

  test("an older backend gets neither the switch nor the field", () => {
    render(<EditModel item={{ ...model, priceLocked: undefined }} />);
    expect(
      screen.queryByRole("switch", { name: "Update this price automatically" }),
    ).not.toBeInTheDocument();
    expect(payload()).not.toHaveProperty("price_locked");
  });
});
