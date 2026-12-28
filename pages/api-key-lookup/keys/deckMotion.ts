/*
 * 一叠 Key 牌怎么动。纯计算，不碰页面。
 *
 * 所有牌子一样大，左上角的孔叠在一处，被一个环扣着：最上面那张摆正，后面的绕着环往两边斜着散开。
 * 翻起来和台历一样：最上面一张从下边掀起，绕着环翻过顶上，落到最底下；翻完一轮又从头开始。每张牌自己记两个数：翻了几圈（turn，整数时在叠里，小数时在半空）和排在第几层（depth）。
 * 目标由 at 一个数定：at 是现在最上面那张的序号，可以一直加或一直减，不绕回来。所以连翻、翻到一半
 * 改主意、拖到一半松手，都只是换了目标，从当前的位置接着动，不会跳。
 */

export interface Tag {
  id: string;
  side: 1 | -1;
  loose: number;
  turn: number;
  turnSpeed: number;
  depth: number;
  depthSpeed: number;
}

/** 最上面那张后面露出几张；再往后的藏着不画。 */
export const SHOWN = 5;
/** 藏起来的牌子都排在这一层。 */
export const HIDDEN = SHOWN + 1;

/** 排在第几层的牌绕着环歪多少度。一张往下歪、一张往上歪，越靠后散得越开。 */
const FAN = [0, 2.8, 4.2, 6.4, 7.8, 10, 9];
/** 往上歪的只歪这么多：牌子是垂着的，往下散得更开。 */
const RISE = 0.6;
/** 每张牌自己再多歪或少歪一点，一摞才不像尺子量出来的。 */
const LOOSE = 0.9;

const fanAt = (depth: number) => {
  // 弹簧会冲过头一点点，两头按最近的一段接着往外延。
  const low = Math.max(0, Math.min(FAN.length - 2, Math.floor(depth)));
  return FAN[low] + (FAN[low + 1] - FAN[low]) * (depth - low);
};
/** 翻到顶上时短多少、右边往下坠多少度。 */
const CURL = 0.5;
const DROOP = 5;

const smooth = (value: number) => value * value * (3 - 2 * value);
const mod = (value: number, size: number) => ((value % size) + size) % size;

/** 第 index 张往哪边歪、比同一层多歪多少。跟着牌走，翻到哪一层都不变。 */
export const leanOf = (index: number): { side: 1 | -1; loose: number } => ({
  side: index % 2 === 1 ? 1 : -1,
  loose: Math.sin(index * 12.9898) * LOOSE,
});

/** 这么多张牌散开，歪得最多的那张往下垂多少（正弦值，乘上牌宽就是要空出的高度）；往上的再乘 RISE。 */
export function fanRoom(count: number): number {
  const widest = Math.max(...FAN.slice(0, Math.max(1, Math.min(HIDDEN, count))));
  return widest === 0 ? 0 : Math.sin(((widest + LOOSE) * Math.PI) / 180);
}

/** 翻到第 at 张时，第 index 张已经翻过几圈。往回翻过头就是负的。 */
export const turnsAt = (index: number, at: number, count: number): number =>
  Math.floor((at - index - 1) / count) + 1;

/** 翻到第 at 张时，第 index 张排在第几层，0 是最上面。 */
export const depthAt = (index: number, at: number, count: number): number => mod(index - at, count);

export interface Pose {
  /** 绕着环歪多少度，顺时针为正。 */
  tilt: number;
  /** 从下边往上掀的角度，0–360：90 立起来，180 翻到顶上，360 落到最后面。 */
  angle: number;
  /** 翻过顶上时纸是弯下去的，看着短一截；平放是 1。 */
  length: number;
  /** 在半空，没落进叠里。 */
  air: boolean;
  /** 翻到背面了。 */
  back: boolean;
  /** 被别的牌压着，只露出一条边。 */
  under: boolean;
  /** 立起来背光有多暗，0–1。 */
  shade: number;
  opacity: number;
  z: number;
}

export function poseOf(tag: Tag, count: number): Pose {
  const flown = tag.turn - Math.floor(tag.turn);
  const airborne = flown > 0.0005 && flown < 0.9995;
  // 前半圈从最上面掀到顶上，后半圈从后面落下来，排在最底下那一层。
  const depth = airborne
    ? smooth(Math.max(0, flown - 0.5) * 2) * Math.min(HIDDEN, count - 1)
    : Math.min(HIDDEN, tag.depth);
  const over = airborne ? Math.max(0, -Math.cos(flown * 2 * Math.PI)) : 0;
  const fan = fanAt(depth) + tag.loose * Math.max(0, Math.min(1, depth));
  return {
    // 环扣在左上角，掀到半空时右边那头会往下坠一点。
    tilt: (fan === 0 ? 0 : fan * (tag.side > 0 ? 1 : -RISE)) + (airborne ? DROOP * over : 0),
    angle: airborne ? flown * 360 : 0,
    length: airborne ? 1 - CURL * over : 1,
    air: airborne,
    back: airborne && flown > 0.25 && flown < 0.75,
    under: airborne ? flown >= 0.75 : depth > 0.6,
    shade: airborne ? Math.abs(Math.sin(flown * 2 * Math.PI)) : 0,
    opacity: Math.max(0, Math.min(1, HIDDEN - depth)),
    z: airborne ? (flown < 0.5 ? 300 - Math.round(flown * 100) : 1) : 200 - Math.round(depth * 20),
  };
}

/** 翻过顶上的牌把环扣往左带多少度。 */
export const tugOf = (pose: Pose): number =>
  pose.air ? -4 * (1 - Math.cos((pose.angle * Math.PI) / 180)) : 0;

const TURN = { stiffness: 96, damping: 17.5 };
const SETTLE = { stiffness: 210, damping: 22 };
/** 环扣是软的，牌子落定以后它还要晃两下。 */
const SWAY = { stiffness: 150, damping: 9 };

/** 一步最多算 4 毫秒：掉帧时一次补几步，弹簧不会算飞。 */
const STEP = 0.004;

/** 往目标走一段时间。返回还在不在动。 */
export function advance(
  tag: Tag,
  turns: number,
  depth: number,
  count: number,
  seconds: number,
): boolean {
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
    tag.depthSpeed +=
      ((depth - tag.depth) * SETTLE.stiffness - tag.depthSpeed * SETTLE.damping) * dt;
    tag.depth += tag.depthSpeed * dt;
    if (Math.abs(depth - tag.depth) < 0.002 && Math.abs(tag.depthSpeed) < 0.02) {
      tag.depth = depth;
      tag.depthSpeed = 0;
    }
  }
  return tag.turn !== turns || tag.depth !== depth;
}

export interface Sway {
  at: number;
  speed: number;
}
/** 环扣往目标晃一段时间。返回还在不在晃。 */
export function advanceSway(sway: Sway, tug: number, seconds: number): boolean {
  for (let left = seconds; left > 0; left -= STEP) {
    const dt = Math.min(STEP, left);
    sway.speed += ((tug - sway.at) * SWAY.stiffness - sway.speed * SWAY.damping) * dt;
    sway.at += sway.speed * dt;
  }
  if (Math.abs(tug - sway.at) > 0.03 || Math.abs(sway.speed) > 0.3) return true;
  sway.at = tug;
  sway.speed = 0;
  return false;
}

/**
 * 往上掀：手捏着的那一点跟着手指走。捏在离环 grip 远的地方，拖了 pull 这么远，牌子就掀起这个角度；
 * 返回翻了几分之几圈，最多翻到顶上（半圈）。
 */
export function turnByPull(pull: number, grip: number): number {
  const cos = Math.max(-1, Math.min(1, 1 - pull / Math.max(1, grip)));
  return Math.acos(cos) / (2 * Math.PI);
}

/** 往回拖：最底下那张从后面翻过顶上盖下来。头一小段走得快，手一动就看得到它出来。 */
export function turnBack(pull: number, size: number): number {
  const part = Math.max(0, Math.min(1, pull / Math.max(1, size * 1.1)));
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
export const riffleGap = (steps: number): number =>
  Math.max(26, Math.min(90, 460 / Math.max(1, steps)));
