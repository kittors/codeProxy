/**
 * 流向图的几何：每个节点出一条带子，铺到中间那条玻璃上，从头排到尾，谁也不压谁；另一侧同样排。
 * 全部用「沿流向 u、横着 v」两个坐标算，横排（桌面）和竖排（手机）只在最后一步换轴。
 */

export interface Band {
  /** 节点那一头的中心和半宽。 */
  at: number;
  half: number;
  /** 玻璃那一头的中心和半宽。 */
  gate: number;
  gateHalf: number;
}

/** 最细也看得见；节点那头最粗和图标差不多宽。 */
const MIN = 5;
const MAX_AT_NODE = 34;
const GAP = 3;
/**
 * 一家独大时按比例画，别家就只剩一根线了。开个方以内的幂把差距收一收：谁多谁少看得出来，
 * 准确的数字写在节点上。
 */
const SOFTEN = 0.62;

/** `rooms` 是每个节点中心的位置；带子在玻璃上从 `from` 排到 `from + span`。 */
export function layBands(weights: number[], rooms: number[], from: number, span: number): Band[] {
  if (weights.length === 0) return [];
  const soft = weights.map((weight) => Math.max(0, weight) ** SOFTEN);
  const total = soft.reduce((sum, weight) => sum + weight, 0) || 1;
  const free = Math.max(0, span - GAP * (weights.length - 1) - MIN * weights.length);
  let edge = from;
  return soft.map((weight, index) => {
    const width = MIN + (free * weight) / total;
    const gate = edge + width / 2;
    edge += width + GAP;
    return {
      at: rooms[index],
      half: Math.min(MAX_AT_NODE, Math.max(MIN, width * 0.62)) / 2,
      gate,
      gateHalf: width / 2,
    };
  });
}

/** 玻璃上的这个位置归哪条带子；落在缝里的归最近的那条。没有带子时返回 -1。 */
export function bandAt(bands: Band[], v: number): number {
  let best = -1;
  let nearest = Number.POSITIVE_INFINITY;
  bands.forEach((band, index) => {
    const away = Math.max(0, Math.abs(v - band.gate) - band.gateHalf);
    if (away < nearest) {
      nearest = away;
      best = index;
    }
  });
  return best;
}

/** 从 a 到 b 的缓弯：两头都是平的，接得上节点和玻璃。t 在 0–1。 */
export const bend = (a: number, b: number, t: number): number => {
  const s = 1 - t;
  return s * s * s * a + 3 * s * s * t * a + 3 * s * t * t * b + t * t * t * b;
};

/** 同一条弯的 u 坐标：控制点在正中，两头走得慢、中间走得快。 */
export const along = (from: number, to: number, t: number): number => {
  const mid = (from + to) / 2;
  const s = 1 - t;
  return s * s * s * from + 3 * s * s * t * mid + 3 * s * t * t * mid + t * t * t * to;
};

/** 给定 u 反查 t：小标签要匀速地走，不能跟着控制点忽快忽慢。 */
export function timeAt(from: number, to: number, u: number): number {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 14; step += 1) {
    const mid = (low + high) / 2;
    if (along(from, to, mid) < u) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** 按权重抽一个下标；`roll` 在 0–1。权重全是 0 时返回 -1。 */
export function pickWeighted(weights: number[], roll: number): number {
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (total <= 0) return -1;
  let left = roll * total;
  for (let index = 0; index < weights.length; index += 1) {
    left -= Math.max(0, weights[index]);
    if (left < 0) return index;
  }
  return weights.length - 1;
}
