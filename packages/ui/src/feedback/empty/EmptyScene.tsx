import { useId, type ReactNode } from "react";
import { cn } from "../../utils/selectStyles";
import "./emptyScene.css";

/**
 * 空状态的线条小场景，和加载动画是同一台小路由器：加载时它忙着转信，没有内容时各有各的闲法。
 * 画布统一 160×104、地面在 y=90，一个场景只用一种点缀色。动作都是 transform / opacity，
 * 停在任何一帧都是完整的画面。
 */
export type EmptySceneName =
  | "idle"
  | "search"
  | "error"
  | "inbox"
  | "folder"
  | "lock"
  | "chart"
  | "wallet"
  | "update"
  | "route"
  | "off"
  | "people";

const BODY =
  "M-10-15.2c6.7-.6 13.3-.6 20 0 4.9.4 7.6 3.1 8 8 .4 5 .4 10 0 15-.4 4.9-3.1 7.6-8 8-6.7.6-13.3.6-20 0-4.9-.4-7.6-3.1-8-8-.4-5-.4-10 0-15 .4-4.9 3.1-7.6 8-8Z";

const FACE = {
  awake: ["M-8.5-4.5l5.5 4.8-5.5 4.8", "M2.5 5.3h6.5"],
  squeeze: ["M-8.5-4.5l5.5 4.8-5.5 4.8", "M8.5-4.5l-5.5 4.8 5.5 4.8"],
  asleep: ["M-10 1c1.9 2 4.7 2 6.6 0", "M3.4 1c1.9 2 4.7 2 6.6 0"],
} as const;

function Bot({
  x,
  y = 66,
  face = "awake",
  legs = true,
  children,
}: {
  x: number;
  y?: number;
  face?: keyof typeof FACE;
  legs?: boolean;
  children?: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {legs ? (
        <path d="M-6.5 16.4c-.2 2.5-.2 4.9 0 7.3M-10.3 24.2c1.3-.8 2.7-.9 4-.2M6.5 16.4c.2 2.5.2 4.9 0 7.3M10.3 24.2c-1.3-.8-2.7-.9-4-.2" />
      ) : null}
      <g className="es-bot">
        <path d="M0-15.6c-.2-1.4-.1-2.7.1-4" />
        <circle className="es-bulb" cx="0.1" cy="-22.4" r="2.7" />
        <path className="es-body" d={BODY} />
        <g className="es-face">
          {FACE[face].map((d) => (
            <path key={d} className="es-eye" d={d} />
          ))}
        </g>
        {children}
      </g>
    </g>
  );
}

const Ground = ({ d = "M16 90.6c43-.8 86 .5 128-.2" }: { d?: string }) => (
  <path className="es-m" d={d} />
);

/** 两丛草；右边那丛会和站在右边的大件叠在一起，这时只画左边。 */
const Tufts = ({ right = false }: { right?: boolean }) => (
  <>
    <path className="es-m" d="M22 90c-1-2.3-.9-4 .1-5.6M25 90c.1-1.5.7-2.7 1.8-3.5" />
    {right ? (
      <path className="es-m" d="M136 90c-.6-1.6-1.5-2.6-2.7-3.1M138.5 90c0-2.3.5-3.9 1.7-5.200" />
    ) : null}
  </>
);

const SCENES: Record<EmptySceneName, (clip: string) => ReactNode> = {
  /* 没有内容：在打盹。 */
  idle: () => (
    <>
      <path
        className="es-m es-cloud"
        d="M31 41c-4.6 0-7.5-2.5-7.3-5.9.2-3.3 3-5.4 6.3-5.1 1.2-4.7 4.9-7.1 9.3-6.7 4 .4 6.9 3 7.7 6.7 4.2-.4 7.2 1.7 7.3 5.3 0 3.5-2.8 5.7-6.8 5.7Z"
      />
      <Ground />
      <Tufts right />
      <Bot x={80} face="asleep" />
      <g className="es-c es-zs">
        <path className="es-z" d="M103 48.5h4.6l-4.6 5.3h4.6" />
        <path className="es-z es-z2" d="M111 36.5h5.8l-5.8 6.6h5.8" />
        <path className="es-z es-z3" d="M121 22.5h7l-7 8h7" />
      </g>
    </>
  ),
  /* 没找到：举着放大镜在空纸上来回找。 */
  search: () => (
    <>
      <Ground />
      <path
        className="es-m"
        d="M96 34.3c13-.6 26-.6 39 0 2.7.2 4.1 1.6 4.3 4.3.6 17 .6 34 .2 51.5M91.3 90c-.5-17.2-.5-34.3.2-51.4.2-2.7 1.7-4.1 4.5-4.3M101 47h21M101 57.5h29M101 68h16M101 78.5h25"
      />
      <Bot x={48} />
      <g className="es-c es-lens">
        <circle className="es-tint" r="11.5" />
        <path d="M8.5 8.5c2.6 2.5 5.1 5 7.6 7.6" />
        <path className="es-thin" d="M-6-2.5c.9-2 2.2-3.1 4.2-3.7" />
      </g>
    </>
  ),
  /* 出错了：插头怎么也接不上。 */
  error: (clip) => (
    <>
      <clipPath id={clip}>
        <rect x="62.8" y="50" width="60" height="50" />
      </clipPath>
      <Ground />
      <Tufts right />
      <Bot x={44} face="squeeze" />
      <g clipPath={`url(#${clip})`}>
        <g className="es-plug">
          <path d="M40 66.5h20c6.5 0 8 6 14 6h4.5" />
          <path d="M79 66.8c2.2-.2 4.4-.2 6.5.1 3 .4 4.5 2.3 4.5 5.7s-1.5 5.3-4.5 5.7c-2.1.2-4.3.3-6.5.1-.3-3.9-.3-7.7 0-11.6ZM90.2 70h5M90.2 75.2h5" />
        </g>
      </g>
      <path d="M118 65.3c-2.5-.2-5-.2-7.5 0-2.4.2-3.6 1.5-3.8 3.9-.2 2.2-.2 4.4 0 6.6.2 2.4 1.4 3.7 3.8 3.9 2.5.2 5 .2 7.5 0 .3-4.8.3-9.6 0-14.4ZM118.3 72.5c7.5 0 7.2-14.5 14.5-14.5" />
      <circle className="es-m" cx="136.8" cy="58" r="3.7" />
      <path
        className="es-c es-c1 es-spark"
        d="M97.5 61l-2.6-4.6M101.3 59.5v-5.5M105.1 61l2.6-4.6"
      />
    </>
  ),
  /* 没有记录：信箱打开着，飞出来一只小虫。 */
  inbox: () => (
    <>
      <Ground />
      <Tufts right />
      <Bot x={46} />
      <path d="M112.5 67.3c-.2 7.6-.2 15 0 22.7M119 67.3c.2 7.6.2 15 0 22.7" />
      <path d="M94.5 67c-.3-4.8-.4-9.5 0-14 .5-6.3 4.5-10.3 10.3-10.3s9.9 4 10.3 10.3c.3 4.5.3 9.2 0 14M104.8 42.7c8.6-.4 17-.4 25.5 0 5.8.3 9.3 4 9.9 10.3.4 4.5.4 9.2 0 14-15.2.6-30.4.6-45.7 0" />
      <path className="es-m" d="M99.5 60.5c.1-3.5 0-6 .6-8.3.7-2.9 2.3-4.3 4.7-4.3" />
      <g className="es-c es-c1 es-flag">
        <path d="M130 56.5V37.7c3-.4 6-.4 9 0 .3 2.2.3 4.4 0 6.6-3 .3-6 .3-9 0" />
      </g>
      <g className="es-fly-x">
        <g className="es-fly-y">
          <path className="es-m" d="M-.6-1.6c-3.4-3.8-5.6-3-5 .6M.6-1.6c3.4-3.8 5.6-3 5 .6" />
          <circle className="es-dot" r="1.9" />
        </g>
      </g>
    </>
  ),
  /* 没有文件：从空文件夹里探出头来。 */
  folder: (clip) => (
    <>
      <clipPath id={clip}>
        <rect x="0" y="0" width="160" height="60" />
      </clipPath>
      <Ground />
      <Tufts right />
      <path d="M48.3 59v-9.7c0-2.4 1.4-3.7 3.8-3.8 2.2-.1 4.3-.1 6.4.1M101.5 51.4c2.2-.2 4.3-.2 6.4-.1 2.4.1 3.8 1.4 3.8 3.8V59" />
      <g clipPath={`url(#${clip})`}>
        <g className="es-peek">
          <Bot x={80} y={52} legs={false} />
        </g>
      </g>
      <path
        className="es-body"
        d="M46.6 60c22.3-.7 44.6-.7 66.9 0 1.7.1 2.4 1 2.1 2.6-1.1 8-2.3 15.9-3.6 23.8-.4 2.3-1.7 3.5-4 3.7-18.7.5-37.4.5-56 0-2.3-.2-3.6-1.4-4-3.7-1.3-7.9-2.5-15.8-3.5-23.8-.3-1.6.4-2.5 2.1-2.6Z"
      />
      <path className="es-m" d="M56 68.5h13" />
      <path
        className="es-c es-paper"
        strokeDasharray="2.5 3.8"
        d="M121 23.5h9.5l6 6v14.5H121ZM130.5 23.5v6h6"
      />
    </>
  ),
  /* 没有权限：钥匙对不上锁。 */
  lock: () => (
    <>
      <Ground />
      <Tufts />
      <Bot x={44} />
      <g className="es-lock">
        <path d="M105 61.7c-.2-3-.2-6 0-9 .5-6.7 4.8-11 11-11s10.5 4.3 11 11c.2 3 .2 6 0 9" />
        <path
          className="es-body"
          d="M100.3 62c10.5-.7 21-.7 31.5 0 2.8.2 4.3 1.7 4.5 4.5.4 6.2.4 12.4 0 18.7-.2 2.8-1.7 4.3-4.5 4.5-10.5.6-21 .6-31.5 0-2.8-.2-4.3-1.7-4.5-4.5-.4-6.3-.4-12.5 0-18.7.2-2.8 1.7-4.3 4.5-4.5Z"
        />
        <path d="M116 78v4" />
        <circle cx="116" cy="74.5" r="3.3" />
      </g>
      <g className="es-c es-c1 es-key">
        <circle cx="71.5" cy="73.5" r="4.6" />
        <path d="M76.2 73.5h12.6M84 73.5v3.8M88.5 73.5v3" />
      </g>
    </>
  ),
  /* 还没有数据：柱子只有虚线，信号沿着底边空跑。 */
  chart: () => (
    <>
      <Ground />
      <Bot x={46} />
      <path className="es-m" d="M88 36c.3 18-.2 36 .1 54" />
      <g className="es-m" strokeDasharray="2.5 3.8">
        <path className="es-bar" d="M96 89.5V76.5c0-1.7.8-2.5 2.5-2.5h4c1.7 0 2.5.8 2.5 2.5v13" />
        <path
          className="es-bar es-bar2"
          d="M112 89.5V57.5c0-1.7.8-2.5 2.5-2.5h4c1.7 0 2.5.8 2.5 2.5v32"
        />
        <path
          className="es-bar es-bar3"
          d="M128 89.5V68.5c0-1.7.8-2.5 2.5-2.5h4c1.7 0 2.5.8 2.5 2.5v21"
        />
      </g>
      <path className="es-c es-c3 es-run" pathLength="100" d="M88.3 90.4h55.5" />
    </>
  ),
  /* 没有订单或套餐：硬币虚晃一下，钱包还是空的。 */
  wallet: (clip) => (
    <>
      <clipPath id={clip}>
        <rect x="80" y="0" width="80" height="57.3" />
      </clipPath>
      <Ground />
      <Tufts />
      <Bot x={46} />
      <g clipPath={`url(#${clip})`}>
        <g className="es-c es-c1 es-coin">
          <g className="es-flip">
            <circle className="es-tint" r="7.5" />
            <path className="es-thin" d="M0-3.3v6.6" />
          </g>
        </g>
      </g>
      <path
        className="es-body"
        d="M96 58.3c13.7-.6 27.3-.6 41 0 2.7.2 4 1.6 4.2 4.2.4 7.5.4 15 0 22.5-.2 2.7-1.5 4-4.2 4.2-13.7.6-27.3.6-41 0-2.7-.2-4-1.5-4.2-4.2-.4-7.5-.4-15 0-22.5.2-2.6 1.5-4 4.2-4.2Z"
      />
      <path d="M141.2 69.3h-9.5c-2.8.1-4.3 1.7-4.3 4.4s1.5 4.3 4.3 4.4h9.5" />
      <path className="es-m" d="M97.5 64.5h16" />
      <circle className="es-dot" cx="132.5" cy="73.7" r="1.3" />
    </>
  ),
  /* 后端版本太旧：等着升级。 */
  update: () => (
    <>
      <Ground />
      <Tufts />
      <Bot x={46} />
      <path
        className="es-body"
        d="M98 59.3c12.3-.6 24.6-.6 37 0 2.2.2 3.3 1.3 3.4 3.5.1 2 .1 4 0 6-.1 2.2-1.2 3.3-3.4 3.5-12.4.5-24.7.5-37 0-2.2-.2-3.3-1.3-3.5-3.5-.1-2-.1-4 0-6 .2-2.2 1.3-3.3 3.5-3.5ZM98 76.3c12.3-.6 24.6-.6 37 0 2.2.2 3.3 1.3 3.4 3.5.1 2 .1 4 0 6-.1 2.2-1.2 3.3-3.4 3.5-12.4.5-24.7.5-37 0-2.2-.2-3.3-1.3-3.5-3.5-.1-2-.1-4 0-6 .2-2.2 1.3-3.3 3.5-3.5Z"
      />
      <path className="es-m" d="M112 65.8h19M112 82.8h19" />
      <circle className="es-c es-led" cx="102.5" cy="65.8" r="1.7" />
      <circle className="es-c es-led es-led2" cx="102.5" cy="82.8" r="1.7" />
      <path
        className="es-c es-up"
        d="M116.5 51V36M110 42.3c2.3-2 4.4-4.2 6.5-6.5 2.1 2.3 4.2 4.5 6.5 6.5"
      />
    </>
  ),
  /* 没有规则或渠道：三条线路都还没接上，信号走到半路就散了。 */
  route: () => (
    <>
      <Ground d="M20 90.6c15-.5 30 .4 46-.1" />
      <g className="es-m" strokeDasharray="1 4.6">
        <path d="M65 66h15M80 66c16 0 24-32 46-32M80 66c16 0 26-7 46-7M80 66c16 0 24 18 46 18" />
      </g>
      <circle className="es-m" cx="131.5" cy="34" r="4.5" />
      <circle className="es-m" cx="131.5" cy="59" r="4.5" />
      <circle className="es-m" cx="131.5" cy="84" r="4.5" />
      <path className="es-c es-c1 es-sig" pathLength="100" d="M64 66h16c16 0 24-32 46-32" />
      <path className="es-c es-sig es-sig2" pathLength="100" d="M64 66h16c16 0 26-7 46-7" />
      <path className="es-c es-c3 es-sig es-sig3" pathLength="100" d="M64 66h16c16 0 24 18 46 18" />
      <Bot x={43} />
    </>
  ),
  /* 功能没开：开关想推上去，又滑了回来。 */
  off: () => (
    <>
      <Ground />
      <Tufts right />
      <Bot x={46} face="asleep" />
      <path d="M116 75.5c-.2 5-.2 9.7 0 14.5" />
      <path
        className="es-body"
        d="M105.5 50.5c7-.4 14-.4 21 0 7.7.4 12 5 12 12.5s-4.3 12.1-12 12.5c-7 .4-14 .4-21 0-7.7-.4-12-5-12-12.5s4.3-12.1 12-12.5Z"
      />
      <circle className="es-c es-knob es-tint" cx="106" cy="63" r="8.3" />
    </>
  ),
  /* 还没有人：朝空着的位置招手。 */
  people: () => (
    <>
      <Ground />
      <Tufts />
      <Bot x={50}>
        <g className="es-wave">
          <path d="M18 3c5.2.4 8.4-2 9.6-7.3" />
        </g>
      </Bot>
      <g className="es-c es-c3">
        <g className="es-ghost" strokeDasharray="2.5 3.8">
          <circle cx="108" cy="53.5" r="8.5" />
          <path d="M91.5 89.5c.5-12.8 6-19.5 16.5-19.5s16 6.7 16.5 19.5" />
        </g>
      </g>
      <g className="es-m">
        <g className="es-ghost es-ghost2" strokeDasharray="2.5 3.8">
          <circle cx="133" cy="60" r="6.5" />
          <path d="M130.5 73.5c8.5-1 13.2 4.5 13.8 16" />
        </g>
      </g>
    </>
  ),
};

export function EmptyScene({
  name,
  compact = false,
  still = false,
  className,
}: {
  name: EmptySceneName;
  compact?: boolean;
  /** 同屏会有很多个时用：平时静止，指上去才动。 */
  still?: boolean;
  className?: string;
}) {
  // SVG 里的 id 全页共用，useId 带的冒号不能写进 url(#…)。
  const clip = `es-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <span className={cn("es", compact && "es-sm", still && "es-still", className)} data-scene={name}>
      <svg viewBox="0 0 160 104" fill="none" aria-hidden="true">
        {SCENES[name](clip)}
      </svg>
    </span>
  );
}
