/*
 * 一维水面：一排用弹簧连着的点。推一下某个点，波就往两边传，碰到箱壁弹回来，慢慢平下去。
 * 单位是像素和帧（按 60fps 固定步长推进），和画面怎么渲染无关，所以能单独测。
 */

export const SURFACE_POINTS = 44;

/** 相邻点互相拉的力，决定波传得多快；超过 0.5 会发散。 */
const TENSION = 0.2;
/** 每个点自己回到平面的力。 */
const RESTORE = 0.006;
const DAMPING = 0.022;

export interface WaterSurface {
  /** 每个点偏离静水面的高度，向下为正。 */
  readonly y: Float32Array;
  readonly v: Float32Array;
}

export function createSurface(points = SURFACE_POINTS): WaterSurface {
  return { y: new Float32Array(points), v: new Float32Array(points) };
}

/** 在 at（0–1）处推一下，force 向下为正；相邻几个点一起动，不会戳出一根尖刺。 */
export function pushSurface(surface: WaterSurface, at: number, force: number, reach = 3) {
  const { v } = surface;
  const center = Math.max(0, Math.min(1, at)) * (v.length - 1);
  for (let i = Math.max(0, Math.ceil(center - reach)); i <= Math.min(v.length - 1, center + reach); i += 1) {
    const falloff = Math.cos(((i - center) / (reach + 1)) * (Math.PI / 2));
    v[i] += force * Math.max(0, falloff);
  }
}

/** 整箱水往一边晃：换周期、水位大变时用。 */
export function tiltSurface(surface: WaterSurface, force: number) {
  const { v } = surface;
  const last = v.length - 1;
  for (let i = 0; i <= last; i += 1) v[i] += force * (i / last - 0.5) * 2;
}

/** 往前走一帧，返回还剩多少能量；接近 0 时外面就不用再画了。 */
export function stepSurface({ y, v }: WaterSurface): number {
  const last = y.length - 1;
  let energy = 0;
  for (let i = 0; i <= last; i += 1) {
    const left = y[i === 0 ? 0 : i - 1];
    const right = y[i === last ? last : i + 1];
    v[i] += TENSION * (left + right - 2 * y[i]) - RESTORE * y[i] - DAMPING * v[i];
  }
  for (let i = 0; i <= last; i += 1) {
    y[i] += v[i];
    energy += Math.abs(v[i]) + Math.abs(y[i]) * 0.05;
  }
  return energy;
}

/** at（0–1）处的水面偏移，点与点之间线性插值。 */
export function surfaceAt({ y }: WaterSurface, at: number): number {
  const position = Math.max(0, Math.min(1, at)) * (y.length - 1);
  const index = Math.min(y.length - 2, Math.floor(position));
  return y[index] + (y[index + 1] - y[index]) * (position - index);
}

/** 把一排高度连成平滑曲线（过相邻点的中点），返回不含起点命令的路径。 */
export function curveThrough(heights: readonly number[], width: number): string {
  const step = width / (heights.length - 1);
  let path = `${(0).toFixed(1)} ${heights[0].toFixed(1)}`;
  for (let i = 1; i < heights.length - 1; i += 1) {
    const x = i * step;
    const midX = x + step / 2;
    const midY = (heights[i] + heights[i + 1]) / 2;
    path += `Q${x.toFixed(1)} ${heights[i].toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  return `${path}L${width.toFixed(1)} ${heights[heights.length - 1].toFixed(1)}`;
}

/** 剩余比例换成水面离箱底的比例：见底也留一层水皮，加满也留出机器人露头的地方。 */
export const waterline = (level: number) => 0.035 + 0.765 * Math.max(0, Math.min(1, level));
