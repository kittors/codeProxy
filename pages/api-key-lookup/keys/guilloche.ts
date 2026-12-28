/*
 * 钥匙牌上的防伪底纹。和钞票、证件上的扭索纹一个画法：一条绕圈起伏的细线，转一点再画一遍，叠成一朵
 * 花。花瓣数、转角和小码都由 Key 的编号算出来，同一把每次都一样，不同的两把几乎不会撞。
 *
 * 纯装饰：小码是编号的指纹，不含 Key 本身，扫不出东西。
 */

/** 花的画布是 200 × 200，圆心在正中。 */
export const ROSETTE = 200;
/** 小码一边几格。 */
export const CODE = 11;

export interface GuardRing {
  path: string;
  /** 每一遍比上一遍多转多少度。 */
  turns: number[];
}

/** 从编号出发的一串伪随机数，0–1。 */
function diceOf(text: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < text.length; i += 1)
    state = Math.imul(state ^ text.charCodeAt(i), 16777619) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const waves = new Map<string, string>();
/** 半径在 inner 和 outer 之间起伏 petals 次的一圈线。花样就那么几种，算过的留着。 */
function wave(petals: number, inner: number, outer: number): string {
  const name = `${petals}/${inner}/${outer}`;
  const known = waves.get(name);
  if (known) return known;
  const middle = (inner + outer) / 2;
  const swing = (outer - inner) / 2;
  const steps = petals * 12;
  const points = Array.from({ length: steps }, (_, step) => {
    const angle = (step / steps) * 2 * Math.PI;
    const reach = middle + swing * Math.cos(petals * angle);
    return `${(100 + reach * Math.cos(angle)).toFixed(1)} ${(100 + reach * Math.sin(angle)).toFixed(1)}`;
  });
  const path = `M${points.join("L")}Z`;
  waves.set(name, path);
  return path;
}

export function guardOf(id: string): { rings: GuardRing[]; code: string } {
  const dice = diceOf(id);
  const pick = (options: readonly number[]) => options[Math.floor(dice() * options.length)];
  const ring = (petals: number, inner: number, outer: number, times: number): GuardRing => {
    const start = Math.round(dice() * 360);
    const gap = 360 / petals / times;
    return {
      path: wave(petals, inner, outer),
      turns: Array.from({ length: times }, (_, step) => +(start + step * gap).toFixed(2)),
    };
  };
  const rings = [
    ring(pick([9, 11, 13, 15, 17]), pick([50, 56, 62]), 90, 6),
    ring(pick([6, 7, 8, 10, 12]), pick([22, 28, 34]), pick([60, 66]), 6),
    ring(pick([3, 4, 5]), 6, pick([26, 32]), 5),
  ];
  // 左边和下边实线、右边和上边一格隔一格，是这类小码认方向用的边框。
  let code = "";
  for (let y = 0; y < CODE; y += 1)
    for (let x = 0; x < CODE; x += 1) {
      const edge = x === 0 || y === CODE - 1;
      const dashed = y === 0 ? x % 2 === 0 : x === CODE - 1 && y % 2 === 0;
      const inside = x > 0 && x < CODE - 1 && y > 0 && y < CODE - 1;
      if (edge || dashed || (inside && dice() < 0.5)) code += `M${x} ${y}h1v1h-1z`;
    }
  return { rings, code };
}
