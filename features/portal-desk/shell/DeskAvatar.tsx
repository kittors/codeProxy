import type { ReactNode } from "react";
import { hashOf, paletteTint } from "./brand";
import "../styles/avatar.css";

const CROP =
  "M10.2 14.6C9.4 9.4 12.2 6.9 16.2 6.9 20.6 6.9 22.6 9.8 21.8 14.4 21.2 12.6 20.4 11.6 19 11 16.8 12.2 13.2 12.2 11.6 11.6 10.9 12.4 10.4 13.4 10.2 14.6Z";

/** 头上的样子。只挑谁用都不别扭的：账号里没有性别，猜错了比单调更糟。behind 画在脸后面。 */
const LOOKS: { behind?: string; front: ReactNode }[] = [
  { front: <path d={CROP} /> },
  // 鸭舌帽
  {
    front: (
      <>
        <path d="M10.2 12.6C10 8.9 12.6 6.7 16 6.7S22 8.9 21.8 12.6Z" />
        <rect className="dk-face-cloth" x="9.05" y="11.9" width="16.3" height="1.9" rx="0.95" />
      </>
    ),
  },
  // 卷发
  {
    behind:
      "M9.6 17A3.2 3.2 0 0 1 8.6 11.5 3.5 3.5 0 0 1 12 7.1 4.6 4.6 0 0 1 20 7.1 3.5 3.5 0 0 1 23.4 11.5 3.2 3.2 0 0 1 22.4 17Z",
    front: (
      <path d="M10.5 13.2A2.6 2.6 0 0 1 13 9.4 3.6 3.6 0 0 1 19 9.4 2.6 2.6 0 0 1 21.5 13.2C20 12.9 18.8 12.3 18 11.4 16.4 12.8 12.6 13.2 10.5 13.2Z" />
    ),
  },
  // 毛线帽
  {
    front: (
      <>
        <path d="M10 12.4C9.6 8.4 12.4 6.3 16 6.3S22.4 8.4 22 12.4Z" />
        <circle className="dk-face-cloth" cx="16" cy="5.6" r="1.75" />
        <rect className="dk-face-cloth" x="9.3" y="11" width="13.4" height="2.7" rx="1.35" />
      </>
    ),
  },
  // 耳机
  {
    front: (
      <>
        <path d={CROP} />
        <path className="dk-face-band" d="M9.7 14.4v-1.2a6.3 6.9 0 0 1 12.6 0v1.2" />
        <rect className="dk-face-cloth" x="8.2" y="13" width="2.9" height="4.5" rx="1.45" />
        <rect className="dk-face-cloth" x="20.9" y="13" width="2.9" height="4.5" rx="1.45" />
      </>
    ),
  },
  // 眼镜
  {
    front: (
      <>
        <path d="M10.2 14.2C9 9 12 6.6 15.3 7.1 18 5.8 22.8 8.2 21.8 14.2 21.2 12.2 20.2 11.2 18.7 10.6 17.2 11.7 15.5 11.3 14.5 10.7 13.4 11.8 11 11.9 10.2 14.2Z" />
        <path
          className="dk-face-line"
          d="M12.1 14.7a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM16.5 14.7a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM15.7 14.5h.8"
        />
      </>
    ),
  },
];

function Person({ id }: { id: string }) {
  // 换一位再取余，免得和取颜色的那次总是同步：同色的两个人还能靠样子区分。
  const { behind, front } = LOOKS[(hashOf(id) >>> 5) % LOOKS.length];
  return (
    <svg viewBox="2.6 2.8 26.8 26.8">
      {behind ? <path className="dk-face-hair" d={behind} /> : null}
      <path
        className="dk-face-cloth"
        d="M5.2 33C5.2 26 9.6 22.6 13.4 21.9A3.2 3.2 0 0 0 18.6 21.9C22.4 22.6 26.8 26 26.8 33Z"
      />
      <path className="dk-face-shade" d="M13.4 18h5.2v4.2a2.6 2.6 0 0 1-5.2 0Z" />
      <ellipse cx="16" cy="14.4" rx="5.4" ry="5.9" fill="#fff" />
      <path className="dk-face-eyes" d="M14 14.8h.01M18.2 14.8h.01" />
      <path className="dk-face-line" d="M14.7 17.5c.9.8 1.9.8 2.8 0" />
      <g className="dk-face-hair">{front}</g>
    </svg>
  );
}

function Key() {
  return (
    <svg viewBox="3 3 26 26">
      <g transform="rotate(45 16 16)">
        <path
          className="dk-face-shade"
          d="M17 18.6h3a.9.9 0 0 1 .9.9v.9a.9.9 0 0 1-.9.9h-3zM17 22.7h2.2a.9.9 0 0 1 .9.9v.7a.9.9 0 0 1-.9.9H17z"
        />
        <path
          fill="#fff"
          fillRule="evenodd"
          d="M14.6 15.2A5.4 5.4 0 1 1 17.4 15.2V25.6a1.4 1.4 0 0 1-2.8 0ZM16 7.9a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Z"
        />
      </g>
    </svg>
  );
}

/**
 * 账号和 Key 的头像。圆底是人，方底是钥匙，同一种画法；颜色和样子都按 id 定下来，
 * 同一个账号到哪都是同一张脸。只给眼睛看，名字总写在旁边。
 */
export function DeskAvatar({
  id,
  kind = "person",
  size = "sm",
}: {
  id: string;
  kind?: "person" | "key";
  size?: "xs" | "sm" | "lg";
}) {
  return (
    <span
      className="dk-avatar dk-branded"
      data-size={size}
      data-kind={kind}
      style={paletteTint(id)}
      aria-hidden="true"
    >
      {kind === "key" ? <Key /> : <Person id={id} />}
    </span>
  );
}
