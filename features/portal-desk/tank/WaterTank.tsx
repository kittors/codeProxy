import {
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { RouterFace, type RouterMood } from "./RouterFace";
import { easePalette, paintBackWave, paintFrontWave, readPalette, type WaterPalette } from "./waterPainter";
import {
  SURFACE_POINTS,
  createSurface,
  pushSurface,
  stepSurface,
  surfaceAt,
  tiltSurface,
  waterline,
} from "./waterSurface";
import { prefersReducedMotion } from "../shell/motion";
import "../styles/tank.css";

export type WaterTone = "ok" | "low" | "out";

export interface WaterTankHandle {
  /** 在 at（0–1，从左到右）处溅一下。 */
  splash: (at: number, force: number) => void;
}

const DROPS = 9;
const BUBBLES = 6;
const FRAME = 1000 / 60;
/** 没人碰的时候，水轻轻荡这么久就停下来，之后一帧都不画。 */
const IDLE_MS = 6_000;
/** 机器人站在水箱的哪个位置（从左到右）。 */
const BOT_AT = 0.82;
/** 高分屏上超过两倍的像素，水面看不出区别，只多花力气。 */
const MAX_DPR = 2;

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

/** 要装到多满（离箱底的比例）。top 是直接指定水面离箱顶多少像素，箱子高矮变了水面也不动。 */
const fillOf = (level: number, top: number | undefined, height: number) =>
  top === undefined || height <= 0 ? waterline(level) : Math.max(0.05, 1 - top / height);

/**
 * 一箱水。水位就是剩余额度，不用读数也看得出还剩多少；指针划过会起浪，点一下会溅水，
 * 小机器人浮在上面跟着晃。
 *
 * 文字画两份：水上那份是墨色，水下那份是白色，沿静水面平着裁开，所以水漫到哪里字都读得清
 * （placeWords 保证停稳后水面不从字上穿过）。第二份只给眼睛看（aria-hidden + inert）。
 *
 * 水画在两块画布上，机器人和字夹在中间。画面都直接写，不经过 React；水平静下来就停止刷新。
 */
export function WaterTank({
  level,
  tone = "ok",
  mood,
  busy = false,
  top,
  children,
  overlay,
  className,
  ref,
}: {
  /** 0–1。 */
  level: number;
  /** 不按比例、直接指定水面离箱顶多少像素。 */
  top?: number;
  tone?: WaterTone;
  mood: RouterMood;
  /** 正在读数：水面一直有动静。 */
  busy?: boolean;
  /** 画在水箱里的字；submerged 为 true 的是水下那份，别在里面放 id 或 testid。 */
  children: (submerged: boolean) => ReactNode;
  /** 浮在水上的控件（输入框、按钮），决定箱子的高度。 */
  overlay?: ReactNode;
  className?: string;
  ref?: Ref<WaterTankHandle>;
}) {
  const root = useRef<HTMLDivElement | null>(null);
  const back = useRef<HTMLCanvasElement | null>(null);
  const front = useRef<HTMLCanvasElement | null>(null);
  const wet = useRef<HTMLDivElement | null>(null);
  const bot = useRef<HTMLButtonElement | null>(null);

  const water = useRef({
    surface: createSurface(),
    /** 水面离箱底的比例和它的速度，带一点过冲地追 level / top 要求的位置。 */
    fill: 0,
    speed: 0,
    level,
    top,
    dunk: 0,
    dunkSpeed: 0,
    busy,
    width: 0,
    height: 0,
    clock: Math.random() * 40,
    /** 微波走得多快：1 是平常，0 是停住。停住时波形留着，不抹平。 */
    pace: 1,
    touchedAt: 0,
    drops: [] as Drop[],
    bubbles: Array.from({ length: BUBBLES }, (_, index) => ({
      x: 0.08 + ((index * 0.37) % 0.86),
      rise: (index * 0.29) % 1,
      r: 1.8 + ((index * 1.7) % 2.6),
      pace: 0.001 + ((index * 0.7) % 1) * 0.001,
    })),
  });
  const wake = useRef<() => void>(() => undefined);
  const recolor = useRef<() => void>(() => undefined);

  const splash = (at: number, force: number) => {
    const state = water.current;
    pushSurface(state.surface, at, force);
    if (force > 3 && !prefersReducedMotion()) {
      const y = state.height * (1 - state.fill) + surfaceAt(state.surface, at);
      const count = Math.min(DROPS - state.drops.length, Math.round(force));
      for (let i = 0; i < count; i += 1) {
        const spread = Math.random() - 0.5;
        state.drops.push({
          x: at * state.width + spread * 18,
          y: y - 3,
          vx: spread * 3.6,
          vy: -(1.8 + Math.random() * force * 0.7),
          r: 1.2 + Math.random() * 2,
        });
      }
    }
    wake.current();
  };
  useImperativeHandle(ref, () => ({ splash }));

  useEffect(() => {
    const state = water.current;
    const before = state.level;
    state.level = level;
    state.top = top;
    if (Math.abs(before - level) > 0.02) tiltSurface(state.surface, level > before ? 0.9 : -0.9);
    wake.current();
  }, [level, top]);

  useEffect(() => {
    water.current.busy = busy;
    wake.current();
  }, [busy]);

  useEffect(() => recolor.current(), [tone]);

  useEffect(() => {
    const node = root.current;
    if (!node) return undefined;
    const state = water.current;
    const still = prefersReducedMotion();
    const pens: CanvasRenderingContext2D[] = [];
    let palette: WaterPalette | null = null;
    let goal: WaterPalette | null = null;
    let frame = 0;
    let last = 0;
    let lag = 0;
    let visible = true;
    let botHeight = 0;
    let clip = "";

    const paint = () => {
      const { width, height, surface, clock } = state;
      if (!width || !height || !palette || pens.length < 2) return;
      const base = height * (1 - state.fill);
      const heights: number[] = [];
      const behind: number[] = [];
      for (let i = 0; i < SURFACE_POINTS; i += 1) {
        const x = (i / (SURFACE_POINTS - 1)) * width;
        heights.push(base + surface.y[i] + Math.sin(x / 96 + clock * 1.1) * 1.3 + Math.sin(x / 51 - clock * 1.5) * 0.5);
        behind.push(base - 6 + surface.y[SURFACE_POINTS - 1 - i] * 0.5 + Math.sin(x / 122 - clock * 0.8 + 2) * 2.4);
      }
      paintBackWave(pens[0], behind, width, height, palette);
      const depth = height - base;
      const bubbles = state.bubbles.map((bubble, index) => ({
        x: bubble.x * width + Math.sin(clock * 2 + index * 1.9) * 4,
        y: height + 6 - bubble.rise * depth,
        // 快到水面时变小消失，看着像破了。
        r: depth < 40 ? 0 : bubble.r * Math.min(1, (1 - bubble.rise) * 6),
      }));
      paintFrontWave(pens[1], heights, width, height, palette, bubbles, state.drops);

      // 裁剪线只在水位变的时候动；水面自己起伏时，字离它还有十几像素。
      const line = `inset(${base.toFixed(1)}px 0 0)`;
      if (wet.current && line !== clip) {
        clip = line;
        wet.current.style.clipPath = line;
      }

      const robot = bot.current;
      if (robot) {
        const at = BOT_AT * (SURFACE_POINTS - 1);
        const index = Math.floor(at);
        const slope = (heights[index + 2] - heights[index - 2]) / ((4 / (SURFACE_POINTS - 1)) * width);
        // 水太浅就站在箱底，不沉到箱子外面去。
        const y = Math.min(heights[index] - botHeight * 0.7 + state.dunk, height - botHeight - 4);
        robot.style.transform = `translate3d(-50%, ${y.toFixed(2)}px, 0) rotate(${(Math.atan(slope) * 40).toFixed(2)}deg)`;
      }
    };

    /** 往前一帧；返回画面是否还在动。 */
    const advance = (now: number) => {
      const energy = stepSurface(state.surface);
      const idle = !state.busy && now - state.touchedAt > IDLE_MS;
      state.pace += ((idle ? 0 : state.busy ? 1.6 : 1) - state.pace) * 0.025;
      state.clock += state.pace / 60;
      if (state.busy && Math.random() < 0.05) pushSurface(state.surface, Math.random(), 0.5 + Math.random() * 0.7, 4);

      const target = fillOf(state.level, state.top, state.height);
      state.speed += (target - state.fill) * 0.0125 - state.speed * 0.1;
      state.fill += state.speed;
      state.dunkSpeed += -state.dunk * 0.035 - state.dunkSpeed * 0.09;
      state.dunk += state.dunkSpeed;

      const base = state.height * (1 - state.fill);
      state.drops = state.drops.filter((drop) => {
        drop.vy += 0.4;
        drop.x += drop.vx;
        drop.y += drop.vy;
        if (drop.vy <= 0 || drop.y <= base) return true;
        pushSurface(state.surface, drop.x / state.width, drop.r * 0.16, 1);
        return false;
      });
      for (const bubble of state.bubbles) bubble.rise = (bubble.rise + bubble.pace * state.pace) % 1;
      const shifting = palette && goal ? easePalette(palette, goal, 0.09) : 0;
      return (
        !idle ||
        state.pace > 0.02 ||
        state.drops.length > 0 ||
        energy > 0.5 ||
        shifting > 0 ||
        Math.abs(state.speed) > 0.0002 ||
        Math.abs(target - state.fill) > 0.0008 ||
        Math.abs(state.dunk) > 0.2
      );
    };

    const tick = (now: number) => {
      frame = 0;
      lag = Math.min(FRAME * 4, lag + (last ? now - last : FRAME));
      last = now;
      let moving = true;
      let stepped = false;
      while (lag >= FRAME - 0.5) {
        lag = Math.max(0, lag - FRAME);
        moving = advance(now);
        stepped = true;
      }
      // 120Hz 的屏幕上两次刷新才走一步，中间那次没有新东西可画。
      if (stepped) paint();
      if (moving && visible) frame = window.requestAnimationFrame(tick);
      else last = 0;
    };

    const start = () => {
      state.touchedAt = performance.now();
      if (still) {
        state.fill = fillOf(state.level, state.top, state.height);
        if (palette && goal) easePalette(palette, goal, 1);
        paint();
        return;
      }
      if (!frame && visible && state.width) frame = window.requestAnimationFrame(tick);
    };
    wake.current = start;
    recolor.current = () => {
      if (!palette) return;
      goal = readPalette(node);
      start();
    };

    const measure = () => {
      const before = state.height;
      state.width = node.clientWidth;
      state.height = node.clientHeight;
      // 水面按离箱顶的像素定时，箱子一高一矮水面就该停在原处：fill 是比例，不换算会先跟着跑再慢慢追回来。
      if (state.top !== undefined && before > 0 && state.height > 0 && before !== state.height) {
        state.fill = Math.max(0, 1 - ((1 - state.fill) * before) / state.height);
      }
      botHeight = bot.current?.offsetHeight ?? 0;
      if (!state.width || !state.height) return;
      const scale = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      pens.length = 0;
      for (const canvas of [back.current, front.current]) {
        const pen = canvas?.getContext("2d");
        if (!canvas || !pen) return;
        canvas.width = Math.round(state.width * scale);
        canvas.height = Math.round(state.height * scale);
        pen.setTransform(canvas.width / state.width, 0, 0, canvas.height / state.height, 0, 0);
        pens.push(pen);
      }
      palette ??= readPalette(node);
      // 改尺寸会清空画布，得马上补一笔，不然闪一下。
      paint();
      start();
    };
    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(node);
    const seen =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            const shown = entry.isIntersecting && !visible;
            visible = entry.isIntersecting;
            // 滚回来时接着把没走完的走完；本来就停着的不必叫醒。
            if (shown && !frame && !still) frame = window.requestAnimationFrame(tick);
          });
    seen?.observe(node);
    const theme = new MutationObserver(() => recolor.current());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      wake.current = () => undefined;
      recolor.current = () => undefined;
      if (frame) window.cancelAnimationFrame(frame);
      resize?.disconnect();
      seen?.disconnect();
      theme.disconnect();
    };
  }, []);

  const stroke = useRef<{ x: number; y: number } | null>(null);
  const place = (event: ReactPointerEvent) => {
    const box = root.current?.getBoundingClientRect();
    return box ? { x: event.clientX - box.left, y: event.clientY - box.top } : { x: 0, y: 0 };
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    // 手指划过是在滚页面，不搅水。
    if (event.pointerType === "touch") return;
    const at = place(event);
    const from = stroke.current;
    stroke.current = at;
    const { width, height } = water.current;
    if (!from || !width) return;
    const base = height * (1 - water.current.fill);
    // 离水面越近推得越动；从水面上方划过也带起一点风浪。
    const near = Math.max(0, 1 - Math.abs(at.y - base) / 90);
    const force = Math.max(-1.6, Math.min(1.6, (at.y - from.y) * 0.09 + Math.abs(at.x - from.x) * 0.025)) * near;
    if (Math.abs(force) > 0.05) splash(at.x / width, force);
  };

  /** 点一下溅一点水。用 click 而不是按下：手指按下去多半是要滚页面。 */
  const onClick = (event: ReactPointerEvent | React.MouseEvent) => {
    const box = root.current?.getBoundingClientRect();
    if (box?.width) splash((event.clientX - box.left) / box.width, 5);
  };

  const dunk = () => {
    water.current.dunkSpeed += 4.5;
    splash(BOT_AT, 6);
  };

  return (
    <div
      ref={root}
      className={className ? `dk-tank ${className}` : "dk-tank"}
      data-tone={tone}
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        stroke.current = null;
      }}
      onClick={onClick}
    >
      <div className="dk-tank-glass" aria-hidden="true" />
      {/* 后浪、机器人、前浪叠着放：机器人泡在两层水中间。 */}
      <canvas ref={back} className="dk-tank-water" aria-hidden="true" />
      <div className="dk-tank-text">{children(false)}</div>
      <button
        ref={bot}
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="dk-tank-bot"
        onClick={(event) => {
          event.stopPropagation();
          dunk();
        }}
      >
        <RouterFace mood={mood} />
      </button>
      <canvas ref={front} className="dk-tank-water" aria-hidden="true" />
      <div className="dk-tank-rim" aria-hidden="true" />
      <div ref={wet} className="dk-tank-text" data-wet="" aria-hidden="true" inert>
        {children(true)}
      </div>
      {overlay}
    </div>
  );
}
