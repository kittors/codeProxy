import { describe, expect, test } from "vitest";
import {
  advance,
  depthAt,
  fanRoom,
  follow,
  leanOf,
  LOOK,
  nearest,
  poseOf,
  REST,
  SHOWN,
  turnBack,
  turnByPull,
  turnsAt,
  viewAt,
  type Tag,
} from "../deckMotion";

const tag = (turn: number, depth: number): Tag => ({
  id: "a",
  side: 1,
  loose: 0,
  turn,
  turnSpeed: 0,
  depth,
  depthSpeed: 0,
});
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
  test("the top tag at rest is straight, the rest fan out behind it round the ring", () => {
    expect(poseOf(tag(0, 0), 12)).toMatchObject({
      tilt: 0,
      angle: 0,
      length: 1,
      opacity: 1,
      air: false,
    });
    const down = [0, 1, 3, 5].map((depth) => poseOf(tag(0, depth), 12));
    for (const [index, pose] of down.slice(1).entries()) {
      expect(pose.tilt).toBeGreaterThan(down[index].tilt);
      expect(pose.z).toBeLessThan(down[index].z);
      expect(pose.under).toBe(true);
    }
    const up = poseOf({ ...tag(0, 3), side: -1 }, 12);
    expect(up.tilt).toBeLessThan(0);
    expect(-up.tilt).toBeLessThan(down[2].tilt);
    expect(poseOf(tag(0, SHOWN + 3), 12).opacity).toBe(0);
  });

  test("the loose end recedes further with every tag behind, and gets less light", () => {
    expect(poseOf(tag(0, 0), 12)).toMatchObject({ away: 0, dip: 0, shade: 0 });
    const behind = [1, 2, 3, 4, 5].map((depth) => poseOf(tag(0, depth), 12));
    for (const [index, pose] of behind.slice(1).entries()) {
      expect(pose.away).toBeGreaterThan(behind[index].away);
      expect(pose.dip).toBeGreaterThan(behind[index].dip);
      expect(pose.shade).toBeGreaterThan(behind[index].shade);
    }
  });

  test("the stack is seen from the side at rest and turns to face the pointer", () => {
    const middle = viewAt(0, 0);
    expect(middle.pitch).toBeLessThan(REST.pitch / 2);
    expect(middle.yaw).toBeLessThan(REST.yaw / 2);
    // 指着哪边，哪边往后退：右边是 yaw 变大，下边是 pitch 变小。
    expect(viewAt(1, 0).yaw).toBeGreaterThan(middle.yaw);
    expect(viewAt(0, 1).pitch).toBeLessThan(middle.pitch);
    expect(viewAt(9, 9)).toEqual(viewAt(1, 1));
  });

  test("the view settles exactly where it was asked to", () => {
    const spring = { at: REST.yaw, speed: 0 };
    let frames = 0;
    while (follow(spring, 1, LOOK, 1 / 60) && frames < 600) frames += 1;
    expect(spring).toEqual({ at: 1, speed: 0 });
    expect(frames).toBeLessThan(90);
  });

  test("a tag seen exactly edge-on behind the stack is not drawn", () => {
    expect(poseOf(tag(0.75, 0), 12).opacity).toBeCloseTo(0);
    expect(poseOf(tag(0.25, 0), 12).opacity).toBe(1);
    expect(poseOf(tag(0.85, 0), 12).opacity).toBe(1);
  });

  test("neighbours lean to opposite sides, and each tag keeps its own lean", () => {
    expect([0, 1, 2, 3].map((index) => leanOf(index).side)).toEqual([-1, 1, -1, 1]);
    expect(leanOf(7)).toEqual(leanOf(7));
    expect(Math.abs(leanOf(7).loose)).toBeLessThan(1);
  });

  test("in the air it is above the stack on the way out and behind it on the way back", () => {
    const rest = poseOf(tag(0, 0), 5).z;
    expect(poseOf(tag(0.2, 0), 5)).toMatchObject({ angle: 72, back: false, air: true });
    expect(poseOf(tag(0.2, 0), 5).z).toBeGreaterThan(rest);
    expect(poseOf(tag(0.4, 0), 5).back).toBe(true);
    expect(poseOf(tag(0.8, 0), 5).z).toBeLessThan(poseOf(tag(0, 4), 5).z);
  });

  test("over the top the sheet bends: it looks shorter and shows its back", () => {
    expect(poseOf(tag(0.25, 0), 5).length).toBeCloseTo(1);
    expect(poseOf(tag(0.5, 0), 5)).toMatchObject({ angle: 180, back: true });
    expect(poseOf(tag(0.5, 0), 5).length).toBeLessThan(0.7);
  });

  test("the room round the stack fits however many tags show", () => {
    expect(fanRoom(1)).toBe(0);
    expect(fanRoom(2)).toBeGreaterThan(0);
    expect(fanRoom(6)).toBeGreaterThan(fanRoom(2));
    expect(fanRoom(200)).toBe(fanRoom(SHOWN + 1));
  });

  test("the pinched point follows the finger", () => {
    expect(turnByPull(0, 300)).toBe(0);
    // 拖过一条力臂，牌子正好立起来；两条就翻到顶上。
    expect(turnByPull(300, 300)).toBeCloseTo(0.25);
    expect(turnByPull(600, 300)).toBeCloseTo(0.5);
    expect(turnByPull(5000, 300)).toBeCloseTo(0.5);
    expect(turnBack(0, 300)).toBe(1);
    expect(turnBack(5000, 300)).toBe(0);
  });
});
