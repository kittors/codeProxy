import { useMemo } from "react";
import { CODE, guardOf } from "../keys/guilloche";

/** 牌面的防伪底纹：右下一朵扭索花，铺满的细波纹，挂头上一行微缩文字和一枚小码。都不进读屏。 */
export function TagGuard({ id, text, uid }: { id: string; text: string; uid: string }) {
  const { rings, code } = useMemo(() => guardOf(id), [id]);
  const line = `CLIRELAY • ${text} • `;
  return (
    <>
      <svg className="dk-guard" aria-hidden="true">
        <defs>
          <pattern id={`${uid}net`} width="64" height="8" patternUnits="userSpaceOnUse">
            <path d="M-2 4.6C10 .2 21 .2 32 4S54 7.8 66 3.4" />
            <path d="M-2 3.4C10 7.8 21 7.8 32 4S54 .2 66 4.6" />
          </pattern>
          <linearGradient id={`${uid}ink`} x1="0" y1="0" x2="1" y2="1">
            <stop className="dk-guard-ink" />
            <stop className="dk-guard-iris" offset="1" />
          </linearGradient>
          <path id={`${uid}rim`} d="M100 3.5a96.5 96.5 0 1 1-.1 0" />
        </defs>
        <rect className="dk-guard-net" width="100%" height="100%" fill={`url(#${uid}net)`} />
        <svg x="100%" y="100%" overflow="visible">
          <g id={`${uid}rose`} className="dk-guard-rose" stroke={`url(#${uid}ink)`}>
            {rings.map((ring, order) => (
              <g key={order} className="dk-guard-ring">
                {ring.turns.map((turn) => (
                  <path key={turn} d={ring.path} transform={`rotate(${turn} 100 100)`} />
                ))}
              </g>
            ))}
            <text className="dk-guard-micro">
              <textPath href={`#${uid}rim`} textLength="604">
                {line.repeat(Math.max(1, Math.round(150 / line.length)))}
              </textPath>
            </text>
          </g>
        </svg>
      </svg>
      <svg className="dk-guard-band" aria-hidden="true">
        <text className="dk-guard-micro">{line.repeat(8)}</text>
      </svg>
      <svg className="dk-guard-code" viewBox={`0 0 ${CODE} ${CODE}`} aria-hidden="true">
        <path d={code} />
      </svg>
    </>
  );
}

/** 背面：同一套花纹，借正面画好的那份。 */
export function TagGuardBack({ uid }: { uid: string }) {
  return (
    <svg className="dk-guard" aria-hidden="true">
      <rect className="dk-guard-net" width="100%" height="100%" fill={`url(#${uid}net)`} />
      <svg x="100%" y="100%" overflow="visible">
        <use href={`#${uid}rose`} />
      </svg>
    </svg>
  );
}
