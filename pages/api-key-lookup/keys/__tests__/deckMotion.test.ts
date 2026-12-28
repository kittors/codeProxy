import { describe, expect, test } from "vitest";
import {
  advance,
  depthAt,
  liftRoom,
  nearest,
  poseOf,
  SHOWN,
  turnBack,
  turnByPull,
  turnsAt,
  type Tag,
} from "../deckMotion";

const tag = (turn: number, depth: number): Tag => ({ id: "a", turn, turnSpeed: 0, depth, depthSpeed: 0 });
const settle = (item: Tag, turns: number, depth: number, count: number) => {
  let frames = 0;
  while (advance(item, turns, depth, count, 1 / 60) && frames < 600) frames += 1;
  return frames;
};

describe("which tag is where", () => {
  test("flipping goes round: the top tag turns once and ends up at the bottom", () => {
    expect([0, 1, 2].map((index) => depthAt(index, 0, 3))).toEqual([0, 1, 2]);
    expect([0, 1, 2].map((index) => depthAt(index, 1, 3))).toEqual([2, 0, 1]);
    expect([0, 1, 2].map((index) => turnsAt(index, 1, 3))).toEqual([1, 0, 0]);
    expect([0, 1, 2].map((index) => turnsAt(index, 4, 3))).toEqual([2, 1, 1]);
  });

  test("going back past the first tag brings the last one round", () => {
    expect([0, 1, 2].map((index) => depthAt(index, -1, 3))).toEqual([1, 2, 0]);
    expect([0, 1, 2].map((index) => turnsAt(index, -1, 3))).toEqual([0, 0, -1]);
  });

  test("a tag is reached the short way round", () => {
    expect(nearest(0, 11, 12)).toBe(-1);
    expect(nearest(0, 5, 12)).toBe(5);
    expect(nearest(14, 1, 12)).toBe(13);
    expect(nearest(3, 3, 12)).toBe(3);
  });
});

describe("how a tag moves", () => {
  test("it lands exactly, in under a second, without swinging past the stack", () => {
    const item = tag(0, 0);
    let highest = 0;
    let frames = 0;
    while (advance(item, 1, 4, 5, 1 / 60) && frames < 600) {
      frames += 1;
      highest = Math.max(highest, item.turn);
    }
    expect(item).toMatchObject({ turn: 1, depth: 4 });
    expect(highest).toBeLessThanOrEqual(1);
    expect(frames).toBeLessThan(60);
  });

  test("changing one's mind halfway carries on from there", () => {
    const item = tag(0, 0);
    for (let frame = 0; frame < 8; frame += 1) advance(item, 1, 4, 5, 1 / 60);
    const halfway = item.turn;
    expect(halfway).toBeGreaterThan(0.05);
    advance(item, 0, 0, 5, 1 / 60);
    expect(Math.abs(item.turn - halfway)).toBeLessThan(0.1);
    settle(item, 0, 0, 5);
    expect(item).toMatchObject({ turn: 0, depth: 0 });
  });

  test("one long stall does not blow the springs up", () => {
    const item = tag(0, 3);
    advance(item, 1, 2, 4, 5);
    expect(item).toMatchObject({ turn: 1, depth: 2 });
  });
});

describe("what it looks like", () => {
  test("the top tag at rest carries no transform, the rest step up behind it", () => {
    expect(poseOf(tag(0, 0), 12)).toMatchObject({ lift: 0, scale: 1, angle: 0, opacity: 1, air: false });
    const poses = [1, 2, 3, 4].map((depth) => poseOf(tag(0, depth), 12));
    for (const [index, pose] of poses.entries()) {
      const above = index === 0 ? poseOf(tag(0, 0), 12) : poses[index - 1];
      expect(pose.lift).toBeGreaterThan(above.lift);
      expect(pose.scale).toBeLessThan(above.scale);
      expect(pose.z).toBeLessThan(above.z);
    }
    expect(poseOf(tag(0, SHOWN + 3), 12).opacity).toBe(0);
  });

  test("in the air it is above the stack on the way out and behind it on the way back", () => {
    const rest = poseOf(tag(0, 0), 5).z;
    expect(poseOf(tag(0.2, 0), 5)).toMatchObject({ angle: 72, back: false, air: true });
    expect(poseOf(tag(0.2, 0), 5).z).toBeGreaterThan(rest);
    expect(poseOf(tag(0.4, 0), 5).back).toBe(true);
    expect(poseOf(tag(0.8, 0), 5).z).toBeLessThan(poseOf(tag(0, 4), 5).z);
  });

  test("the room above fits however many edges show", () => {
    expect(liftRoom(1)).toBe(0);
    expect(liftRoom(2)).toBeGreaterThan(0);
    expect(liftRoom(200)).toBe(liftRoom(SHOWN + 1));
  });

  test("the pinched point follows the finger", () => {
    expect(turnByPull(0, 300)).toBe(0);
    // 拖过一条力臂，牌子正好立起来；两条就躺平在左边。
    expect(turnByPull(300, 300)).toBeCloseTo(0.25);
    expect(turnByPull(600, 300)).toBeCloseTo(0.5);
    expect(turnByPull(5000, 300)).toBeCloseTo(0.5);
    expect(turnBack(0, 300)).toBe(1);
    expect(turnBack(5000, 300)).toBe(0);
  });
});
