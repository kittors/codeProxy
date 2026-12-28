import { describe, expect, test } from "vitest";
import { PaperMotion, fedAt, feedSeconds, seeded } from "../motion";

const LENGTH = 520;
const FRAME = 1 / 60;

function printed(): PaperMotion {
  const paper = new PaperMotion(seeded("1002609713"));
  paper.print(LENGTH);
  return paper;
}

describe("the receipt paper", () => {
  test("feeds line by line and never backs up or overshoots", () => {
    // 走过头再退回来，或者打完又缩一下，看着就是抖。
    let before = 0;
    for (let at = 0; at < feedSeconds(LENGTH) + 0.5; at += FRAME / 4) {
      const fed = fedAt(at, LENGTH);
      expect(fed).toBeGreaterThanOrEqual(before);
      expect(fed).toBeLessThanOrEqual(LENGTH);
      before = fed;
    }
    expect(before).toBe(LENGTH);
  });

  test("sways after the cut, then comes to rest with the text perfectly flat", () => {
    const paper = printed();
    let swayed = 0;
    let seconds = 0;
    while (paper.step(FRAME)) {
      seconds += FRAME;
      if (!paper.printing) swayed = Math.max(swayed, Math.abs(paper.pose(LENGTH / 2).tilt));
      expect(seconds).toBeLessThan(12);
    }
    expect(swayed).toBeGreaterThan(0.01);
    // 正文那一段停下来就是平的，排在哪就在哪；只有末尾翘着。
    for (const at of [40, 200, 400]) {
      expect(paper.pose(at)).toEqual({ x: 0, y: at, z: 0, tilt: 0, yaw: 0 });
    }
    expect(paper.pose(LENGTH).z).toBeGreaterThan(5);
  });

  test("a breath of air only stirs the curled end", () => {
    const paper = printed();
    paper.settle();
    paper.breathe();
    let stirred = 0;
    while (paper.step(FRAME)) {
      expect(paper.pose(300).tilt).toBe(0);
      stirred = Math.max(stirred, Math.abs(paper.pose(LENGTH).tilt - 0.62));
    }
    expect(stirred).toBeGreaterThan(0.02);
  });

  test("the part still inside the printer stays above the mouth", () => {
    const paper = printed();
    for (let i = 0; i < 20; i += 1) paper.step(FRAME);
    expect(paper.fed).toBeLessThan(LENGTH);
    expect(paper.pose(10).y).toBeLessThan(0);
  });

  test("the same request always prints the same sheet", () => {
    const [a, b] = [printed(), printed()];
    for (let i = 0; i < 90; i += 1) {
      a.step(FRAME);
      b.step(FRAME);
    }
    expect(a.pose(500)).toEqual(b.pose(500));
  });
});
