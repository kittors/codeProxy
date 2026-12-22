import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { DropdownMenu } from "../DropdownMenu";
import { FormField } from "../Form";
import { MultiSelect } from "../MultiSelect";
import { SearchableSelect } from "../SearchableSelect";
import { Select } from "../Select";

const options = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
];

describe("Select", () => {
  test("stretches the default trigger to the container width", () => {
    render(<Select value="off" onChange={() => undefined} options={options} aria-label="Mode" />);

    expect(screen.getByRole("combobox", { name: "Mode" })).toHaveClass("w-full");
  });

  test("keeps the chip variant compact", () => {
    render(
      <Select
        value="off"
        onChange={() => undefined}
        options={options}
        aria-label="Mode"
        variant="chip"
      />,
    );

    expect(screen.getByRole("combobox", { name: "Mode" })).not.toHaveClass("w-full");
  });

  test("allows compact default-style selects in toolbars", () => {
    render(
      <Select
        value="off"
        onChange={() => undefined}
        options={options}
        aria-label="Mode"
        fullWidth={false}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Mode" })).not.toHaveClass("w-full");
  });

  test("keeps truncate on plain string labels while letting multiline rich ReactNode labels expand naturally", () => {
    render(
      <Select
        value="rich"
        onChange={() => undefined}
        aria-label="Proxy"
        options={[
          { value: "", label: "No proxy" },
          {
            value: "rich",
            label: (
              <span data-option-multiline="">
                <span>US West Residential</span>
                <span>Probe failed: upstream dial timeout</span>
              </span>
            ),
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Proxy" }));

    const singleLine = screen.getByRole("option", { name: "No proxy" });
    expect(singleLine).not.toHaveClass("items-center");
    expect(singleLine.querySelector("span")).toHaveClass("min-w-0", "flex-1", "truncate");

    const rich = screen.getByRole("option", { name: /US West Residential/i });
    const richLabelSlot = rich.firstElementChild as HTMLElement;
    expect(richLabelSlot).toHaveClass("min-w-0", "flex-1");
    expect(richLabelSlot).not.toHaveClass("truncate");
    expect(rich.querySelector("[data-option-multiline]")).toBeInTheDocument();
    expect(rich.querySelector(".sn-option-check")).toBeInTheDocument();
  });

  test("constrains vertical FormField control width and exposes full trigger title for long labels", () => {
    const longLabel = "袁蔚 / 曹俊涛 (sk-b1•••••••••••••••8o1)";
    const { container } = render(
      <FormField label="Target">
        <Select
          value="k1"
          onChange={() => undefined}
          aria-label="Target"
          options={[{ value: "k1", label: longLabel }]}
        />
      </FormField>,
    );

    const formControl = container.querySelector('[data-slot="form-control"]');
    expect(formControl).toHaveClass("min-w-0", "w-full");

    const trigger = screen.getByRole("combobox", { name: "Target" });
    expect(trigger).toHaveClass("min-w-0", "max-w-full", "w-full");
    expect(trigger).toHaveAttribute("title", longLabel);
  });
});

describe("SearchableSelect", () => {
  test("keeps icon, trailing, and check slots non-growing so labels get the full remaining width", () => {
    render(
      <SearchableSelect
        value="a"
        onChange={() => undefined}
        aria-label="Tenant"
        options={[
          {
            value: "a",
            label: "无境科技测试环境",
            icon: <svg data-testid="opt-icon" />,
            trailing: <span data-testid="opt-trailing">12</span>,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Tenant" }));

    const option = screen.getByRole("option");
    const directSpans = Array.from(option.children).filter((child) => child.tagName === "SPAN");
    expect(directSpans).toHaveLength(4);
    expect(directSpans[0]).toHaveClass("flex-none", "shrink-0");
    expect(directSpans[1]).toHaveClass("min-w-0", "flex-1", "truncate");
    expect(directSpans[2]).toHaveClass("flex-none", "shrink-0");
    expect(directSpans[3]).toHaveClass("ml-auto", "flex-none", "shrink-0");
  });

  test("supports keyboard ArrowDown/ArrowUp/Enter navigation and marks selected row with sn-sel", () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect
        value="a"
        onChange={onChange}
        aria-label="Tenant"
        searchPlaceholder="Search tenant"
        options={[
          { value: "a", label: "土豆服务器" },
          { value: "b", label: "无境科技" },
          { value: "c", label: "美微智造" },
        ]}
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Tenant" });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });

    const input = screen.getByPlaceholderText("Search tenant");
    expect(screen.getByRole("option", { name: "土豆服务器" })).toHaveClass("sn-sel", "sn-hl");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "无境科技" })).toHaveClass("sn-hl");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("b");
  });

  test("virtualizes large option lists and supports multi-token local filtering", () => {
    const onChange = vi.fn();
    const largeOptions = Array.from({ length: 500 }, (_, i) => ({
      value: `key-${i}`,
      label: `用户${i} / Key-${i} (sk-${String(i).padStart(4, "0")}••••9999)`,
      searchText: `user_${i} key_${i} suffix_${i}`,
    }));

    render(
      <SearchableSelect
        value="key-0"
        onChange={onChange}
        fullWidth
        aria-label="Large keys"
        searchPlaceholder="Search keys"
        options={largeOptions}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Large keys" }));

    const renderedBeforeFilter = screen.getAllByRole("option");
    expect(renderedBeforeFilter.length).toBeGreaterThan(0);
    expect(renderedBeforeFilter.length).toBeLessThan(60);

    const input = screen.getByPlaceholderText("Search keys");
    fireEvent.change(input, { target: { value: "user_345 suffix_345" } });
    const filteredOptions = screen.getAllByRole("option");
    expect(filteredOptions).toHaveLength(1);
    expect(filteredOptions[0]).toHaveTextContent("用户345 / Key-345");

    fireEvent.click(filteredOptions[0]);
    expect(onChange).toHaveBeenCalledWith("key-345");
  });

  test("supports remote search mode, fallback trigger label, and pagination load more", () => {
    const onSearchChange = vi.fn();
    const onLoadMore = vi.fn();

    render(
      <SearchableSelect
        value="key-selected-not-in-page"
        onChange={() => undefined}
        fullWidth
        aria-label="Remote keys"
        searchPlaceholder="Remote search"
        filterMode="remote"
        onSearchChange={onSearchChange}
        hasMore
        onLoadMore={onLoadMore}
        totalCount={260}
        selectedOptionFallback={{
          value: "key-selected-not-in-page",
          label: "曹俊涛 (sk-b1••••8o1)",
          triggerLabel: "袁蔚 / 曹俊涛 (sk-b1••••8o1)",
        }}
        options={[
          { value: "key-1", label: "Key One" },
          { value: "key-2", label: "Key Two" },
        ]}
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Remote keys" });
    expect(trigger).toHaveTextContent("袁蔚 / 曹俊涛 (sk-b1••••8o1)");
    expect(trigger).toHaveAttribute("title", "袁蔚 / 曹俊涛 (sk-b1••••8o1)");

    fireEvent.click(trigger);
    const input = screen.getByPlaceholderText("Remote search");
    fireEvent.change(input, { target: { value: "caojuntao" } });
    expect(onSearchChange).toHaveBeenCalledWith("caojuntao");
    // Remote mode must not locally filter out server-returned items.
    expect(screen.getAllByRole("option")).toHaveLength(2);

    const loadMoreBtn = screen.getByRole("button", { name: /Load|加载更多/i });
    expect(loadMoreBtn).toBeInTheDocument();
    fireEvent.click(loadMoreBtn);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  test("stretches default SearchableSelect to full width while keeping ghost compact", () => {
    const { unmount } = render(
      <SearchableSelect
        value=""
        onChange={() => undefined}
        placeholder="Pick one"
        aria-label="Default searchable"
        options={options}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Default searchable" });
    expect(trigger).toHaveClass("w-full", "font-normal", "sn-select-trigger");
    expect(screen.getByText("Pick one")).toHaveClass("text-[var(--sn-label3)]");
    unmount();

    render(
      <SearchableSelect
        value="off"
        onChange={() => undefined}
        variant="ghost"
        aria-label="Ghost searchable"
        options={options}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Ghost searchable" })).not.toHaveClass("w-full");
  });
});

describe("MultiSelect", () => {
  test("exposes listbox/option semantics and supports keyboard toggle", () => {
    const onChange = vi.fn();
    render(
      <MultiSelect
        value={[]}
        onChange={onChange}
        aria-label="Models"
        selectAllLabel="All models"
        options={[
          { value: "gpt-5", label: "gpt-5" },
          { value: "claude-4", label: "claude-4" },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Models" }));
    expect(screen.getByRole("listbox", { name: "Models" })).toBeInTheDocument();

    const searchInput = screen.getByRole("textbox");
    fireEvent.keyDown(searchInput, { key: "ArrowDown" });
    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(["gpt-5"]);
  });

  test("virtualizes large option lists in MultiSelect", () => {
    const largeModels = Array.from({ length: 200 }, (_, i) => ({
      value: `model-${i}`,
      label: `vendor/model-${i}`,
    }));
    render(
      <MultiSelect
        value={[]}
        onChange={() => undefined}
        aria-label="Many models"
        selectAllLabel="All models"
        options={largeModels}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Many models" }));
    // 1 "All models" row + virtual window rows (much fewer than 201 total)
    const rendered = screen.getAllByRole("option");
    expect(rendered.length).toBeGreaterThan(2);
    expect(rendered.length).toBeLessThan(60);
  });
});

describe("DropdownMenu keyboard navigation", () => {
  test("ArrowUp focuses the last enabled menuitem on first navigation", () => {
    render(
      <DropdownMenu.Root>
        <DropdownMenu.Trigger>Actions</DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content>
            <DropdownMenu.Item>First</DropdownMenu.Item>
            <DropdownMenu.Item>Second</DropdownMenu.Item>
            <DropdownMenu.Item>Third</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Actions" }));
    fireEvent.keyDown(document, { key: "ArrowUp" });
    const third = screen.getByRole("menuitem", { name: "Third" });
    expect(document.activeElement).toBe(third);
    // Menu items use adaptive height rather than hard-locked !h-8 so rich content never clips.
    expect(third.className).not.toMatch(/!h-\d/);
  });
});
