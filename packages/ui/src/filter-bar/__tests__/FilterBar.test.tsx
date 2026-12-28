import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FilterBar } from "../FilterBar";
import type { FilterField } from "../filterField";

function Harness({ many = 0, solo = false }: { many?: number; solo?: boolean }) {
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("all");
  const [models, setModels] = useState<string[]>([]);
  const [writes, setWrites] = useState(0);
  const filters: FilterField[] = [
    {
      id: "provider",
      label: "Provider",
      allLabel: "All providers",
      allCount: 33,
      value: provider,
      emptyValue: "all",
      onChange: setProvider,
      options: many
        ? Array.from({ length: many }, (_, i) => ({ value: `p${i}`, label: `Provider ${i}` }))
        : [
            { value: "claude", label: "Claude", count: 8 },
            { value: "codex", label: "Codex", count: 25 },
          ],
    },
    {
      id: "models",
      label: "Models",
      values: models,
      onChange: (values) => {
        setModels(values);
        setWrites((n) => n + 1);
      },
      options: ["Alpha", "Beta", "Gamma", "Claude Opus", "Claude Haiku", "Delta", "Omega"].map(
        (label) => ({ value: label.toLowerCase(), label }),
      ),
    },
  ];
  return (
    <>
      <output>{JSON.stringify({ query, provider, models, writes })}</output>
      <FilterBar
        search={{ value: query, onChange: setQuery, placeholder: "Search accounts" }}
        filters={solo ? filters.slice(0, 1) : filters}
      />
    </>
  );
}

const state = () => JSON.parse(document.querySelector("output")!.textContent!);
const openAll = () => userEvent.click(screen.getByRole("button", { name: "Filters" }));
const tab = (name: RegExp) => screen.getByRole("tab", { name });
const option = (name: RegExp) => screen.getByRole("option", { name });
const chips = () =>
  screen.queryAllByRole("listitem").map((item) => item.querySelector("button")!.textContent);

/** jsdom 不排版：假装筛选条有这么宽（像素），其余元素宽度为 0。 */
function giveWidth(width: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
}

afterEach(() => vi.restoreAllMocks());

describe("FilterBar", () => {
  test("平时只有搜索框和一个入口；选了马上生效，条件写成标签，点 × 去掉", async () => {
    render(<Harness />);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Filters"]);

    await openAll();
    const panel = await screen.findByRole("dialog", { name: "Filters" });
    expect(
      within(panel)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["All providers33", "Claude8", "Codex25"]);
    await userEvent.click(option(/Codex/));
    expect(state().provider).toBe("codex");
    // 面板不收：可以接着选别的维度。
    expect(tab(/Provider/)).toHaveTextContent("1 selected");
    expect(chips()).toEqual(["ProviderCodex"]);

    await userEvent.click(screen.getByRole("button", { name: "Clear Provider filter" }));
    expect(state().provider).toBe("all");
    expect(chips()).toEqual([]);
  });

  test("多选连着点只提交一次，标签写第一项和还有几项", async () => {
    render(<Harness />);
    await openAll();
    await userEvent.click(tab(/Models/));
    await userEvent.click(option(/Alpha/));
    await userEvent.click(option(/Beta/));
    expect(chips()).toEqual(["ModelsAlpha+1"]);
    expect(state().models).toEqual([]);
    await waitFor(() => expect(state().models).toEqual(["alpha", "beta"]));
    expect(state().writes).toBe(1);
  });

  test("没等到自动提交就关掉面板，也要提交", async () => {
    render(<Harness />);
    await openAll();
    await userEvent.click(tab(/Models/));
    await userEvent.click(option(/Gamma/));
    await userEvent.keyboard("{Escape}");
    expect(state().models).toEqual(["gamma"]);
  });

  test("换到另一个维度去选，前一个维度勾的不会丢", async () => {
    render(<Harness />);
    await openAll();
    await userEvent.click(tab(/Models/));
    await userEvent.click(option(/Alpha/));
    await userEvent.click(tab(/Provider/));
    await userEvent.click(option(/Claude/));
    expect(state()).toMatchObject({ provider: "claude", models: ["alpha"] });
    expect(chips()).toEqual(["ProviderClaude", "ModelsAlpha"]);
  });

  test("搜索框一次搜所有维度，键盘就能选", async () => {
    render(<Harness />);
    await openAll();
    const find = screen.getByPlaceholderText("Search all filters");
    await waitFor(() => expect(find).toHaveFocus());
    await userEvent.type(find, "claude");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Claude8",
      "Claude Opus",
      "Claude Haiku",
    ]);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(chips()).toEqual(["ModelsClaude Opus"]);

    fireEvent.change(find, { target: { value: "ta" } });
    await userEvent.click(screen.getByRole("button", { name: "Select all 2 matches" }));
    await waitFor(() => expect(state().models).toEqual(["claude opus", "beta", "delta"]));
  });

  test("左右键换维度", async () => {
    render(<Harness />);
    await openAll();
    const find = screen.getByPlaceholderText("Search all filters");
    await waitFor(() => expect(find).toHaveFocus());
    await userEvent.keyboard("{ArrowRight}");
    expect(tab(/Models/)).toHaveAttribute("aria-selected", "true");
  });

  test("点标签改这一个条件，选完就收起", async () => {
    render(<Harness />);
    await openAll();
    await userEvent.click(option(/Codex/));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: /^Provider/ }));
    const menu = await screen.findByRole("dialog", { name: "Provider" });
    expect(within(menu).queryByRole("tab")).toBeNull();
    await userEvent.click(within(menu).getByRole("option", { name: /Claude/ }));
    expect(state().provider).toBe("claude");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("只有一个维度：入口直接写它的名字", async () => {
    render(<Harness solo />);
    expect(screen.queryByRole("button", { name: "Filters" })).toBeNull();
    const entry = screen.getByRole("button", { name: "Provider" });
    await userEvent.click(entry);
    await userEvent.click(option(/Claude/));
    expect(state().provider).toBe("claude");
    expect(entry).toHaveTextContent("ProviderClaude");
  });

  test("两个以上条件才出「清除」，连搜索词一起清掉", async () => {
    render(<Harness />);
    await userEvent.type(screen.getByRole("searchbox"), "ops");
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    await openAll();
    await userEvent.click(option(/Claude/));
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(state()).toMatchObject({ query: "", provider: "all", models: [] });
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  test("几百项只画前面一截，靠搜索找到后面的", async () => {
    render(<Harness many={450} />);
    await openAll();
    expect(screen.getAllByRole("option")).toHaveLength(201);
    expect(screen.getByText(/^250 more/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Search all filters"), {
      target: { value: "provider 449" },
    });
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  test("窄屏把面板开成弹窗，有「完成」", async () => {
    giveWidth(390);
    render(<Harness />);
    await openAll();
    const dialog = await screen.findByRole("dialog", { name: "Filters" });
    await userEvent.click(within(dialog).getByRole("option", { name: /Claude/ }));
    expect(state().provider).toBe("claude");
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chips()).toEqual(["ProviderClaude"]);
  });
});
