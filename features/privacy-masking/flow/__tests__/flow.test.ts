import { describe, expect, test } from "vitest";
import { blendHue } from "../color";
import { along, bandAt, bend, layBands, pickWeighted, timeAt } from "../geometry";
import { REST, formatShare, toNodes } from "../nodes";

const count = (name: string, places: number) => ({ name, places, requests: 1 });
const build = (items: ReturnType<typeof count>[], shown: number, selected?: string) =>
  toNodes(
    items,
    shown,
    (item) => item.name,
    (n) => `+${n}`,
    selected,
  );

const ends = (band: { gate: number; gateHalf: number }) => [
  band.gate - band.gateHalf,
  band.gate + band.gateHalf,
];

describe("flow bands", () => {
  test("get wider with their share, stay visible and fit the icon at the node", () => {
    const bands = layBands([9000, 900, 1], [25, 75, 125], 0, 200);
    expect(bands[0].gateHalf).toBeGreaterThan(bands[1].gateHalf);
    expect(bands[1].gateHalf).toBeGreaterThan(bands[2].gateHalf);
    for (const band of bands) {
      expect(band.gateHalf * 2).toBeGreaterThanOrEqual(5);
      expect(band.half * 2).toBeGreaterThanOrEqual(5);
      expect(band.half * 2).toBeLessThanOrEqual(34);
    }
  });

  test("fill the glass from end to end without overlapping", () => {
    const bands = layBands([5, 3, 2], [25, 75, 125], 10, 180);
    expect(ends(bands[0])[0]).toBeCloseTo(10);
    expect(ends(bands[2])[1]).toBeCloseTo(190);
    for (let index = 1; index < bands.length; index += 1)
      expect(ends(bands[index])[0]).toBeGreaterThan(ends(bands[index - 1])[1]);
  });

  test("a spot on the glass belongs to the band it falls in, or the nearest one", () => {
    const bands = layBands([5, 3, 2], [25, 75, 125], 10, 180);
    bands.forEach((band, index) => expect(bandAt(bands, band.gate)).toBe(index));
    expect(bandAt(bands, 0)).toBe(0);
    expect(bandAt(bands, 500)).toBe(2);
    expect(bandAt([], 10)).toBe(-1);
  });

  test("a curve starts and ends where it should, and time follows distance", () => {
    expect(bend(10, 90, 0)).toBe(10);
    expect(bend(10, 90, 1)).toBe(90);
    for (const u of [0, 37, 120, 239, 240])
      expect(along(0, 240, timeAt(0, 240, u))).toBeCloseTo(u, 1);
  });

  test("picks by weight and gives up when nothing can be picked", () => {
    expect(pickWeighted([1, 0, 3], 0)).toBe(0);
    expect(pickWeighted([1, 0, 3], 0.3)).toBe(2);
    expect(pickWeighted([1, 0, 3], 0.999)).toBe(2);
    expect(pickWeighted([0, 0], 0.5)).toBe(-1);
  });
});

describe("flow colours", () => {
  test("keep both ends and go round the hue instead of through grey", () => {
    const orange: [number, number, number] = [217, 119, 87];
    const blue: [number, number, number] = [63, 139, 255];
    const near = (a: number[], b: number[]) =>
      a.forEach((value, index) => expect(Math.abs(value - b[index])).toBeLessThanOrEqual(1));
    near(blendHue(orange, blue, 0), orange);
    near(blendHue(orange, blue, 1), blue);
    const middle = blendHue(orange, blue, 0.5);
    expect(Math.max(...middle) - Math.min(...middle)).toBeGreaterThan(60);
  });
});

describe("flow nodes", () => {
  const many = Array.from({ length: 12 }, (_, index) => count(`c${index}`, 100 - index));

  test("everything shows when it fits", () => {
    expect(build(many.slice(0, 5), 5).map((node) => node.id)).toEqual([
      "c0",
      "c1",
      "c2",
      "c3",
      "c4",
    ]);
  });

  test("the rest folds into one node that still knows what is inside", () => {
    const nodes = build(many, 5);
    expect(nodes.map((node) => node.id)).toEqual(["c0", "c1", "c2", "c3", REST]);
    expect(nodes[4]).toMatchObject({ label: "+8" });
    expect(nodes[4].rest).toHaveLength(8);
    expect(nodes.reduce((sum, node) => sum + node.share, 0)).toBeCloseTo(100);
  });

  test("a filtered node comes out of the fold so the picture shows what is filtered", () => {
    const nodes = build(many, 5, "c9");
    expect(nodes.map((node) => node.id)).toEqual(["c0", "c1", "c2", "c9", REST]);
    expect(nodes[4].rest?.map((node) => node.id)).toContain("c3");
    expect(nodes[4].rest?.map((node) => node.id)).not.toContain("c9");
  });

  test("a sliver is not written as zero", () => {
    expect(formatShare(0.2)).toBe("<1%");
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(61.6)).toBe("62%");
  });
});
