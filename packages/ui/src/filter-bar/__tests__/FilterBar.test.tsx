import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FilterBar, type FilterField } from "../FilterBar";

const PROVIDERS = [
  { value: "claude", label: "Claude", count: 8 },
  { value: "codex", label: "Codex", count: 25 },
];

function Harness({ many = 0 }: { many?: number }) {
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("all");
  const [models, setModels] = useState<string[]>([]);
  const filters: FilterField[] = [
    {
      id: "provider",
      label: "Provider",
      allLabel: "All providers",
      value: provider,
      emptyValue: "all",
      onChange: setProvider,
      options: many
        ? Array.from({ length: many }, (_, i) => ({ value: `p${i}`, label: `Provider ${i}` }))
        : PROVIDERS,
    },
    {
      id: "models",
      label: "Models",
      values: models,
      onChange: setModels,
      options: [
        { value: "a", label: "Alpha" },
        { value: "b", label: "Beta" },
        { value: "c", label: "Gamma" },
      ],
    },
  ];
  return (
    <>
      <output>{JSON.stringify({ query, provider, models })}</output>
      <FilterBar
        search={{ value: query, onChange: setQuery, placeholder: "Search accounts" }}
        filters={filters}
      />
    </>
  );
}

const state = () => JSON.parse(document.querySelector("output")!.textContent!);
const trigger = (name: string) => screen.getByRole("combobox", { name });

/** jsdom 不排版：假装筛选条有这么宽（像素），其余元素宽度为 0。 */
function giveWidth(width: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
}

afterEach(() => vi.restoreAllMocks());

describe("FilterBar", () => {
  test("没筛时按钮写名字，筛了写选中的那一项，点 × 还原", async () => {
    render(<Harness />);
    expect(trigger("Provider")).toHaveTextContent("Provider");
    expect(screen.queryByRole("button", { name: "Clear Provider filter" })).toBeNull();

    await userEvent.click(trigger("Provider"));
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "All providers",
      "Claude8",
      "Codex25",
    ]);
    await userEvent.click(options[2]);
    expect(state().provider).toBe("codex");
    expect(trigger("Provider")).toHaveTextContent("Codex");

    await userEvent.click(screen.getByRole("button", { name: "Clear Provider filter" }));
    expect(state().provider).toBe("all");
    expect(trigger("Provider")).toHaveTextContent("Provider");
  });

  test("可以多选：确定后才生效，按钮上写第一项和还有几项", async () => {
    render(<Harness />);
    await userEvent.click(trigger("Models"));
    await userEvent.click(screen.getByRole("option", { name: /Alpha/ }));
    await userEvent.click(screen.getByRole("option", { name: /Beta/ }));
    expect(state().models).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(state().models).toEqual(["a", "b"]);
    expect(trigger("Models")).toHaveTextContent("Alpha +1");
  });

  test("「清除筛选」只在有筛选时出现，连搜索词一起清掉", async () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    await userEvent.type(screen.getByRole("searchbox"), "ops");
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(state()).toEqual({ query: "", provider: "all", models: [] });
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  test("选项一多就能搜", async () => {
    render(<Harness many={12} />);
    await userEvent.click(trigger("Provider"));
    fireEvent.change(screen.getByPlaceholderText("Search Provider"), {
      target: { value: "provider 11" },
    });
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  test("放不下的收进「筛选」，手机上只留搜索框和这个按钮", async () => {
    giveWidth(390);
    render(<Harness />);
    expect(screen.queryByRole("combobox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const dialog = await screen.findByRole("dialog", { name: "Filters" });
    // 名字已经写在上面，按钮上写「全部」。
    expect(within(dialog).getByRole("combobox", { name: "Provider" })).toHaveTextContent(
      "All providers",
    );
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Provider" }));
    await userEvent.click(screen.getByRole("option", { name: /Claude/ }));
    expect(state().provider).toBe("claude");
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: /Filters/ })).toHaveTextContent("1");
  });
});
