/*
 * 一叠 Key 牌怎么动。纯计算，不碰页面。
 *
 * 所有牌子穿在同一处（牌子左边的孔），像扣环单词卡：最上面一张往左翻过去，绕一圈落到最底下，翻完一轮
 * 又从头开始。每张牌自己记两个数：翻了几圈（turn，整数时在叠里，小数时在半空）和排在第几层（depth）。
 * 目标由 at 一个数定：at 是现在最上面那张的序号，可以一直加或一直减，不绕回来。所以连翻、翻到一半
 * 改主意、拖到一半松手，都只是换了目标，从当前的位置接着动，不会跳。
 */

export interface Tag {
  id: string;
  turn: number;
  turnSpeed: number;
  depth: number;
  depthSpeed: number;
}

/** 最上面那张后面露出几层；再往后的藏着不画。 */
export const SHOWN = 4;
/** 藏起来的牌子都排在这一层。 */
export const HIDDEN = SHOWN + 1;

/** 每一层比最上面那张高出多少（rem）、缩多少。第一、二层刚好露出整个名字，再往后只露一条边。 */
const LIFT = [0, 2.875, 5.5, 6.5, 7.125, 7.125];
const SCALE = [1, 0.965, 0.932, 0.902, 0.876, 0.876];

const between = (steps: readonly number[], at: number) => {
  // 弹簧会冲过头一点点，两头按最近的一段接着往外延。
  const low = Math.max(0, Math.min(steps.length - 2, Math.floor(at)));
  return steps[low] + (steps[low + 1] - steps[low]) * (at - low);
};
const smooth = (value: number) => value * value * (3 - 2 * value);
const mod = (value: number, size: number) => ((value % size) + size) % size;

/** 这么多张牌叠起来，最上面要空出多高（rem）。 */
export const liftRoom = (count: number): number => LIFT[Math.max(0, Math.min(SHOWN, count - 1))];

/** 翻到第 at 张时，第 index 张已经翻过几圈。往回翻过头就是负的。 */
export const turnsAt = (index: number, at: number, count: number): number =>
  Math.floor((at - index - 1) / count) + 1;

/** 翻到第 at 张时，第 index 张排在第几层，0 是最上面。 */
export const depthAt = (index: number, at: number, count: number): number =>
  mod(index - at, count);

export interface Pose {
  /** 往上抬多少，rem。 */
  lift: number;
  scale: number;
  /** 绕着孔往左翻的角度，0–360。 */
  angle: number;
  /** 在半空，没落进叠里。 */
  air: boolean;
  /** 翻到背面了。 */
  back: boolean;
  /** 立起来背光有多暗，0–1。 */
  shade: number;
  opacity: number;
  z: number;
}

export function poseOf(tag: Tag, count: number): Pose {
  const flown = tag.turn - Math.floor(tag.turn);
  const airborne = flown > 0.0005 && flown < 0.9995;
  // 前半圈从最上面翻到左边，后半圈从后面绕回来，落在最底下那一层。
  const depth = airborne
    ? smooth(Math.max(0, flown - 0.5) * 2) * Math.min(HIDDEN, count - 1)
    : Math.min(HIDDEN, tag.depth);
  return {
    lift: between(LIFT, depth),
    scale: between(SCALE, depth),
    angle: airborne ? flown * 360 : 0,
    air: airborne,
    back: airborne && flown > 0.25 && flown < 0.75,
    shade: airborne ? Math.abs(Math.sin(flown * 2 * Math.PI)) : 0,
    opacity: Math.max(0, Math.min(1, HIDDEN - depth)),
    z: airborne ? (flown < 0.5 ? 300 - Math.round(flown * 100) : 1) : 200 - Math.round(depth * 20),
  };
}

const TURN = { stiffness: 130, damping: 21 };
const SETTLE = { stiffness: 210, damping: 22 };

/** 一步最多算 4 毫秒：掉帧时一次补几步，弹簧不会算飞。 */
const STEP = 0.004;

/** 往目标走一段时间。返回还在不在动。 */
export function advance(tag: Tag, turns: number, depth: number, count: number, seconds: number): boolean {
  let left = seconds;
  while (left > 0) {
    const dt = Math.min(STEP, left);
    left -= dt;
    if (tag.turn !== turns) {
      tag.turnSpeed += ((turns - tag.turn) * TURN.stiffness - tag.turnSpeed * TURN.damping) * dt;
      const next = tag.turn + tag.turnSpeed * dt;
      const landed = Math.abs(turns - next) < 0.004 || (turns - tag.turn) * (turns - next) < 0;
      if (landed) {
        // 往后翻的落在最底下，往回翻的落在最上面；之后从那一层排到自己的位置。
        tag.depth = turns > tag.turn ? count - 1 : 0;
        tag.depthSpeed = 0;
        tag.turn = turns;
        tag.turnSpeed = 0;
      } else {
        tag.turn = next;
      }
      continue;
    }
    tag.depthSpeed += ((depth - tag.depth) * SETTLE.stiffness - tag.depthSpeed * SETTLE.damping) * dt;
    tag.depth += tag.depthSpeed * dt;
    if (Math.abs(depth - tag.depth) < 0.002 && Math.abs(tag.depthSpeed) < 0.02) {
      tag.depth = depth;
      tag.depthSpeed = 0;
    }
  }
  return tag.turn !== turns || tag.depth !== depth;
}

/**
 * 往左拖：手捏着的那一点跟着手指走。捏在离孔 grip 远的地方，拖了 pull 这么远，牌子就翻过这个角度；
 * 返回翻了几分之几圈，最多翻到左边躺平（半圈）。
 */
export function turnByPull(pull: number, grip: number): number {
  const cos = Math.max(-1, Math.min(1, 1 - pull / Math.max(1, grip)));
  return Math.acos(cos) / (2 * Math.PI);
}

/** 往右拖：最底下那张从后面绕出来盖到上面。头一小段走得快，手一动就看得到它出来。 */
export function turnBack(pull: number, width: number): number {
  const part = Math.max(0, Math.min(1, pull / Math.max(1, width * 1.1)));
  return 1 - part ** 0.62;
}

/** 从 from 翻到第 index 张，往近的那边翻。 */
export function nearest(from: number, index: number, count: number): number {
  const ahead = mod(index - from, count);
  return from + (ahead <= count / 2 ? ahead : ahead - count);
}

/** 要翻很多张时：前面的直接跳过，只把最后这些翻给人看。 */
export const RIFFLE = 12;
/** 连着翻时每张隔多久（毫秒）：要翻的越多越快。 */
export const riffleGap = (steps: number): number => Math.max(26, Math.min(90, 460 / Math.max(1, steps)));
