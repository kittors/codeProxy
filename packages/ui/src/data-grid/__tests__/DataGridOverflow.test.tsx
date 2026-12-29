import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DataGrid } from "../DataGrid";
import type { DataGridColumn } from "../types";

type Row = { id: string; name: string; tokens: number };

const ROWS: Row[] = Array.from({ length: 12 }, (_, index) => ({
  id: `r${index}`,
  name: `user ${index}`,
  tokens: index,
}));
const COLUMNS: DataGridColumn<Row>[] = [
  { id: "name", header: "Name", width: 340, grow: 1, cell: (row) => row.name },
  {
    id: "tokens",
    header: "Tokens",
    align: "end",
    width: 340,
    sortable: true,
    sortValue: (row) => row.tokens,
    cell: (row) => row.tokens,
  },
];

/** jsdom 没有版面：表格宽 `tableWidth`，视口宽 680，不留内边距时最后一列的排序按钮多伸出 6px。 */
const fakeLayout = (tableWidth: number) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(680);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(tableWidth);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(function (this: Element) {
    const flush = this.closest<HTMLElement>(".sn-tbl-wrap")?.dataset.xOverflow !== "true";
    return Math.max(680, tableWidth + (flush ? 6 : 0));
  });
};

const overflowWhileScrolling = (container: HTMLElement) => {
  const wrap = container.querySelector<HTMLElement>(".sn-tbl-wrap")!;
  const scroller = container.querySelector<HTMLElement>(".sn-tbl-sc")!;
  return Array.from({ length: 4 }, () => {
    fireEvent.scroll(scroller);
    return wrap.dataset.xOverflow;
  });
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("表格的横向溢出标记", () => {
  test("伸出格子的排序按钮不算溢出，滚动时标记不来回翻", () => {
    fakeLayout(680);
    const { container } = render(
      <DataGrid
        label="who"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        frame={false}
        maxHeight="20rem"
      />,
    );
    expect(overflowWhileScrolling(container)).toEqual(["false", "false", "false", "false"]);
  });

  test("表格真的比视口宽时照样标记溢出", () => {
    fakeLayout(900);
    const { container } = render(
      <DataGrid
        label="who"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        frame={false}
        maxHeight="20rem"
      />,
    );
    expect(overflowWhileScrolling(container)).toEqual(["true", "true", "true", "true"]);
  });
});
