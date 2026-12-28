import { describe, expect, test } from "vitest";
import { CODE, guardOf } from "../guilloche";

describe("the guilloche on a key tag", () => {
  test("one key always gets the same print, two keys never share one", () => {
    expect(guardOf("key-1")).toEqual(guardOf("key-1"));
    const prints = Array.from({ length: 200 }, (_, index) => {
      const { rings, code } = guardOf(`key-${index}`);
      return JSON.stringify([rings.map((ring) => ring.turns), code]);
    });
    expect(new Set(prints).size).toBe(200);
  });

  test("the rosette stays on its canvas", () => {
    const numbers = guardOf("key-1").rings.flatMap((ring) =>
      (ring.path.match(/[\d.]+/g) ?? []).map(Number),
    );
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(9);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(191);
  });

  test("the little code is framed on two sides", () => {
    const { code } = guardOf("key-1");
    for (let at = 0; at < CODE; at += 1) {
      expect(code).toContain(`M0 ${at}h`);
      expect(code).toContain(`M${at} ${CODE - 1}h`);
    }
  });
});
