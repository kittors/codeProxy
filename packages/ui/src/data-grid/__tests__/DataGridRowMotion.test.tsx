import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DataGrid } from "../DataGrid";
import type { DataGridColumn } from "../types";

/**
 * Satin 原生表格增量行调和与 live 动效：
 * - 刷新时留下的行复用原 <tr> DOM 节点（不销毁、不重播入场），只有新行标记入场；
 * - 整组替换（翻页、换筛选）时新行依次交错浮入；
 * - 持续刷新表（rowMotion="live"）里离开的行先原地淡出并 inert，过渡结束后再移除。
 */

type Row = { id: string; name: string };

const COLUMNS: DataGridColumn<Row>[] = [
  { id: "name", header: "Name", width: 160, cell: (row) => row.name },
];
const row = (id: string): Row => ({ id, name: `name-${id}` });

function Grid({ rows, live }: { rows: Row[]; live?: boolean }) {
  return (
    <DataGrid<Row>
      label="Rows"
      columns={COLUMNS}
      rows={rows}
      rowKey={(r) => r.id}
      frame={false}
      rowMotion={live ? "live" : undefined}
    />
  );
}

const body = () => screen.getByRole("table").querySelector("tbody") as HTMLElement;
const rowEl = (id: string) =>
  screen.getByRole("table").querySelector<HTMLElement>(`tr[data-row-key="${id}"]`);
const keys = () =>
  [...screen.getByRole("table").querySelectorAll<HTMLElement>("tbody > tr[data-row-key]")].map(
    (tr) => tr.dataset.rowKey,
  );

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("sn-reduce-motion");
});

describe("DataGrid Satin incremental row motion", () => {
  test("局部刷新保留既有行 DOM 节点，仅新行标记入场", () => {
    const { rerender } = render(<Grid rows={[row("a"), row("b")]} />);
    const tbody = body();
    const a = rowEl("a");
    const b = rowEl("b");

    rerender(<Grid rows={[row("x"), row("a"), row("b")]} />);
    expect(body()).toBe(tbody);
    expect(rowEl("a")).toBe(a);
    expect(rowEl("b")).toBe(b);
    expect(keys()).toEqual(["x", "a", "b"]);
    expect(rowEl("x")).toHaveAttribute("data-entering", "true");
    expect(rowEl("a")).not.toHaveAttribute("data-entering");
    expect(rowEl("b")).not.toHaveAttribute("data-entering");
  });

  test("整组替换为新一页数据时交错标记入场序号", () => {
    const { rerender } = render(<Grid rows={[row("a"), row("b")]} />);
    rerender(<Grid rows={[row("d"), row("e")]} />);
    expect(keys()).toEqual(["d", "e"]);
    expect(rowEl("d")).toHaveAttribute("data-entering", "true");
    expect(rowEl("e")).toHaveAttribute("data-entering", "true");
    expect(rowEl("d")?.style.getPropertyValue("--sn-enter-i")).toBe("0");
    expect(rowEl("e")?.style.getPropertyValue("--sn-enter-i")).toBe("1");
  });

  test("普通表格移除的行立刻离场", () => {
    const { rerender } = render(<Grid rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid rows={[row("a"), row("c")]} />);
    expect(keys()).toEqual(["a", "c"]);
  });

  test("live 持续刷新表离开的行先原地淡出且 inert，过渡后自动移除", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Grid live rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);

    const leaving = rowEl("b");
    expect(leaving).toHaveAttribute("data-leaving", "true");
    expect(leaving).toHaveAttribute("inert");
    expect(rowEl("x")).toHaveAttribute("data-entering", "live");

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(rowEl("b")).toBeInTheDocument();

    act(() => {
      const cell = rowEl("b")!.querySelector("td")!;
      const ev = new Event("animationend", { bubbles: true });
      Object.defineProperty(ev, "animationName", { value: "sn-tbl-live-collapse" });
      cell.dispatchEvent(ev);
    });
    expect(keys()).toEqual(["x", "a", "c"]);
  });

  test("live 表离开的行先收拢再移除，结束后没有残留样式", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Grid live rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);

    const leaving = rowEl("b")!;
    expect(leaving.style.getPropertyValue("--sn-leave-h")).not.toBe("");
    expect(leaving.style.getPropertyValue("--sn-motion-delay")).toBe("120ms");
    expect(rowEl("x")?.style.getPropertyValue("--sn-enter-h")).not.toBe("");

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(rowEl("b")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(keys()).toEqual(["x", "a", "c"]);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    for (const id of ["x", "a", "c"]) {
      const tr = rowEl(id)!;
      expect(tr).not.toHaveAttribute("data-entering");
      expect(tr).not.toHaveAttribute("data-leaving");
      expect(tr).not.toHaveAttribute("style");
    }
  });

  test("普通表不走新分支", () => {
    const { rerender } = render(<Grid rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid rows={[row("x"), row("a"), row("c")]} />);

    expect(keys()).toEqual(["x", "a", "c"]);
    expect(rowEl("b")).toBeNull();
    const entered = rowEl("x")!;
    expect(entered).toHaveAttribute("data-entering", "true");
    expect(entered.style.getPropertyValue("--sn-enter-h")).toBe("");
    expect(entered.style.getPropertyValue("--sn-leave-h")).toBe("");
    expect(entered.style.getPropertyValue("--sn-motion-delay")).toBe("");
  });

  test("减弱动态时立即移除", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    const { rerender } = render(<Grid live rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);

    expect(keys()).toEqual(["x", "a", "c"]);
    expect(rowEl("b")).toBeNull();
    for (const id of ["x", "a", "c"]) {
      const tr = rowEl(id)!;
      expect(tr).not.toHaveAttribute("data-leaving");
      expect(tr).not.toHaveAttribute("data-entering");
      expect(tr).not.toHaveAttribute("inert");
      expect(tr).not.toHaveAttribute("style");
    }
  });

  test("顺序重排保留原 DOM 节点并按新顺序排列", () => {
    const { rerender } = render(<Grid rows={[row("a"), row("b"), row("c")]} />);
    const a = rowEl("a");
    const b = rowEl("b");
    rerender(<Grid rows={[row("b"), row("c"), row("a")]} />);
    expect(keys()).toEqual(["b", "c", "a"]);
    expect(rowEl("a")).toBe(a);
    expect(rowEl("b")).toBe(b);
  });

  test("live 表离开途中再以相同行集合刷新不抛错，离开行留在原位并正常移除", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Grid live rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid live rows={[row("a"), row("c")]} />);
    expect(rowEl("b")).toHaveAttribute("data-leaving", "true");

    const leaving = rowEl("b")!;
    const removed: Node[] = [];
    const observer = new MutationObserver((records) => {
      for (const rec of records) removed.push(...rec.removedNodes);
    });
    observer.observe(body(), { childList: true });

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(() => {
      rerender(<Grid live rows={[row("a"), row("c")]} />);
    }).not.toThrow();
    for (const rec of observer.takeRecords()) removed.push(...rec.removedNodes);
    observer.disconnect();

    expect(keys()).toEqual(["a", "b", "c"]);
    expect(removed).not.toContain(leaving);
    expect(rowEl("b")).toHaveAttribute("data-leaving", "true");

    act(() => {
      vi.advanceTimersByTime(460);
    });
    expect(keys()).toEqual(["a", "c"]);
    for (const id of ["a", "c"]) {
      const tr = rowEl(id)!;
      expect(tr).not.toHaveAttribute("data-leaving");
      expect(tr).not.toHaveAttribute("data-entering");
      expect(tr).not.toHaveAttribute("style");
    }
  });

  test("live 表进场途中再新增一行不搬动既有行节点", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Grid live rows={[row("a"), row("c")]} />);
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);

    const x = rowEl("x")!;
    const a = rowEl("a")!;
    const c = rowEl("c")!;
    const removed: Node[] = [];
    const observer = new MutationObserver((records) => {
      for (const rec of records) removed.push(...rec.removedNodes);
    });
    observer.observe(body(), { childList: true });

    act(() => {
      vi.advanceTimersByTime(200);
    });
    rerender(<Grid live rows={[row("y"), row("x"), row("a"), row("c")]} />);
    const pending = observer.takeRecords();
    for (const rec of pending) removed.push(...rec.removedNodes);
    observer.disconnect();

    expect(keys()).toEqual(["y", "x", "a", "c"]);
    expect(removed).not.toContain(x);
    expect(removed).not.toContain(a);
    expect(removed).not.toContain(c);
  });

  test("live 表收拢与展开途中打开减弱动态时，会同步清掉进场标记和行内变量", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Grid live rows={[row("a"), row("b"), row("c")]} />);
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);

    expect(rowEl("b")).toHaveAttribute("data-leaving", "true");
    expect(rowEl("x")).toHaveAttribute("data-entering", "live");
    expect(rowEl("x")?.style.getPropertyValue("--sn-enter-h")).not.toBe("");

    act(() => {
      vi.advanceTimersByTime(100);
    });
    document.documentElement.classList.add("sn-reduce-motion");
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);

    expect(keys()).toEqual(["x", "a", "c"]);
    expect(rowEl("b")).toBeNull();
    for (const id of ["x", "a", "c"]) {
      const tr = rowEl(id)!;
      expect(tr).not.toHaveAttribute("data-entering");
      expect(tr).not.toHaveAttribute("data-leaving");
      expect(tr).not.toHaveAttribute("inert");
      expect(tr).not.toHaveAttribute("style");
    }

    // 之后关闭减弱动态再刷新，原本进场中的 x 不得重新挂上进场标记。
    document.documentElement.classList.remove("sn-reduce-motion");
    rerender(<Grid live rows={[row("x"), row("a"), row("c")]} />);
    expect(rowEl("x")).not.toHaveAttribute("data-entering");
    expect(rowEl("x")).not.toHaveAttribute("style");
  });
});
