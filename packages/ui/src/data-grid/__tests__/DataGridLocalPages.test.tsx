import i18n from "@code-proxy/i18n";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test } from "vitest";
import { DataGrid } from "../DataGrid";
import type { DataGridColumn } from "../types";

interface Row {
  id: string;
  name: string;
}

const COLUMNS: DataGridColumn<Row>[] = [
  { id: "name", header: "Name", sortable: true, cell: (row) => row.name },
];
const make = (count: number, prefix = "row"): Row[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${index}`,
    name: `${prefix} ${String(index).padStart(3, "0")}`,
  }));
const tr = (key: string, options?: Record<string, unknown>) => i18n.t(key, options) as string;
const drawn = () =>
  screen.getAllByRole("row").filter((row) => row.hasAttribute("data-row-key"));
const firstKey = () => drawn()[0].getAttribute("data-row-key");

function Grid({ rows, localPages }: { rows: Row[]; localPages?: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  return (
    <>
      <output>{selected.size}</output>
      <DataGrid
        label="Local pages"
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        selectable
        selectedKeys={selected}
        onSelectedKeysChange={setSelected}
        localPages={localPages}
      />
    </>
  );
}

const next = () => screen.queryByRole("button", { name: tr("data_grid.next_page") });

describe("DataGrid 一次拿全的长列表", () => {
  test("一页放得下就不出分页条", () => {
    render(<Grid rows={make(50)} />);
    expect(drawn()).toHaveLength(50);
    expect(next()).toBeNull();
  });

  test("超过一页只画眼前这一页，翻页换成下一批", async () => {
    render(<Grid rows={make(120)} />);
    expect(drawn()).toHaveLength(50);
    await userEvent.click(next()!);
    expect(firstKey()).toBe("row-50");
  });

  test("少一条还留在原来那页，换了一批内容回到第一页", async () => {
    const rows = make(120);
    const view = render(<Grid rows={rows} />);
    await userEvent.click(next()!);
    view.rerender(<Grid rows={rows.filter((row) => row.id !== "row-7")} />);
    expect(firstKey()).toBe("row-51");
    view.rerender(<Grid rows={make(90, "found")} />);
    expect(firstKey()).toBe("found-0");
  });

  test("全选只选这一页，再点「选中全部」才选上所有行", async () => {
    render(<Grid rows={make(120)} />);
    await userEvent.click(screen.getByRole("checkbox", { name: tr("data_grid.select_page") }));
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("50");
    await userEvent.click(
      screen.getByRole("button", { name: tr("data_grid.select_all_rows", { count: 120 }) }),
    );
    expect(document.querySelector("output")).toHaveTextContent("120");
    expect(
      screen.queryByRole("button", { name: tr("data_grid.select_all_rows", { count: 120 }) }),
    ).toBeNull();
  });

  test("外层有能聚焦的容器时，用鼠标也选得上每页条数", async () => {
    // 页面主区、弹窗都是这种容器：按下鼠标焦点落到它身上，下拉不能因此先关掉。
    render(
      <main tabIndex={-1}>
        <Grid rows={make(120)} />
      </main>,
    );
    const user = userEvent.setup();
    const size = screen.getByRole("combobox", { name: tr("data_grid.rows_per_page") });
    await user.click(size);
    const option = screen.getByRole("option", {
      name: tr("data_grid.page_size_option", { count: 100 }),
    });
    await user.pointer({ keys: "[MouseLeft>]", target: option });
    expect(size).toHaveAttribute("aria-expanded", "true");
    await user.pointer({ keys: "[/MouseLeft]", target: option });
    expect(drawn()).toHaveLength(100);
  });

  test("关掉以后全部画出来", () => {
    render(<Grid rows={make(80)} localPages={false} />);
    expect(drawn()).toHaveLength(80);
  });
});
