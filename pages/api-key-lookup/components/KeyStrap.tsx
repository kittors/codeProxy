import { useId } from "react";

// 孔心在 (20, 48)，带子占 x 15–25，往左斜多少在 key-tag.css 的 --tilt 里。
const FRONT = "M12.6 3H22.6A2.4 5 0 0 1 25 8V44.5Q25 49 20 49 15 49 15 44.5V8A2.4 5 0 0 0 12.6 3Z";
const INSIDE = "M12.6 3A2.4 5 0 0 0 10.2 8L13 40H15V8A2.4 5 0 0 0 12.6 3Z";
const HEMS =
  "M12.6 3A2.4 5 0 0 1 15 8V50H16V8A2.4 5 0 0 0 13.6 3ZM21.6 3A2.4 5 0 0 1 24 8V50H25V8A2.4 5 0 0 0 22.6 3Z";
const STRIPE = "M16.6 3A2.4 5 0 0 1 19 8V50H21V8A2.4 5 0 0 0 18.6 3Z";

/**
 * 穿过孔的一圈织带：本色罗纹，中间一道按 Key 取色的条纹。前后两层分开画，后面那层压在牌子底下，
 * 从折口侧面能看到带子的内侧。
 */
export function KeyStrap() {
  const id = useId();
  const ref = (name: string) => `url(#${id}${name})`;
  return (
    <>
      <svg className="dk-strap" data-layer="back" viewBox="0 0 40 56" aria-hidden="true">
        <defs>
          <linearGradient
            id={`${id}fold`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="0"
            y1="3"
            y2="49"
          >
            <stop offset="0" stopColor="#0a1230" stopOpacity="0.3" />
            <stop offset="0.07" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="0.16" stopColor="#fff" stopOpacity="0.3" />
            <stop offset="0.34" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.78" stopColor="#0a1230" stopOpacity="0" />
            <stop offset="0.9" stopColor="#0a1230" stopOpacity="0.2" />
            <stop offset="1" stopColor="#0a1230" stopOpacity="0.62" />
          </linearGradient>
          <linearGradient
            id={`${id}inside`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="0"
            y1="3"
            y2="20"
          >
            <stop offset="0" stopColor="#0a1230" stopOpacity="0.25" />
            <stop offset="1" stopColor="#0a1230" stopOpacity="0.5" />
          </linearGradient>
          <clipPath id={`${id}tape`}>
            <path d={FRONT} />
          </clipPath>
        </defs>
        <path className="dk-strap-tape" d={INSIDE} />
        <path d={INSIDE} fill={ref("inside")} />
      </svg>
      <svg className="dk-strap" viewBox="0 0 40 56" aria-hidden="true">
        <path className="dk-strap-tape" d={FRONT} />
        <g clipPath={ref("tape")}>
          {/* 罗纹是一条切成短划的粗线，不用平铺图案：带子斜着放，图案的接缝会起毛边。 */}
          <path className="dk-strap-ribs" d="M18 3V50" />
          <path className="dk-strap-stripe" d={STRIPE} />
          <path className="dk-strap-hem" d={HEMS} />
          <path d={FRONT} fill={ref("fold")} />
        </g>
      </svg>
    </>
  );
}
