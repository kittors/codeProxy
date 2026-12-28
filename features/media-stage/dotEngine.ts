import {
  clamp01,
  ease,
  fitRatio,
  insetRect,
  PITCH,
  smoothstep,
  type Insets,
  type Rect,
} from "./geometry";
import { glyphLevels, type StageGlyph } from "./glyphs";

/**
 * 画布上的点阵：一张还没成形的图。
 *
 * - 空着时点自己排成一个图标（图片或播放），缓慢呼吸；鼠标经过把点拨开，点一下荡开一圈波纹。
 * - 生成时图标散开，柔光在画幅里游走；视频换成一条来回扫的光带，和下面时间轴上的播放头同一个位置。
 * - 出图时从光最亮的地方开始，点取那一处的颜色、长大到连成一片，再淡掉露出底下已经清晰的画面。
 *
 * 上游不报进度，这里也不编百分比：动的只有光，没有「完成了几成」。
 */

export type FieldMode = "idle" | "busy" | "still";
export type FieldMotion = "drift" | "scan";
type Rgb = readonly [number, number, number];

export interface FieldPalette {
  /** 静着的点。 */
  dot: Rgb;
  /** 光的三种颜色，在画幅里慢慢流过去。 */
  hues: readonly [Rgb, Rgb, Rgb];
  dark: boolean;
}

/** 成品缩到一格一个颜色。读不到像素（别的站点的视频）时是 null，点只散开、不上色。 */
export interface FieldSample {
  cols: number;
  rows: number;
  rgb: Uint8ClampedArray;
}

const TAU = Math.PI * 2;
const HUE_STEPS = 14;
const LEVEL_STEPS = 12;
const REST_ALPHA = 0.2;
const OUTSIDE_ALPHA = 0.09;
const REST_RADIUS = 0.9;
/** 点亮时的半径上限；再大就和旁边的点碰上了。 */
const PEAK_RADIUS = 4;
/** 一趟扫过去用多久。 */
const SCAN_MS = 2600;

/** 出图：点上色并长大用多久、最远的点晚多久起步、什么时候开始淡掉、淡多久。 */
const FORM = { grow: 460, spread: 420, hold: 760, fade: 520 };
const DEVELOP_MS = FORM.hold + FORM.fade;
/** 画面碎回点阵用多久。 */
const SHATTER_MS = 520;

interface Ripple {
  x: number;
  y: number;
  age: number;
  force: number;
}

interface Developing {
  age: number;
  /** 倒着放：画面碎回点阵，再开始下一次生成。 */
  reverse: boolean;
  rect: Rect;
  sample: FieldSample | null;
  from: { x: number; y: number };
  done: () => void;
}

export class DotEngine {
  private xs = new Float32Array(0);
  private ys = new Float32Array(0);
  private glyph: Float32Array = new Float32Array(0);
  private width = 0;
  private height = 0;
  private time = 0;
  private frame: Rect | null = null;
  /** 画幅已经停在该在的位置。 */
  private framed = false;
  private energy = 0;
  private glyphOn = 1;
  private pointer = { x: 0, y: 0, on: 0, goal: 0 };
  private ripples: Ripple[] = [];
  private developing: Developing | null = null;
  /** 上一张成品的颜色：再生成一次时，画面先碎回点阵。 */
  private last: { rect: Rect; sample: FieldSample } | null = null;
  private lit = { x: 0, y: 0 };
  private buckets: number[][] = Array.from({ length: (HUE_STEPS + 1) * LEVEL_STEPS }, () => []);
  private styles: string[] = [];
  private palette: FieldPalette | null = null;
  private mode: FieldMode = "idle";

  ratio: number | null = null;
  subject: { w: number; h: number } | null = null;
  /** 写着字的地方：点让开，字底下干干净净。 */
  quiet: Rect | null = null;
  inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  motion: FieldMotion = "drift";
  glyphKind: StageGlyph = "image";
  /** 扫描光带走到画幅的几成；时间轴上的播放头跟着它。 */
  scanAt = 0;

  setPalette(palette: FieldPalette) {
    this.palette = palette;
    this.styles = [];
    for (let hue = 0; hue <= HUE_STEPS; hue += 1) {
      for (let level = 0; level < LEVEL_STEPS; level += 1) {
        const lit = (level + 0.5) / LEVEL_STEPS;
        // 最后一列是不上色的点：图标用它，浅浅地画。
        const rgb =
          hue === HUE_STEPS
            ? palette.dot
            : mix(palette.dot, hueAt(palette.hues, hue / (HUE_STEPS - 1)), clamp01(lit * 2.2));
        const peak = hue === HUE_STEPS ? 0.3 : palette.dark ? 0.76 : 0.8;
        this.styles.push(
          `rgb(${rgb.map(Math.round).join(" ")} / ${(REST_ALPHA + peak * lit).toFixed(3)})`,
        );
      }
    }
  }

  setMode(mode: FieldMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === "still") return;
    this.developing = null;
    const { last } = this;
    this.last = null;
    if (mode !== "busy") return;
    const from = this.center();
    if (last) this.developing = { ...last, age: 0, reverse: true, from, done: () => undefined };
    else this.ripple(from.x, from.y, 1);
  }

  /** 没人碰、也没有东西在变：可以画得慢一点。 */
  get calm(): boolean {
    return (
      this.mode === "idle" &&
      this.glyphOn === 1 &&
      this.energy === 0 &&
      this.pointer.goal === 0 &&
      this.pointer.on === 0 &&
      this.ripples.length === 0 &&
      this.framed
    );
  }

  /** 这个尺寸的成品会显示在哪：和 object-contain 一样只缩不放。 */
  rectFor(size: { w: number; h: number }): Rect | null {
    if (this.width === 0 || size.w <= 0 || size.h <= 0) return null;
    const box = insetRect(this.width, this.height, this.inset);
    const fit = fitRatio(box, size.w / size.h);
    if (size.w >= fit.w) return fit;
    return { x: box.x + (box.w - size.w) / 2, y: box.y + (box.h - size.h) / 2, ...size };
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    // 行列都取单数：正中间总有一个点，图标和底下的文字才对得上。边上多出来的被画布裁掉。
    const cols = 2 * Math.floor(width / PITCH / 2) + 1;
    const rows = 2 * Math.floor(height / PITCH / 2) + 1;
    const left = (width - (cols - 1) * PITCH) / 2;
    const top = (height - (rows - 1) * PITCH) / 2;
    const total = cols * rows;
    this.xs = new Float32Array(total);
    this.ys = new Float32Array(total);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        this.xs[row * cols + col] = left + col * PITCH;
        this.ys[row * cols + col] = top + row * PITCH;
      }
    }
    this.frame = null;
    const box = insetRect(width, height, this.inset);
    // 文字写在图标下面，图标整体抬高两格，两样合起来居中。
    this.glyph = glyphLevels(this.glyphKind, cols, rows, {
      col: (box.x + box.w / 2 - left) / PITCH,
      row: (box.y + box.h / 2 - top) / PITCH - 2,
    });
  }

  movePointer(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.goal = 1;
  }

  leavePointer() {
    this.pointer.goal = 0;
  }

  ripple(x: number, y: number, force = 0.7) {
    if (this.ripples.length < 6) this.ripples.push({ x, y, age: 0, force });
  }

  /** 成品到了：从光最亮的地方开始长成它。 */
  develop(rect: Rect, sample: FieldSample | null, done: () => void) {
    const from = this.energy > 0.2 ? { ...this.lit } : this.center();
    this.developing = { age: 0, reverse: false, rect, sample, from, done };
    this.last = sample ? { rect, sample } : null;
  }

  /** 走一步。返回还要不要继续画下一帧。 */
  step(dt: number): boolean {
    this.time += dt;
    const goal = this.goal();
    const now = this.frame ?? goal;
    this.frame = {
      x: ease(now.x, goal.x, dt, 110),
      y: ease(now.y, goal.y, dt, 110),
      w: ease(now.w, goal.w, dt, 110),
      h: ease(now.h, goal.h, dt, 110),
    };
    this.framed =
      Math.abs(this.frame.w - goal.w) +
        Math.abs(this.frame.h - goal.h) +
        Math.abs(this.frame.x - goal.x) +
        Math.abs(this.frame.y - goal.y) <
      0.5;
    this.energy = ease(
      this.energy,
      this.mode === "busy" ? 1 : 0,
      dt,
      this.mode === "busy" ? 420 : 220,
    );
    this.glyphOn = ease(this.glyphOn, this.mode === "idle" ? 1 : 0, dt, 170);
    this.pointer.on = ease(this.pointer.on, this.pointer.goal, dt, 140);
    for (const ripple of this.ripples) ripple.age += dt;
    this.ripples = this.ripples.filter((ripple) => ripple.age < 1400);
    const { developing } = this;
    if (developing) {
      developing.age += dt;
      if (developing.age >= (developing.reverse ? SHATTER_MS : DEVELOP_MS)) this.finish(developing);
    }
    return (
      this.mode !== "still" ||
      this.developing !== null ||
      this.ripples.length > 0 ||
      this.energy > 0.004 ||
      this.glyphOn > 0.004 ||
      this.pointer.on > 0.004 ||
      !this.framed
    );
  }

  private goal(): Rect {
    const box = insetRect(this.width, this.height, this.inset);
    return fitRatio(box, this.ratio);
  }

  private finish(developing: Developing) {
    this.developing = null;
    developing.done();
  }

  /** 不要动画时直接摆到最后的样子。 */
  settle() {
    this.frame = null;
    this.ripples = [];
    this.pointer.on = 0;
    this.energy = this.mode === "busy" ? 0.7 : 0;
    this.glyphOn = this.mode === "idle" ? 1 : 0;
    if (this.developing) this.finish(this.developing);
    this.frame = this.goal();
    this.framed = true;
  }

  paint(pen: CanvasRenderingContext2D) {
    const { palette, frame } = this;
    if (!palette || !frame) return;
    pen.clearRect(0, 0, this.width, this.height);
    const light = this.light(frame);
    for (const bucket of this.buckets) bucket.length = 0;
    const rest: number[] = [];
    const outside: number[] = [];
    const { developing } = this;
    const formed: number[] = [];
    // 成品占住的那一块不画点；四周的留着，还是同一张点阵。
    const hole =
      this.mode === "still" && !developing && this.subject ? this.rectFor(this.subject) : null;
    const total = this.xs.length;
    for (let i = 0; i < total; i += 1) {
      let x = this.xs[i];
      let y = this.ys[i];
      const inside = edge(frame, x, y);
      let level = this.energy * light(x, y) * (0.12 + 0.88 * inside);
      const icon =
        this.glyphOn *
        this.glyph[i] *
        (0.86 + 0.14 * Math.sin(this.time * 0.0014 + x * 0.03 - y * 0.02));
      let plain = icon;
      for (const ripple of this.ripples) {
        const distance = Math.hypot(x - ripple.x, y - ripple.y);
        const front = ripple.age * 0.34;
        const ring = Math.exp(-(((distance - front) / 20) ** 2));
        const swell = ring * ripple.force * (1 - ripple.age / 1400);
        plain = Math.max(plain, swell * 0.8);
        level = Math.max(level, this.energy * swell);
      }
      if (this.pointer.on > 0.004) {
        const dx = x - this.pointer.x;
        const dy = y - this.pointer.y;
        const distance = Math.hypot(dx, dy) || 1;
        if (distance < 74) {
          const push = this.pointer.on * (1 - distance / 74) ** 2;
          x += (dx / distance) * push * 9;
          y += (dy / distance) * push * 9;
          plain = Math.max(plain, push * 0.55);
        }
      }

      if (developing) {
        const k = formAt(developing, x, y);
        if (k > 0) {
          formed.push(i, x, y, k, level);
          continue;
        }
      } else if (hole && within(hole, x, y, 1)) {
        continue;
      }

      if (this.quiet && this.mode === "idle" && within(this.quiet, x, y, 5)) continue;
      const strength = Math.max(level, plain);
      if (strength < 0.03) {
        (inside > 0.5 ? rest : outside).push(x, y, REST_RADIUS);
        continue;
      }
      const step = Math.min(LEVEL_STEPS - 1, Math.floor(clamp01(strength) * LEVEL_STEPS));
      const hue = plain > level ? HUE_STEPS : this.hueOf(frame, x, y);
      this.buckets[hue * LEVEL_STEPS + step].push(x, y, radiusOf(strength));
    }

    const dot = palette.dot.map(Math.round).join(" ");
    fillDots(pen, outside, `rgb(${dot} / ${OUTSIDE_ALPHA})`);
    fillDots(pen, rest, `rgb(${dot} / ${REST_ALPHA})`);
    this.buckets.forEach((bucket, index) => fillDots(pen, bucket, this.styles[index]));
    if (developing) this.paintForming(pen, developing, formed, palette);
    if (this.ratio !== null) this.paintCorners(pen, frame, dot);
  }

  private center() {
    const box = this.frame ?? { x: 0, y: 0, w: this.width, h: this.height };
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  }

  private hueOf(frame: Rect, x: number, y: number): number {
    const u = (x - frame.x) / Math.max(1, frame.w);
    const v = (y - frame.y) / Math.max(1, frame.h);
    const wave = 0.5 + 0.5 * Math.sin(u * 2.4 + v * 1.7 - this.time * 0.00055);
    return Math.min(HUE_STEPS - 1, Math.floor(clamp01(wave) * HUE_STEPS));
  }

  /** 这一刻光落在哪。返回一个量「这个点有多亮」的函数。 */
  private light(frame: Rect): (x: number, y: number) => number {
    const t = this.time / 1000;
    if (this.motion === "scan") {
      const lap = (this.time % (SCAN_MS * 2)) / SCAN_MS;
      const back = lap > 1;
      const at = smoothstep(back ? 2 - lap : lap);
      this.scanAt = at;
      const head = frame.x + frame.w * at;
      this.lit = { x: head, y: frame.y + frame.h / 2 };
      const width = Math.max(26, frame.w * 0.07);
      const tail = width * 3.4;
      return (x, y) => {
        const offset = (x - head - 7 * Math.sin(y * 0.035 + t * 2.1)) * (back ? -1 : 1);
        // 走过的那边拖一道长尾，前面收得快。
        const spread = offset > 0 ? width : tail;
        return Math.exp(-((offset / spread) ** 2)) * (0.8 + 0.2 * Math.sin(y * 0.06 - t * 3));
      };
    }
    const reach = Math.min(frame.w, frame.h) * 0.3 + 34;
    const ax = frame.x + frame.w * (0.5 + 0.36 * Math.sin(t * 0.74));
    const ay = frame.y + frame.h * (0.5 + 0.34 * Math.sin(t * 1.02 + 1.1));
    const bx = frame.x + frame.w * (0.5 + 0.38 * Math.cos(t * 0.53 + 2.2));
    const by = frame.y + frame.h * (0.5 + 0.36 * Math.cos(t * 0.81));
    this.lit = { x: ax, y: ay };
    return (x, y) => {
      const a = Math.hypot(x - ax, y - ay);
      const b = Math.hypot(x - bx, y - by);
      // 光斑里还带一点水纹，不是两团死板的圆。
      const near = Math.exp(-((a / reach) ** 2)) * (0.84 + 0.16 * Math.sin(a * 0.07 - t * 3.4));
      const far = Math.exp(-((b / (reach * 0.8)) ** 2)) * 0.72;
      return Math.max(near, far);
    };
  }

  private paintForming(
    pen: CanvasRenderingContext2D,
    developing: Developing,
    formed: number[],
    palette: FieldPalette,
  ) {
    const { rect, sample } = developing;
    const age = ageOf(developing);
    const fade = 1 - smoothstep((age - FORM.hold) / FORM.fade);
    if (fade <= 0) return;
    for (let n = 0; n < formed.length; n += 5) {
      const x = formed[n + 1];
      const y = formed[n + 2];
      const k = formed[n + 3];
      const level = formed[n + 4];
      const from = radiusOf(level);
      const cell = sample ? pixelAt(sample, rect, x, y) : null;
      const glow = hueAt(palette.hues, this.hueOf(rect, x, y) / (HUE_STEPS - 1));
      // 起步时还是光的样子，走着走着才变成画面的颜色。
      const rgb = cell
        ? mix(mix(palette.dot, glow, clamp01(level * 2.2)), cell, clamp01(k * 1.6))
        : glow;
      // 半调：浅底上越暗的地方点越大，深底上反过来；到最后都长满，连成一片。
      const luma = (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114) / 255;
      const weight = palette.dark ? luma : 1 - luma;
      const halftone = PITCH * (0.26 + 0.32 * weight);
      const whole = cell ? PITCH * 0.72 : 0.6;
      const swell = smoothstep((age - FORM.hold * 0.5) / (FORM.hold * 0.62));
      const radius = (from + (halftone - from) * k) * (1 - swell) + whole * swell;
      const start = REST_ALPHA + 0.78 * level;
      pen.globalAlpha = (start + (1 - start) * k) * fade;
      pen.fillStyle = `rgb(${rgb.map(Math.round).join(" ")})`;
      pen.beginPath();
      pen.arc(x, y, Math.max(0.2, radius), 0, TAU);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  /** 画幅的四个角：选了比例就看得见成品会是什么形状。 */
  private paintCorners(pen: CanvasRenderingContext2D, frame: Rect, dot: string) {
    const { developing } = this;
    const shown = developing
      ? 1 - clamp01(ageOf(developing) / 300)
      : this.mode === "still" && this.subject
        ? 0
        : 1;
    if (shown <= 0) return;
    const arm = Math.min(14, frame.w / 5, frame.h / 5);
    const { x, y, w, h } = frame;
    pen.strokeStyle = `rgb(${dot} / ${(0.34 * shown).toFixed(3)})`;
    pen.lineWidth = 1.5;
    pen.lineCap = "round";
    pen.lineJoin = "round";
    pen.beginPath();
    for (const [cx, cy, sx, sy] of [
      [x, y, 1, 1],
      [x + w, y, -1, 1],
      [x, y + h, 1, -1],
      [x + w, y + h, -1, -1],
    ]) {
      pen.moveTo(cx + sx * arm, cy);
      pen.lineTo(cx, cy);
      pen.lineTo(cx, cy + sy * arm);
    }
    pen.stroke();
  }
}

const radiusOf = (level: number) => REST_RADIUS + clamp01(level) * (PEAK_RADIUS - REST_RADIUS);

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

function hueAt(hues: FieldPalette["hues"], at: number): Rgb {
  const spot = clamp01(at) * 2;
  const rgb = spot < 1 ? mix(hues[0], hues[1], spot) : mix(hues[1], hues[2], spot - 1);
  return [Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2])];
}

/** 画幅边上软一格，变形时不会一排点整齐地亮灭。 */
function edge(frame: Rect, x: number, y: number): number {
  const inside = Math.min(x - frame.x, frame.x + frame.w - x, y - frame.y, frame.y + frame.h - y);
  return clamp01((inside + PITCH / 2) / PITCH);
}

const within = (rect: Rect, x: number, y: number, slack: number): boolean =>
  x >= rect.x - slack &&
  x <= rect.x + rect.w + slack &&
  y >= rect.y - slack &&
  y <= rect.y + rect.h + slack;

/** 这个点成形到几成：离光越远起步越晚，像从一处化开。画面以外的点不参与。 */
function formAt(developing: Developing, x: number, y: number): number {
  const { rect, from } = developing;
  if (!within(rect, x, y, 1)) return 0;
  const far = Math.max(
    Math.hypot(rect.x - from.x, rect.y - from.y),
    Math.hypot(rect.x + rect.w - from.x, rect.y - from.y),
    Math.hypot(rect.x - from.x, rect.y + rect.h - from.y),
    Math.hypot(rect.x + rect.w - from.x, rect.y + rect.h - from.y),
    1,
  );
  const wait = (Math.hypot(x - from.x, y - from.y) / far) * FORM.spread;
  return smoothstep((ageOf(developing) - wait) / FORM.grow);
}

/** 走到成形过程的哪一刻；倒着放时从「已经连成一片」往回走。 */
const ageOf = (developing: Developing): number =>
  developing.reverse ? FORM.hold * 1.12 * (1 - developing.age / SHATTER_MS) : developing.age;

function pixelAt(sample: FieldSample, rect: Rect, x: number, y: number): Rgb {
  const col = Math.min(
    sample.cols - 1,
    Math.max(0, Math.floor(((x - rect.x) / rect.w) * sample.cols)),
  );
  const row = Math.min(
    sample.rows - 1,
    Math.max(0, Math.floor(((y - rect.y) / rect.h) * sample.rows)),
  );
  const at = (row * sample.cols + col) * 4;
  return [sample.rgb[at], sample.rgb[at + 1], sample.rgb[at + 2]];
}

function fillDots(pen: CanvasRenderingContext2D, dots: number[], style: string) {
  if (dots.length === 0) return;
  pen.fillStyle = style;
  pen.beginPath();
  for (let n = 0; n < dots.length; n += 3) {
    pen.moveTo(dots[n] + dots[n + 2], dots[n + 1]);
    pen.arc(dots[n], dots[n + 1], dots[n + 2], 0, TAU);
  }
  pen.fill();
}
