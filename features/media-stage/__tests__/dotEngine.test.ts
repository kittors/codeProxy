import { describe, expect, test, vi } from "vitest";
import { DotEngine } from "../dotEngine";
import { fitRatio, parseRatio } from "../geometry";

const EVEN = { top: 40, right: 20, bottom: 40, left: 20 };

function run(engine: DotEngine, ms: number) {
  let more = true;
  for (let at = 0; at < ms; at += 16) more = engine.step(16);
  return more;
}

function makeEngine(ratio: number | null = null) {
  const engine = new DotEngine();
  engine.inset = EVEN;
  engine.ratio = ratio;
  engine.resize(480, 432);
  engine.step(0);
  return engine;
}

describe("画幅", () => {
  test.each([
    ["16:9", 16 / 9],
    ["1024x1536", 1024 / 1536],
    ["2160 × 3840", 2160 / 3840],
  ])("%s 认得出来", (text, ratio) => {
    expect(parseRatio(text)).toBeCloseTo(ratio);
  });

  test.each(["auto", "", undefined, null, "0x10", "1K"])("%s 没有固定的形状", (text) => {
    expect(parseRatio(text)).toBeNull();
  });

  test("按比例放进框里并居中", () => {
    const box = { x: 20, y: 40, w: 440, h: 352 };
    expect(fitRatio(box, 1)).toEqual({ x: 64, y: 40, w: 352, h: 352 });
    expect(fitRatio(box, 8)).toEqual({ x: 20, y: 188.5, w: 440, h: 55 });
    expect(fitRatio(box, null)).toEqual(box);
  });
});

describe("成品显示在哪", () => {
  test("只缩不放：小图按原尺寸居中，和 object-contain 一致", () => {
    const engine = makeEngine();
    expect(engine.rectFor({ w: 1024, h: 1024 })).toEqual({ x: 64, y: 40, w: 352, h: 352 });
    expect(engine.rectFor({ w: 64, h: 64 })).toEqual({ x: 208, y: 184, w: 64, h: 64 });
  });

  test("画布还没有尺寸时不画", () => {
    expect(new DotEngine().rectFor({ w: 10, h: 10 })).toBeNull();
  });
});

describe("什么时候停", () => {
  test("空着时一直呼吸，但进入慢速；换了比例要等画幅停稳", () => {
    const engine = makeEngine(1);
    run(engine, 1200);
    expect(engine.calm).toBe(true);
    engine.ratio = 16 / 9;
    expect(engine.step(16)).toBe(true);
    expect(engine.calm).toBe(false);
    run(engine, 1200);
    expect(engine.calm).toBe(true);
  });

  test("成品长出来以后告诉外面一次，然后一帧都不再画", () => {
    const engine = makeEngine(1);
    engine.setMode("busy");
    expect(run(engine, 1000)).toBe(true);
    const done = vi.fn();
    const rect = engine.rectFor({ w: 1024, h: 1024 });
    if (!rect) throw new Error("no rect");
    engine.subject = { w: 1024, h: 1024 };
    engine.setMode("still");
    engine.develop(rect, null, done);
    run(engine, 600);
    expect(done).not.toHaveBeenCalled();
    expect(run(engine, 3000)).toBe(false);
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("减弱动态时直接到最后的样子", () => {
    const engine = makeEngine(1);
    engine.setMode("busy");
    const done = vi.fn();
    const rect = engine.rectFor({ w: 1024, h: 1024 });
    if (!rect) throw new Error("no rect");
    engine.setMode("still");
    engine.develop(rect, null, done);
    engine.settle();
    expect(done).toHaveBeenCalledTimes(1);
    expect(engine.step(0)).toBe(false);
  });
});
