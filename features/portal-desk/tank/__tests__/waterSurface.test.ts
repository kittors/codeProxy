import { describe, expect, test } from "vitest";
import {
  createSurface,
  curveThrough,
  pushSurface,
  stepSurface,
  surfaceAt,
  tiltSurface,
  waterline,
} from "../waterSurface";

describe("water surface", () => {
  test("a push starts where it lands, travels to both walls and dies down", () => {
    const surface = createSurface();
    pushSurface(surface, 0.5, 12);
    stepSurface(surface);
    expect(surfaceAt(surface, 0.5)).toBeGreaterThan(5);
    expect(surfaceAt(surface, 0)).toBe(0);

    let reachedLeft = 0;
    let reachedRight = 0;
    let peak = 0;
    let energy = Number.POSITIVE_INFINITY;
    for (let frame = 0; frame < 1200; frame += 1) {
      energy = stepSurface(surface);
      reachedLeft = Math.max(reachedLeft, Math.abs(surfaceAt(surface, 0)));
      reachedRight = Math.max(reachedRight, Math.abs(surfaceAt(surface, 1)));
      peak = Math.max(peak, ...surface.y.map(Math.abs));
    }
    expect(reachedLeft).toBeGreaterThan(1);
    expect(reachedRight).toBeCloseTo(reachedLeft, 1);
    // 弹簧系数调过头会越荡越高，这里守住它。
    expect(peak).toBeLessThan(60);
    expect(energy).toBeLessThan(0.05);
  });

  test("tilting raises one side by as much as it lowers the other", () => {
    const surface = createSurface();
    tiltSurface(surface, 4);
    stepSurface(surface);
    expect(surfaceAt(surface, 0)).toBeLessThan(0);
    expect(surfaceAt(surface, 1)).toBeCloseTo(-surfaceAt(surface, 0), 5);
    expect(surfaceAt(surface, 0.5)).toBeCloseTo(0, 5);
  });

  test("positions outside the tank read the nearest wall", () => {
    const surface = createSurface(3);
    surface.y.set([1, 2, 5]);
    expect(surfaceAt(surface, -1)).toBe(1);
    expect(surfaceAt(surface, 0.75)).toBeCloseTo(3.5);
    expect(surfaceAt(surface, 2)).toBe(5);
  });

  test("the curve runs wall to wall", () => {
    expect(curveThrough([0, 10, 0], 100)).toBe("0.0 0.0Q50.0 10.0 75.0 5.0L100.0 0.0");
  });

  test("an empty tank keeps a skin of water, a full one keeps air on top", () => {
    expect(waterline(0)).toBeGreaterThan(0);
    expect(waterline(1)).toBeLessThan(0.85);
    expect(waterline(3)).toBe(waterline(1));
    expect(waterline(0.5)).toBeGreaterThan(waterline(0.4));
  });
});
