import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SearchableCheckboxMultiSelect } from "../SearchableCheckboxMultiSelect";

describe("SearchableCheckboxMultiSelect", () => {
  test("uses an explicit title for ReactNode option labels", () => {
    const title = "ryskt8qjfg@privaterelay.appleid.com";

    render(
      <SearchableCheckboxMultiSelect
        value={[]}
        onChange={() => undefined}
        options={[
          {
            value: "auth-index",
            label: <span>OAuth account</span>,
            searchText: title,
            title,
          },
        ]}
        placeholder="All channels"
        searchPlaceholder="Search channels"
        selectFilteredLabel="Select filtered"
        deselectFilteredLabel="Deselect filtered"
        selectedCountLabel={(count) => `${count} selected`}
        noResultsLabel="No results"
        aria-label="Channel filter"
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Channel filter" }));

    expect(screen.getByText("OAuth account").parentElement).toHaveAttribute("title", title);
  });

  test("keeps checkbox and trailing slots flex-none and grows desktop dropdown via minWidth", () => {
    render(
      <SearchableCheckboxMultiSelect
        value={[]}
        onChange={() => undefined}
        options={[
          {
            value: "m1",
            label: "gpt-6.1-sol-enterprise-preview",
            trailing: <span>42</span>,
          },
        ]}
        placeholder="All models"
        searchPlaceholder="Search models"
        selectFilteredLabel="Select filtered"
        deselectFilteredLabel="Deselect filtered"
        selectedCountLabel={(count) => `${count} selected`}
        noResultsLabel="No results"
        aria-label="Model filter"
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Model filter" }));

    const option = screen.getByRole("option");
    const checkboxSpan = option.children[0] as HTMLElement;
    const labelSpan = option.children[1] as HTMLElement;
    const trailingSpan = option.children[3] as HTMLElement;
    expect(checkboxSpan).toHaveClass("flex-none", "shrink-0");
    expect(labelSpan).toHaveClass("min-w-0", "flex-1", "truncate");
    expect(trailingSpan).toHaveClass("flex-none", "shrink-0");

    const panel = screen.getByRole("listbox", { name: "Model filter" }).closest(".sn-menu") as HTMLElement;
    expect(panel.style.minWidth).toBe("300px");
    expect(panel.style.width).toBe("");
  });

  test("toggles highlighted option with ArrowDown and Enter from the search input", () => {
    const onChange = vi.fn();
    render(
      <SearchableCheckboxMultiSelect
        value={[]}
        onChange={onChange}
        options={[
          { value: "m1", label: "gpt-5" },
          { value: "m2", label: "claude-4" },
        ]}
        placeholder="All models"
        searchPlaceholder="Search models"
        selectFilteredLabel="Select filtered"
        deselectFilteredLabel="Deselect filtered"
        selectedCountLabel={(count) => `${count} selected`}
        noResultsLabel="No results"
        aria-label="Model filter"
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Model filter" }));
    const search = screen.getByPlaceholderText("Search models");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(["m2"]);
  });
});
