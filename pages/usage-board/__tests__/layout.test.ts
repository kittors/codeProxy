import { describe, expect, test } from "vitest";
import type { DayBoard } from "../model/board";
import { coarsen, daySpans } from "../model/spans";
import { treemap } from "../model/treemap";
import { whoTable } from "../model/whoTable";
import { openBook } from "../model/board";
import { board, consumers } from "./fixtures";

describe("一列是几天", () => {
  test("一个月以内一天一列", () => {
    expect(daySpans(30)).toHaveLength(30);
    expect(daySpans(30)[29]).toEqual({ from: 29, to: 29 });
  });

  test("更长时一周一列，从今天往回数，零头留给最早那列", () => {
    const spans = daySpans(90);
    expect(spans).toHaveLength(13);
    expect(spans.at(-1)).toEqual({ from: 83, to: 89 });
    expect(spans[0]).toEqual({ from: 0, to: 5 });
    // 首尾相接，不漏一天。
    spans.slice(1).forEach((span, index) => expect(span.from).toBe(spans[index].to + 1));
  });

  test("合成一周后写平均每天：没有读数的日子不算，整周没有才是空", () => {
    const days = Array.from({ length: 35 }, (_, index) => `d${index}`);
    const values = days.map((_, index) => (index < 7 ? null : index < 14 && index > 8 ? null : 14));
    const daily: DayBoard = {
      days,
      totals: values,
      rows: [
        {
          id: "a",
          kind: "account",
          label: "a",
          values,
          parts: values.map((v) => v ?? 0),
          total: 1,
        },
      ],
    };
    const weekly = coarsen(daily, daySpans(35));
    expect(weekly.days).toEqual(["d0", "d7", "d14", "d21", "d28"]);
    expect(weekly.totals).toEqual([null, 14, 14, 14, 14]);
    expect(weekly.rows[0].values).toEqual([null, 14, 14, 14, 14]);
    expect(weekly.rows[0].parts).toEqual([0, 14, 14, 14, 14]);
    expect(weekly.rows[0].total).toBe(1);
  });
});

describe("占比方块图", () => {
  test("面积等于占比，不重叠、不出框", () => {
    const weights = [0.4, 0.25, 0.15, 0.1, 0.06, 0.04];
    const tiles = treemap(weights, 300, 200);
    tiles.forEach((tile, index) => {
      expect(tile.width * tile.height).toBeCloseTo(weights[index] * 60_000, 3);
      expect(tile.x).toBeGreaterThanOrEqual(-1e-6);
      expect(tile.x + tile.width).toBeLessThanOrEqual(300 + 1e-6);
      expect(tile.y + tile.height).toBeLessThanOrEqual(200 + 1e-6);
      for (const other of tiles.slice(index + 1)) {
        const overlapX =
          Math.min(tile.x + tile.width, other.x + other.width) - Math.max(tile.x, other.x);
        const overlapY =
          Math.min(tile.y + tile.height, other.y + other.height) - Math.max(tile.y, other.y);
        expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(1e-6);
      }
    });
  });

  test("没有地方或没有用量时不画", () => {
    expect(treemap([1], 0, 100)).toEqual([]);
    expect(treemap([0, 0], 100, 100)).toEqual([]);
  });
});

test("完整名单把四个指标都列出来，占比按当前指标算", () => {
  const book = openBook(board(), consumers(), null);
  const rows = whoTable(book, "accounts", "cost", { row: null, span: null });
  const total = rows.reduce((sum, row) => sum + row.fraction, 0);
  expect(total).toBeCloseTo(1);
  expect(rows[0].amounts.cost).toBeGreaterThanOrEqual(rows[1].amounts.cost ?? 0);
  expect(rows.every((row) => (row.amounts.requests ?? 0) > 0)).toBe(true);
});
