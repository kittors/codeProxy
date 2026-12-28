import { blendHue, mix, type Rgb } from "./color";
import { bandAt, bend, layBands, pickWeighted, timeAt, type Band } from "./geometry";

/**
 * 流向图的画面。一张画布：两侧的彩色带子，带子上走着的小标签。标签穿过正中的磨砂玻璃时换样子
 * ——左边还认得出是什么（「密码」「sk-…」），右边只剩一排圆点。玻璃是盖在上面的 DOM，它后面的
 * 东西是糊的，换的那一下就在里头。
 *
 * 只管画；节点、玻璃和文字是 DOM，点按和读屏都在那边。离开屏幕、切到后台都会停。
 */

export type { Rgb };

export interface FlowPalette {
  /** 玻璃跟前的颜色：各家的颜色到这儿都化成它。 */
  glass: Rgb;
  ink: Rgb;
  surface: Rgb;
  dark: boolean;
  font: string;
}

export interface FlowNodeSpot {
  id: string;
  weight: number;
  /** 节点中心在横向（v）上的位置。 */
  at: number;
  /** 浅色、深色界面各自的颜色。 */
  tint: [Rgb, Rgb];
}

export interface FlowToken {
  text: string;
  color: Rgb;
  category: string;
  weight: number;
}

export interface FlowScene {
  vertical: boolean;
  inputs: FlowNodeSpot[];
  outputs: FlowNodeSpot[];
  tokens: FlowToken[];
}

export interface FlowFocus {
  input: string | null;
  output: string | null;
  category: string | null;
}

interface Traveller {
  token: FlowToken;
  input: number;
  output: number;
  /** 在各自那条带子里靠哪一边，-1 到 1。 */
  inSway: number;
  outSway: number;
  /** 已经走过的路程占整段的比例。 */
  at: number;
}

interface Sprite {
  plain: HTMLCanvasElement;
  masked: HTMLCanvasElement;
  width: number;
}

const HEIGHT = 22;
const DPR_LIMIT = 3;
/** 每秒走多少像素；路短就到得早，不会在窄的地方慢吞吞地挪。 */
const SPEED = 88;
const SPEED_VERTICAL = 52;
/** 前后两个标签隔多远：横着走要让出一个标签的宽度，竖着走让出高度就够。 */
const APART = 78;
const APART_VERTICAL = 34;
/** 带子第一次出现时顺着流向铺开。 */
const REVEAL = 1100;
/** 带子在玻璃上排开的长度占整条玻璃的比例。 */
const SPAN = 0.94;

/**
 * 带子从节点（0）到玻璃（1）有多浓：先柔柔地浮出来，再一路加深。深色底上要浓得多才透得出颜色。
 */
const strengthAt = (at: number, dark: boolean) => {
  const rise = smooth(Math.min(1, at / 0.32));
  return rise * (dark ? 0.36 + 0.36 * at : 0.19 + 0.17 * at);
};
const STOPS = 14;

const rgba = ([r, g, b]: Rgb, alpha: number) => `rgba(${r},${g},${b},${alpha})`;
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const ease = (t: number) => 1 - (1 - t) ** 3;
const smooth = (t: number) => t * t * (3 - 2 * t);

export class FlowEngine {
  private readonly context: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scene: FlowScene = { vertical: false, inputs: [], outputs: [], tokens: [] };
  private bandsIn: Band[] = [];
  private bandsOut: Band[] = [];
  private palette: FlowPalette | null = null;
  private focus: FlowFocus = { input: null, output: null, category: null };
  private litIn: number[] = [];
  private litOut: number[] = [];
  private travellers: Traveller[] = [];
  private sprites = new Map<string, Sprite>();
  private frame = 0;
  private last = 0;
  /** 上一个标签出发以后又走了多远。 */
  private sinceSpawn = APART;
  private reveal = 0;
  private roll = 0.37;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d");
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.dpr = Math.min(DPR_LIMIT, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.sprites.clear();
    this.layout();
  }

  setPalette(palette: FlowPalette) {
    this.palette = palette;
    this.sprites.clear();
  }

  setScene(scene: FlowScene) {
    this.scene = scene;
    this.layout();
    // 节点换了：指着旧节点的标签走不完了。
    this.travellers = this.travellers.filter(
      (one) => one.input < scene.inputs.length && one.output < scene.outputs.length,
    );
  }

  setFocus(focus: FlowFocus) {
    this.focus = focus;
    // 换了要看的东西，下一个标签早点来，不用等上一个走远。
    this.sinceSpawn = Math.max(this.sinceSpawn, APART * 0.7);
  }

  start() {
    if (this.frame) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** 不动的一帧：带子铺满，几个标签摆在路上，左右各是什么样一眼看得出来。 */
  still() {
    this.reveal = 1;
    this.settleLight(1);
    this.travellers = [];
    for (const at of [0.12, 0.27, 0.39, 0.62, 0.74, 0.88]) {
      this.spawn();
      const one = this.travellers[this.travellers.length - 1];
      if (one) one.at = at;
    }
    this.draw();
  }

  private get length() {
    return this.scene.vertical ? this.height : this.width;
  }

  private layout() {
    const { inputs, outputs, vertical } = this.scene;
    const across = vertical ? this.width : this.height;
    const span = across * SPAN;
    const lay = (nodes: FlowNodeSpot[]) =>
      layBands(
        nodes.map((n) => n.weight),
        nodes.map((n) => n.at),
        (across - span) / 2,
        span,
      );
    this.bandsIn = lay(inputs);
    this.bandsOut = lay(outputs);
    this.litIn = inputs.map((_, index) => this.litIn[index] ?? 1);
    this.litOut = outputs.map((_, index) => this.litOut[index] ?? 1);
  }

  /** 可重复的伪随机：不影响别处，也不需要真的随机。 */
  private random() {
    this.roll = (this.roll * 9301 + 0.49297) % 1;
    return this.roll;
  }

  private tick = (now: number) => {
    // 切走再回来时一帧可能隔了几秒，按最多 50 毫秒算，标签不会瞬移。
    const delta = this.last ? Math.min(50, now - this.last) : 16;
    this.last = now;
    this.reveal = Math.min(1, this.reveal + delta / REVEAL);
    this.settleLight(1 - Math.exp(-delta / 90));
    const { vertical } = this.scene;
    const step = (delta / 1000) * (vertical ? SPEED_VERTICAL : SPEED);
    this.sinceSpawn += step;
    if (this.reveal > 0.35 && this.sinceSpawn >= (vertical ? APART_VERTICAL : APART)) {
      this.sinceSpawn = 0;
      this.spawn();
    }
    for (const one of this.travellers) one.at += step / this.length;
    this.travellers = this.travellers.filter((one) => one.at < 1);
    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  private settleLight(step: number) {
    const toward = (list: number[], nodes: FlowNodeSpot[], id: string | null) => {
      const found = id !== null && nodes.some((node) => node.id === id);
      nodes.forEach((node, index) => {
        const goal = found ? (node.id === id ? 1.45 : 0.3) : 1;
        list[index] += (goal - list[index]) * step;
      });
    };
    toward(this.litIn, this.scene.inputs, this.focus.input);
    toward(this.litOut, this.scene.outputs, this.focus.output);
  }

  /**
   * 放一个新标签。先在玻璃上抽一个位置，它在哪条带子的地盘上就从哪来、到哪去：标签一直待在带子
   * 里，直直地穿过玻璃。两侧都指定了又对不齐时，才在玻璃后面斜着换过去。
   */
  private spawn() {
    const { inputs, outputs, tokens } = this.scene;
    const { input, output, category } = this.focus;
    if (inputs.length === 0 || outputs.length === 0) return;
    const from = input === null ? -1 : inputs.findIndex((node) => node.id === input);
    const to = output === null ? -1 : outputs.findIndex((node) => node.id === output);
    const kinds = category && tokens.some((token) => token.category === category) ? category : null;
    const kind = pickWeighted(
      // 少见的类别按比例几乎抽不到，开个方让它们也露面。
      tokens.map((token) => (kinds && token.category !== kinds ? 0 : Math.sqrt(token.weight))),
      this.random(),
    );
    if (kind < 0) return;
    const sway = this.random() * 1.6 - 0.8;
    const spot = (bands: Band[], index: number) => bands[index].gate + sway * bands[index].gateHalf;
    const across = this.scene.vertical ? this.width : this.height;
    const anywhere = across * (0.5 + (this.random() - 0.5) * SPAN * 0.96);
    const entry =
      from >= 0 ? spot(this.bandsIn, from) : to >= 0 ? spot(this.bandsOut, to) : anywhere;
    const exit = to >= 0 ? spot(this.bandsOut, to) : entry;
    const lane = (bands: Band[], fixed: number, v: number) => {
      const index = fixed >= 0 ? fixed : bandAt(bands, v);
      const band = bands[index];
      return { index, sway: Math.max(-1, Math.min(1, (v - band.gate) / band.gateHalf)) };
    };
    const enter = lane(this.bandsIn, from, entry);
    const leave = lane(this.bandsOut, to, exit);
    this.travellers.push({
      token: tokens[kind],
      input: enter.index,
      output: leave.index,
      inSway: enter.sway,
      outSway: leave.sway,
      at: 0,
    });
  }

  private draw() {
    const { context, palette, width, height } = this;
    if (!context || !palette || width < 2) return;
    context.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    const mid = this.length / 2;
    const shown = ease(this.reveal) * this.length;
    context.save();
    context.beginPath();
    if (this.scene.vertical) context.rect(0, 0, width, shown);
    else context.rect(0, 0, shown, height);
    context.clip();
    const { inputs, outputs } = this.scene;
    this.bandsIn.forEach((band, index) =>
      this.ribbon(band, 0, mid, this.litIn[index], inputs[index]),
    );
    this.bandsOut.forEach((band, index) =>
      this.ribbon(band, this.length, mid, this.litOut[index], outputs[index]),
    );
    context.restore();
    for (const one of this.travellers) this.token(one);
  }

  private point(u: number, v: number): [number, number] {
    return this.scene.vertical ? [v, u] : [u, v];
  }

  /** 一条带子：`edge` 是节点那一头，`mid` 是玻璃。 */
  private ribbon(band: Band, edge: number, mid: number, lit: number, node: FlowNodeSpot) {
    const context = this.context as CanvasRenderingContext2D;
    const { dark, glass, surface } = this.palette as FlowPalette;
    const tint = node.tint[dark ? 1 : 0];
    const control = (edge + mid) / 2;
    const line = (side: 1 | -1) => ({
      a: band.at + side * band.half,
      b: band.gate + side * band.gateHalf,
    });
    const top = line(-1);
    const bottom = line(1);
    context.beginPath();
    context.moveTo(...this.point(edge, top.a));
    context.bezierCurveTo(
      ...this.point(control, top.a),
      ...this.point(control, top.b),
      ...this.point(mid, top.b),
    );
    context.lineTo(...this.point(mid, bottom.b));
    context.bezierCurveTo(
      ...this.point(control, bottom.b),
      ...this.point(control, bottom.a),
      ...this.point(edge, bottom.a),
    );
    context.closePath();
    const paint = context.createLinearGradient(...this.point(edge, 0), ...this.point(mid, 0));
    // 颜色直接和卡片的底色兑好再画，不用半透明：很淡的半透明渐变只剩几十档，会看出一条条竖纹。
    // 贴着节点的那一头从底色开始，不露出一刀切的边。
    for (let stop = 0; stop <= STOPS; stop += 1) {
      const at = stop / STOPS;
      // 深色底上橙色一淡就成了褐色，所以早一点往玻璃那头的颜色走。
      const turn = Math.max(0, at - (dark ? 0.08 : 0.26)) * (dark ? 0.98 : 1.1);
      const color = blendHue(tint, glass, turn, dark ? 1.35 : 1.1);
      const strength = Math.min(1, strengthAt(at, dark) * lit);
      paint.addColorStop(at, rgba(mix(surface, color, strength), 1));
    }
    context.fillStyle = paint;
    context.fill();
  }

  private token(one: Traveller) {
    const context = this.context as CanvasRenderingContext2D;
    const { vertical } = this.scene;
    const length = this.length;
    const mid = length / 2;
    const inward = this.bandsIn[one.input];
    const outward = this.bandsOut[one.output];
    if (!inward || !outward) return;
    const sprite = this.sprite(one.token);
    // 两头各让出半个标签，不会被画布的边切掉一块。
    const inset = Math.min(mid, (vertical ? HEIGHT : sprite.width) / 2 + 4);
    const u = inset + one.at * (length - inset * 2);
    const before = u < mid;
    const place = (band: Band, sway: number, t: number) =>
      bend(band.at, band.gate, t) + sway * bend(band.half, band.gateHalf, t);
    const enter = inward.gate + one.inSway * inward.gateHalf;
    const leave = outward.gate + one.outSway * outward.gateHalf;
    const blend = smooth(Math.min(1, Math.max(0, (u - mid * 0.72) / (mid * 0.56))));
    const v = before
      ? place(inward, one.inSway, timeAt(0, mid, u)) + (leave - enter) * blend
      : place(outward, one.outSway, 1 - timeAt(mid, length, u)) + (enter - leave) * (1 - blend);
    const lit = before ? this.litIn[one.input] : this.litOut[one.output];
    const { category } = this.focus;
    const dimmed =
      category !== null &&
      one.token.category !== category &&
      this.scene.tokens.some((token) => token.category === category);
    // 刚离开节点时浮出来，快到时融进去。
    const span = vertical ? 0.14 : 0.1;
    const fade = Math.max(0, Math.min(1, one.at / span, (1 - one.at) / span));
    const alpha = fade * Math.min(1, lit) * (dimmed ? 0.12 : 1);
    if (alpha <= 0.01) return;
    const scale = 0.8 + 0.2 * ease(fade);
    // 竖着走时标签比带子宽，贴边的那条不能伸出画布。
    const room = vertical ? sprite.width / 2 + 4 : HEIGHT / 2 + 4;
    const across = vertical ? this.width : this.height;
    const [x, y] = this.point(u, Math.min(across - room, Math.max(room, v)));
    const w = sprite.width * scale;
    const h = HEIGHT * scale;
    const pad = 6 * scale;
    context.globalAlpha = alpha;
    context.drawImage(
      before ? sprite.plain : sprite.masked,
      x - w / 2 - pad,
      y - h / 2 - pad,
      w + pad * 2,
      h + pad * 2,
    );
    context.globalAlpha = 1;
  }

  /** 标签先画成小图：字只排一次，走的时候只是贴图。 */
  private sprite(token: FlowToken): Sprite {
    const key = `${token.text}|${token.color.join()}`;
    const made = this.sprites.get(key);
    if (made) return made;
    const { font, surface, ink, dark } = this.palette as FlowPalette;
    const scale = this.dpr;
    const measure = this.context as CanvasRenderingContext2D;
    measure.save();
    measure.font = font;
    const width = Math.round(measure.measureText(token.text).width + 30);
    measure.restore();
    const lift = dark ? mix(surface, WHITE, 0.17) : surface;
    const sheet = (paint: (context: CanvasRenderingContext2D) => void) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil((width + 12) * scale);
      canvas.height = Math.ceil((HEIGHT + 12) * scale);
      const context = canvas.getContext("2d");
      if (!context) return canvas;
      context.setTransform(scale, 0, 0, scale, 6 * scale, 6 * scale);
      // 两种标签是同一张小白片，影子也一样；变的只是上面写的东西。
      context.save();
      context.shadowColor = dark ? "rgba(0,0,0,0.55)" : "rgba(24,42,92,0.18)";
      context.shadowBlur = 5 * scale;
      context.shadowOffsetY = 1.5 * scale;
      context.fillStyle = rgba(lift, 1);
      context.beginPath();
      context.roundRect(0, 0, width, HEIGHT, HEIGHT / 2);
      context.fill();
      context.restore();
      paint(context);
      return canvas;
    };
    const dot = (context: CanvasRenderingContext2D, x: number, radius: number) => {
      context.beginPath();
      context.arc(x, HEIGHT / 2, radius, 0, Math.PI * 2);
      context.fill();
    };
    const plain = sheet((context) => {
      context.fillStyle = rgba(token.color, 1);
      dot(context, 11, 3);
      context.font = font;
      context.textBaseline = "middle";
      context.fillStyle = rgba(ink, 0.88);
      context.fillText(token.text, 19, HEIGHT / 2 + 0.5);
    });
    const masked = sheet((context) => {
      context.fillStyle = rgba(token.color, dark ? 0.1 : 0.13);
      context.beginPath();
      context.roundRect(0, 0, width, HEIGHT, HEIGHT / 2);
      context.fill();
      const step = 7;
      const dots = Math.max(3, Math.min(7, Math.floor((width - 18) / step)));
      context.fillStyle = rgba(mix(token.color, dark ? WHITE : BLACK, dark ? 0.3 : 0.06), 1);
      for (let index = 0; index < dots; index += 1) {
        dot(context, width / 2 + (index - (dots - 1) / 2) * step, 2);
      }
    });
    const sprite = { plain, masked, width };
    this.sprites.set(key, sprite);
    return sprite;
  }
}
