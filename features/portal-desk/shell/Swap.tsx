import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { prefersReducedMotion } from "./motion";
import "../styles/change.css";

interface Leaving {
  key: number;
  node: ReactNode;
}

/**
 * 同一个位置上换内容：旧的退出去的同时新的进来，两层叠在同一格里，位置不跳、也没有空档。
 * id 变了才算换；id 不变时内容照常原地更新（倒计时每秒变一次，不该每秒闪一下）。
 */
export function Swap({
  id,
  children,
  className,
  ref,
}: {
  id: string;
  children: ReactNode;
  className?: string;
  ref?: Ref<HTMLSpanElement>;
}) {
  const [shown, setShown] = useState(id);
  const [leaving, setLeaving] = useState<Leaving[]>([]);
  const turn = useRef(0);
  const last = useRef(children);

  if (shown !== id) {
    setShown(id);
    if (!prefersReducedMotion()) {
      const gone = { key: (turn.current += 1), node: last.current };
      setLeaving((layers) => [...layers, gone]);
    }
  }
  useEffect(() => {
    last.current = children;
  });

  return (
    <span ref={ref} className={className ? `dk-swap ${className}` : "dk-swap"}>
      {leaving.map((layer) => (
        <span
          key={`gone-${layer.key}`}
          className="dk-swap-layer"
          data-leaving=""
          aria-hidden="true"
          inert
          onAnimationEnd={(event) => {
            if (event.target !== event.currentTarget) return;
            setLeaving((layers) => layers.filter((item) => item.key !== layer.key));
          }}
        >
          {layer.node}
        </span>
      ))}
      {/* 第一次出现不算换，不播进场。 */}
      <span key={`now-${id}`} className="dk-swap-layer" data-entering={turn.current > 0 ? "" : undefined}>
        {children}
      </span>
    </span>
  );
}
