import { describe, expect, test } from "vitest";
import { easePalette, parseHex, traceSurface, type WaterPalette } from "../waterPainter";

const flat = (value: number): WaterPalette => ({
  back: [value, value, value],
  a: [value, value, value],
  b: [value, value, value],
  c: [value, value, value],
  shine: [value, value, value],
  crest: [value, value, value],
});

describe("water painter", () => {
  test("the surface runs wall to wall through the midpoints", () => {
    const calls: unknown[][] = [];
    const pen = {
      moveTo: (...at: number[]) => calls.push(["M", ...at]),
      lineTo: (...at: number[]) => calls.push(["L", ...at]),
      quadraticCurveTo: (...at: number[]) => calls.push(["Q", ...at]),
    };
    traceSurface(pen, [0, 10, 0], 100);
    expect(calls).toEqual([
      ["M", 0, 0],
      ["Q", 50, 10, 75, 5],
      ["L", 100, 0],
    ]);
  });

  test("reads the hex colours written in the stylesheet", () => {
    expect(parseHex(" #2f7bff")).toEqual([47, 123, 255]);
    expect(parseHex("")).toEqual([0, 0, 0]);
  });

  test("a colour change settles exactly on the new colour, then reports nothing left to do", () => {
    const palette = flat(0);
    const goal = flat(200);
    expect(easePalette(palette, goal, 0.1)).toBeCloseTo(180);
    for (let i = 0; i < 120; i += 1) easePalette(palette, goal, 0.1);
    expect(palette).toEqual(goal);
    expect(easePalette(palette, goal, 0.1)).toBe(0);
  });
});
