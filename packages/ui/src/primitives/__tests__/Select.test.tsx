import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { DropdownMenu } from "../DropdownMenu";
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
