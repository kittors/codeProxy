/**
 * 一张从打印机里吐出来、挂在纸口下面的纸是怎么动的。
 *
 * 只算形状，不碰 DOM。纸沿长度方向取一串点，每一点有自己的前后倾角和左右扭转，从纸口往下一段段接起来，
 * 所以纸是弯的、连续的，不是一块板子在转。倾角由几个各自衰减的摆动叠出来：整张前后荡、中段拱成 S 形、
 * 左右扭、末尾那截卷边轻轻颤。走纸的顿挫、切纸的那一下、鼠标带起的风，都只是推它们一把。
 *
 * 停下来以后正文那一段是完全平的，字和没有动画时一样清楚；只有末尾保持着在纸卷里待久了的卷曲。
 */

/** 走一行纸的高度和用时。 */
const LINE = 24;
const LINE_SECONDS = 0.07;
/** 走纸一顿一顿的程度：0 是匀速，1 是每行之间完全停一下。 */
const STUTTER = 0.82;
/** 打完到切纸之间停多久。 */
const CUT_AFTER = 0.14;
/** 末尾卷起来的那一截有多长、卷到多斜（弧度）。 */
const CURL_LENGTH = 92;
const CURL_TILT = 0.62;
/** 沿纸长每隔多少取一个点。 */
export const SAMPLE = 4;
/** 眼睛离纸多远：近一点，前后摆动才看得出远近。 */
export const EYE = 760;
const SUBSTEP = 1 / 240;
/** 摆幅小到这个程度就当它停了，再小肉眼看不出来。 */
const STILL = 0.0012;

/** 纸上一点的位置和朝向。原点在纸口正中，y 往下、z 朝着人。 */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** 前后倾：正的是下半截朝人翘起来。 */
  tilt: number;
  /** 左右扭。 */
  yaw: number;
}

/** 一个会自己停下来的摆动。 */
interface Swing {
  at: number;
  speed: number;
}

const swing = (): Swing => ({ at: 0, speed: 0 });

/** 每张纸自己的一串随机数：同一条请求每次都摆得一样，不同的请求不一样。 */
export function seeded(text: string): () => number {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ (char.codePointAt(0) ?? 0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  };
}

/** 打到第几秒时一共走了多长的纸。只往前走，不会退回来。 */
export function fedAt(seconds: number, length: number): number {
  const lines = seconds / LINE_SECONDS;
  if (lines <= 0) return 0;
  const part = lines % 1;
  const eased = part - (STUTTER * Math.sin(2 * Math.PI * part)) / (2 * Math.PI);
  return Math.min(length, (Math.floor(lines) + eased) * LINE);
}

/** 整张纸打完要几秒。 */
export const feedSeconds = (length: number): number => Math.ceil(length / LINE) * LINE_SECONDS;

export class PaperMotion {
  /** 整张纸多长。 */
  length = 0;
  /** 已经露在外面多长。 */
  fed = 0;
  printing = false;

  private clock = 0;
  private line = 0;
  private cut = true;
  private readonly bend = swing();
  private readonly wave = swing();
  private readonly twist = swing();
  private readonly tail = swing();
  private poses: Pose[] = [];

  constructor(private readonly random: () => number) {}

  /** 从头打一张。 */
  print(length: number): void {
    this.length = length;
    this.fed = 0;
    this.clock = 0;
    this.line = 0;
    this.cut = false;
    this.printing = true;
    for (const each of [this.bend, this.wave, this.twist, this.tail]) {
      each.at = 0;
      each.speed = 0;
    }
    this.shape();
  }

  /** 直接到停稳的样子。 */
  settle(length = this.length): void {
    this.length = length;
    this.fed = length;
    this.cut = true;
    this.printing = false;
    for (const each of [this.bend, this.wave, this.twist, this.tail]) {
      each.at = 0;
      each.speed = 0;
    }
    this.shape();
  }

  /** 换了宽度、换了语言，纸变长或变短：接着原来的进度，不从头打。 */
  resize(length: number): void {
    if (this.printing) this.length = length;
    else {
      this.length = length;
      this.fed = length;
    }
    this.shape();
  }

  /** 鼠标带过一阵风。across、along 是划过的速度（像素每秒），at 是划在纸的几成高。 */
  gust(across: number, along: number, at: number): void {
    const reach = 0.25 + 0.75 * at;
    const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));
    this.twist.speed = clamp(this.twist.speed + across * 0.00007 * reach, 0.7);
    this.bend.speed = clamp(
      this.bend.speed + (Math.abs(across) * 0.00004 - along * 0.00006) * reach,
      0.55,
    );
    this.tail.speed = clamp(
      this.tail.speed + (Math.abs(across) + Math.abs(along)) * 0.00032 * at,
      2.4,
    );
  }

  /** 屋里的一点气流，只碰得动末尾那截卷边。 */
  breathe(): void {
    this.tail.speed += 0.55 + this.random() * 0.5;
  }

  /** 往前走一段时间；还在动就返回 true。 */
  step(seconds: number): boolean {
    let left = Math.min(seconds, 0.05);
    while (left > 1e-6) {
      const dt = Math.min(SUBSTEP, left);
      this.advance(dt);
      left -= dt;
    }
    const moving =
      this.printing ||
      [this.bend, this.wave, this.twist, this.tail].some(
        (each) => Math.abs(each.at) > STILL || Math.abs(each.speed) > STILL * 6,
      );
    if (!moving) this.settle();
    else this.shape();
    return moving;
  }

  /** 纸上离纸顶 at 远的那一点现在在哪。还没出纸口的部分贴着机芯，是直的。 */
  pose(at: number): Pose {
    const out = at - (this.length - this.fed);
    if (out <= 0 || this.poses.length === 0) return { x: 0, y: out, z: 0, tilt: 0, yaw: 0 };
    const index = Math.min(out / SAMPLE, this.poses.length - 1);
    const from = this.poses[Math.floor(index)];
    const to = this.poses[Math.min(Math.floor(index) + 1, this.poses.length - 1)];
    const mix = index - Math.floor(index);
    const blend = (key: keyof Pose) => from[key] + (to[key] - from[key]) * mix;
    return { x: blend("x"), y: blend("y"), z: blend("z"), tilt: blend("tilt"), yaw: blend("yaw") };
  }

  private advance(dt: number): void {
    // 露在外面的越短越硬、越快停；整张都出来以后慢慢荡。
    const reach = Math.max(this.fed, 48);
    const pace = Math.min(2.6, Math.sqrt(420 / reach));
    let push = 0;
    if (this.printing) {
      this.clock += dt;
      const before = this.fed;
      this.fed = fedAt(this.clock, this.length);
      const part = (this.clock / LINE_SECONDS) % 1;
      push = this.fed < this.length ? Math.sin(2 * Math.PI * part) : 0;
      const line = Math.floor(this.fed / LINE);
      if (line !== this.line) {
        // 每走一行，纸口就推它一下，力道和方向都不一样。
        this.line = line;
        this.bend.speed += (this.random() - 0.38) * 0.34;
        this.twist.speed += (this.random() - 0.5) * 0.42;
        this.tail.speed += (this.random() - 0.3) * 0.9;
      }
      if (this.fed >= this.length && before >= this.length && !this.cut) {
        if (this.clock > feedSeconds(this.length) + CUT_AFTER) {
          // 切刀落下来：纸上端一紧，整张弹一下。
          this.cut = true;
          this.printing = false;
          this.bend.speed -= 0.42;
          this.wave.speed += 0.7;
          this.tail.speed += 1.1;
        }
      }
    }
    ease(this.bend, 6.6 * pace, 0.21, 0, dt);
    ease(this.wave, 17 * pace, 0.13, push * 26, dt);
    ease(this.twist, 9.2 * pace, 0.17, 0, dt);
    ease(this.tail, 15, 0.1, 0, dt);
  }

  /** 从纸口开始，一小段一小段往下接。 */
  private shape(): void {
    const count = Math.max(1, Math.ceil(this.fed / SAMPLE));
    const poses: Pose[] = [];
    // 刚探出来的一小截没有多少好摆的。
    const slack = Math.min(1, this.fed / 190);
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i <= count; i += 1) {
      const out = Math.min(i * SAMPLE, this.fed);
      const along = this.fed > 0 ? out / this.fed : 0;
      const fromEnd = this.fed - out;
      const curl = fromEnd < CURL_LENGTH ? ((CURL_LENGTH - fromEnd) / CURL_LENGTH) ** 1.7 : 0;
      const tilt =
        slack *
          (this.bend.at * Math.sin((along * Math.PI) / 2) +
            this.wave.at * 0.12 * Math.sin(along * Math.PI * 1.5)) +
        curl * (CURL_TILT + this.tail.at) * Math.min(1, this.fed / CURL_LENGTH);
      const yaw = slack * this.twist.at * Math.sin((along * Math.PI) / 2);
      poses.push({ x, y, z, tilt, yaw });
      const next = Math.min((i + 1) * SAMPLE, this.fed) - out;
      const forward = Math.sin(tilt) * next;
      x += Math.sin(yaw) * forward;
      y += Math.cos(tilt) * next;
      z += Math.cos(yaw) * forward;
    }
    this.poses = poses;
  }
}

function ease(each: Swing, pace: number, drag: number, push: number, dt: number): void {
  each.speed += (push - 2 * drag * pace * each.speed - pace * pace * each.at) * dt;
  each.at += each.speed * dt;
}
