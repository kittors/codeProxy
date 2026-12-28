import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { DataGrid, type DataGridColumn } from "..";

interface Node {
  id: string;
  children?: Node[];
}

const ROWS: Node[] = [
  { id: "runtime", children: [{ id: "monitor" }, { id: "logs" }] },
  { id: "system" },
];
const COLUMNS: DataGridColumn<Node>[] = [
  { id: "name", header: "Name", width: 200, cell: (row) => <span>{row.id}</span> },
];

function Tree() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(["runtime"]));
  return (
    <DataGrid
      label="Menus"
      rows={ROWS}
      columns={COLUMNS}
      rowKey={(row) => row.id}
      expandedKeys={open}
      onExpandedKeysChange={setOpen}
    />
  );
}

const rowOf = (name: string) => screen.getByText(name).closest("tr");

describe("DataGrid 树形行", () => {
  test("行带 children 就画成树，收起时下级的行还在页面里，只是藏起来", async () => {
    const user = userEvent.setup();
    render(<Tree />);
    expect(rowOf("monitor")).toHaveAttribute("data-lv", "1");
    expect(rowOf("monitor")).not.toHaveAttribute("hidden");
    const monitor = rowOf("monitor");

    await user.click(screen.getByRole("button", { name: "Collapse" }));
    // 同一个节点：靠它原地淡出、被下面的行盖住，换成新节点就又会跳。
    await expect.poll(() => rowOf("monitor")?.hidden).toBe(true);
    expect(rowOf("monitor")).toBe(monitor);
    expect(rowOf("system")).not.toHaveAttribute("hidden");

    await user.click(screen.getByRole("button", { name: "Expand" }));
    expect(rowOf("monitor")).not.toHaveAttribute("hidden");
    expect(rowOf("runtime")).toHaveAttribute("aria-expanded", "true");
  });
});
