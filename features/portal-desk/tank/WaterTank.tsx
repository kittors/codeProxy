import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { RouterFace, type RouterMood } from "./RouterFace";
import {
  SURFACE_POINTS,
  createSurface,
  curveThrough,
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

const DROPS = 18;
const BUBBLES = 7;
const FRAME = 1000 / 60;
/** 没人碰的时候，水轻轻荡这么久就停下来，不一直占着处理器。 */
const IDLE_MS = 14_000;
/** 机器人站在水箱的哪个位置（从左到右）。 */
const BOT_AT = 0.82;

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  live: boolean;
}

/** 要装到多满（离箱底的比例）。top 是直接指定水面离箱顶多少像素，箱子高矮变了水面也不动。 */
const fillOf = (level: number, top: number | undefined, height: number) =>
  top === undefined || height <= 0 ? waterline(level) : Math.max(0.05, 1 - top / height);

/**
 * 一箱水。水位就是剩余额度，不用读数也看得出还剩多少；指针划过会起浪，点一下会溅水，
 * 小机器人浮在上面跟着晃。
 *
 * 文字画两份：水上那份是墨色，水下那份是白色，用和水面同一条曲线裁开，所以水漫到哪里字都读得清。
 * 第二份只给眼睛看（aria-hidden + inert）。
 *
 * 所有画面都直接写 DOM，不经过 React：每帧 setState 会把整页拖慢。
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
  const uid = useId().replaceAll(":", "");
  const root = useRef<HTMLDivElement | null>(null);
  const back = useRef<SVGPathElement | null>(null);
  const front = useRef<SVGPathElement | null>(null);
  const shine = useRef<SVGPathElement | null>(null);
  const crest = useRef<SVGPathElement | null>(null);
  const drops = useRef<SVGGElement | null>(null);
  const bubbles = useRef<SVGGElement | null>(null);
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
    /** 环境波的幅度，0–1。 */
    sway: 1,
    touchedAt: 0,
    drops: Array.from({ length: DROPS }, (): Drop => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, live: false })),
    bubbles: Array.from({ length: BUBBLES }, (_, index) => ({
      x: 0.08 + ((index * 0.37) % 0.86),
      rise: (index * 0.29) % 1,
      r: 2 + ((index * 1.7) % 3.4),
      pace: 0.0011 + ((index * 0.7) % 1) * 0.0012,
    })),
  });
  const wake = useRef<() => void>(() => undefined);

  const splash = (at: number, force: number) => {
    const state = water.current;
    pushSurface(state.surface, at, force);
    if (force > 5 && !prefersReducedMotion()) {
      const y = state.height * (1 - state.fill) + surfaceAt(state.surface, at);
      let left = Math.min(DROPS, Math.round(force));
      for (const drop of state.drops) {
        if (left <= 0) break;
        if (drop.live) continue;
        left -= 1;
        const spread = Math.random() - 0.5;
        Object.assign(drop, {
          x: at * state.width + spread * 24,
          y: y - 4,
          vx: spread * 5.5,
          vy: -(2.2 + Math.random() * force * 0.52),
          r: 1.8 + Math.random() * 3.6,
          live: true,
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
    if (Math.abs(before - level) > 0.02) {
      tiltSurface(state.surface, (level > before ? 1 : -1) * 2.4);
      pushSurface(state.surface, 0.24, level > before ? -5 : 5, 6);
    }
    wake.current();
  }, [level, top]);

  useEffect(() => {
    water.current.busy = busy;
    wake.current();
  }, [busy]);

  useEffect(() => {
    const node = root.current;
    if (!node) return undefined;
    const state = water.current;
    const still = prefersReducedMotion();
    let frame = 0;
    let last = 0;
    let lag = 0;
    let visible = true;

    const paint = () => {
      const { width, height, surface, clock, sway } = state;
      if (!width || !height) return;
      const base = height * (1 - state.fill);
      const heights: number[] = [];
      const behind: number[] = [];
      for (let i = 0; i < SURFACE_POINTS; i += 1) {
        const x = (i / (SURFACE_POINTS - 1)) * width;
        const ambient = sway * (Math.sin(x / 92 + clock * 1.25) * 2.9 + Math.sin(x / 47 - clock * 1.7) * 1.3);
        heights.push(base + surface.y[i] + ambient);
        behind.push(
          base - 9 + surface.y[SURFACE_POINTS - 1 - i] * 0.55 + (0.35 + sway) * Math.sin(x / 118 - clock * 0.9 + 2) * 5,
        );
      }
      const line = curveThrough(heights, width);
      const body = `M${line}V${height}H0Z`;
      front.current?.setAttribute("d", body);
      shine.current?.setAttribute("d", body);
      crest.current?.setAttribute("d", `M${line}`);
      back.current?.setAttribute("d", `M${curveThrough(behind, width)}V${height}H0Z`);
      if (wet.current) wet.current.style.clipPath = `path("${body}")`;

      const robot = bot.current;
      if (robot) {
        const size = robot.offsetHeight;
        const at = BOT_AT * (SURFACE_POINTS - 1);
        const index = Math.floor(at);
        const slope = (heights[index + 2] - heights[index - 2]) / ((4 / (SURFACE_POINTS - 1)) * width);
        // 水太浅就站在箱底，不沉到箱子外面去。
        const y = Math.min(heights[index] - size * 0.7 + state.dunk, height - size - 4);
        robot.style.transform = `translate3d(-50%, ${y.toFixed(2)}px, 0) rotate(${(Math.atan(slope) * 46).toFixed(2)}deg)`;
      }

      const dropNodes = drops.current?.children;
      state.drops.forEach((drop, index) => {
        const circle = dropNodes?.[index];
        if (!circle) return;
        circle.setAttribute("r", drop.live ? drop.r.toFixed(1) : "0");
        if (!drop.live) return;
        circle.setAttribute("cx", drop.x.toFixed(1));
        circle.setAttribute("cy", drop.y.toFixed(1));
      });
      const bubbleNodes = bubbles.current?.children;
      const depth = height - base;
      state.bubbles.forEach((bubble, index) => {
        const circle = bubbleNodes?.[index];
        if (!circle) return;
        const x = bubble.x * width + Math.sin(clock * 2 + index * 1.9) * 5;
        circle.setAttribute("cx", x.toFixed(1));
        circle.setAttribute("cy", (height + 6 - bubble.rise * depth).toFixed(1));
        // 快到水面时变小消失，看着像破了。
        circle.setAttribute("r", (depth < 40 ? 0 : bubble.r * Math.min(1, (1 - bubble.rise) * 6)).toFixed(1));
      });
    };

    /** 往前一帧；返回画面是否还在动。 */
    const advance = (now: number) => {
      const energy = stepSurface(state.surface);
      state.clock += 1 / 60;
      const idle = !state.busy && now - state.touchedAt > IDLE_MS;
      state.sway += ((idle ? 0 : state.busy ? 1.7 : 1) - state.sway) * 0.02;
      if (state.busy && Math.random() < 0.05) pushSurface(state.surface, Math.random(), 1.6 + Math.random() * 1.8, 4);

      const goal = fillOf(state.level, state.top, state.height);
      state.speed += (goal - state.fill) * 0.0125 - state.speed * 0.085;
      state.fill += state.speed;
      state.dunkSpeed += -state.dunk * 0.035 - state.dunkSpeed * 0.07;
      state.dunk += state.dunkSpeed;

      let flying = false;
      const base = state.height * (1 - state.fill);
      for (const drop of state.drops) {
        if (!drop.live) continue;
        drop.vy += 0.42;
        drop.x += drop.vx;
        drop.y += drop.vy;
        if (drop.vy > 0 && drop.y > base) {
          drop.live = false;
          pushSurface(state.surface, drop.x / state.width, drop.r * 0.28, 1);
        } else flying = true;
      }
      for (const bubble of state.bubbles) bubble.rise = (bubble.rise + bubble.pace * (0.4 + state.sway)) % 1;
      return (
        flying ||
        !idle ||
        state.sway > 0.02 ||
        energy > 0.6 ||
        Math.abs(state.speed) > 0.0002 ||
        Math.abs(goal - state.fill) > 0.001 ||
        Math.abs(state.dunk) > 0.2
      );
    };

    const tick = (now: number) => {
      frame = 0;
      lag = Math.min(FRAME * 4, lag + (last ? now - last : FRAME));
      last = now;
      let moving = true;
      while (lag >= FRAME) {
        lag -= FRAME;
        moving = advance(now);
      }
      paint();
      if (moving && visible) frame = window.requestAnimationFrame(tick);
      else last = 0;
    };

    const start = () => {
      state.touchedAt = performance.now();
      if (still) {
        state.fill = fillOf(state.level, state.top, state.height);
        paint();
        return;
      }
      if (!frame && visible && state.width) frame = window.requestAnimationFrame(tick);
    };
    wake.current = start;

    const measure = () => {
      state.width = node.clientWidth;
      state.height = node.clientHeight;
      start();
      paint();
    };
    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(node);
    const seen =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) start();
          });
    seen?.observe(node);
    // 页面上有动静，水就继续荡着。
    const onStir = () => {
      if (!still) start();
    };
    window.addEventListener("pointermove", onStir, { passive: true });
    window.addEventListener("scroll", onStir, { passive: true });
    return () => {
      wake.current = () => undefined;
      if (frame) window.cancelAnimationFrame(frame);
      resize?.disconnect();
      seen?.disconnect();
      window.removeEventListener("pointermove", onStir);
      window.removeEventListener("scroll", onStir);
    };
  }, []);

  const stroke = useRef<{ x: number; y: number } | null>(null);
  const place = (event: ReactPointerEvent) => {
    const box = root.current?.getBoundingClientRect();
    return box ? { x: event.clientX - box.left, y: event.clientY - box.top } : { x: 0, y: 0 };
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const at = place(event);
    const from = stroke.current;
    stroke.current = at;
    const { width, height } = water.current;
    if (!from || !width) return;
    const base = height * (1 - water.current.fill);
    // 离水面越近推得越动；从水面上方划过也带起一点风浪。
    const near = Math.max(0, 1 - Math.abs(at.y - base) / 110);
    const force = Math.max(-5, Math.min(5, (at.y - from.y) * 0.22 + Math.abs(at.x - from.x) * 0.06)) * near;
    if (Math.abs(force) > 0.05) splash(at.x / width, force);
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    const at = place(event);
    if (water.current.width) splash(at.x / water.current.width, 13);
  };

  const dunk = () => {
    water.current.dunkSpeed += 7.5;
    splash(BOT_AT, 15);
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
      onPointerDown={onPointerDown}
    >
      <div className="dk-tank-glass" aria-hidden="true" />
      {/* 后浪、机器人、前浪叠着放：机器人泡在两层水中间。 */}
      <div className="dk-tank-water" aria-hidden="true">
        <svg>
          <path ref={back} className="dk-water-back" />
        </svg>
      </div>
      <div className="dk-tank-text">{children(false)}</div>
      <button
        ref={bot}
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="dk-tank-bot"
        onPointerDown={(event) => {
          event.stopPropagation();
          dunk();
        }}
      >
        <RouterFace mood={mood} />
      </button>
      <div className="dk-tank-water" aria-hidden="true">
        <svg>
          <defs>
            <linearGradient id={`${uid}-w`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="dk-water-a" />
              <stop offset="0.45" className="dk-water-b" />
              <stop offset="1" className="dk-water-c" />
            </linearGradient>
            {/* 从右上方照进水里的一束光。 */}
            <radialGradient id={`${uid}-s`} cx="0.8" cy="0" r="0.75">
              <stop offset="0" className="dk-water-shine" stopOpacity="0.55" />
              <stop offset="1" className="dk-water-shine" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path ref={front} className="dk-water-front" fill={`url(#${uid}-w)`} />
          <path ref={shine} fill={`url(#${uid}-s)`} />
          <g ref={bubbles} className="dk-bubbles">
            {water.current.bubbles.map((_, index) => (
              <circle key={index} r="0" />
            ))}
          </g>
          <path ref={crest} className="dk-water-crest" />
          <g ref={drops} className="dk-drops">
            {water.current.drops.map((_, index) => (
              <circle key={index} r="0" />
            ))}
          </g>
        </svg>
      </div>
      <div ref={wet} className="dk-tank-text" data-wet="" aria-hidden="true" inert>
        {children(true)}
      </div>
      {overlay}
    </div>
  );
}
