import { useId, type CSSProperties } from "react";
import type { ThemePreference } from "./ThemeProvider";
import "./glyphs.css";

const FRAME = {
  className: "sn-ic",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const RAYS = Array.from({ length: 8 }, (_, index) => index);
/** 月牙的内弧：和半径 8.5 的外圆相交，两个尖正好落在外圆上。 */
const BITE = { cx: 16.57, cy: 7.43, r: 6.6 };

/**
 * 主题图标：太阳、月亮、跟随系统是同一张图的三个状态，换的时候会变形，不是换一张图。
 * 太阳变月亮是「日食」：圆盘长大，光芒收回去，另一个圆从右上角滑进来咬掉一口。
 */
export function ThemeGlyph({ kind, size = 16 }: { kind: ThemePreference; size?: number }) {
  // useId 里有冒号一类的字符，放进 url(#…) 前先去掉。
  const id = `cp-theme-${useId().replace(/\W/g, "")}`;
  return (
    <svg {...FRAME} className="sn-ic cp-theme-glyph" data-kind={kind} width={size} height={size}>
      <defs>
        <mask id={`${id}-bite`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="#fff" stroke="none" />
          <circle className="bite" {...BITE} fill="#000" stroke="none" />
        </mask>
        <clipPath id={`${id}-disc`}>
          <circle className="disc" cx="12" cy="12" r="4" />
        </clipPath>
      </defs>
      <g className="turn">
        <g className="rays">
          {RAYS.map((index) => (
            <line
              key={index}
              x1="12"
              y1="2.75"
              x2="12"
              y2="4.75"
              pathLength={1}
              transform={`rotate(${index * 45} 12 12)`}
              style={{ "--i": index } as CSSProperties}
            />
          ))}
        </g>
        <circle className="disc" cx="12" cy="12" r="4" mask={`url(#${id}-bite)`} />
        <g clipPath={`url(#${id}-disc)`}>
          <circle className="bite" {...BITE} />
        </g>
        <path className="half" d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

const MERIDIAN = "M12 3.5a8.5 8.5 0 0 1 0 17";

/** 语言图标：一只地球仪，手指放上去转过一格。 */
export function GlobeGlyph({ size = 16 }: { size?: number }) {
  // 经线靠横向缩放转动，线宽不跟着缩放，得自己按图标大小换算。
  const line = ((size <= 14 ? 1.72 : 1.5) * size) / 24;
  return (
    <svg {...FRAME} className="sn-ic cp-globe" width={size} height={size}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      {[0, 1, 2].map((index) => (
        <path key={index} className={`meridian m${index}`} d={MERIDIAN} strokeWidth={line} />
      ))}
    </svg>
  );
}
