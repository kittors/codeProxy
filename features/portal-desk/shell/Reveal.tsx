import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "./motion";
import "../styles/change.css";

/** 收起用多久（change.css 里 --dk-reveal-out）再留一点余量：过渡被打断时 transitionend 不会来。 */
const CLOSE_MS = 420;

/**
 * 一块内容原地出现、原地收走。高度、透明度、位移走同一条曲线，下面的东西跟着它平移，不会一下子跳开。
 * 不裁切：内容一开始就是完整的，只是淡着，不像被一条缝慢慢挤出来。
 * 收起时放的是收起前的最后一份内容，父组件那边已经清空也不会先变空再收。
 */
export function Reveal({
  open,
  children,
  className,
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [mounted, setMounted] = useState(open);
  const root = useRef<HTMLDivElement | null>(null);
  const last = useRef(children);
  const first = useRef(true);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) last.current = children;
  });

  useLayoutEffect(() => {
    const node = root.current;
    const initial = first.current;
    first.current = false;
    if (!node) return undefined;
    if (open) {
      // 先让浏览器按收起的样子算一遍，接下来才有得过渡；页面刚打开时就在的不播。
      if (!initial) void node.offsetHeight;
      node.dataset.open = "";
      return undefined;
    }
    delete node.dataset.open;
    if (prefersReducedMotion()) {
      setMounted(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setMounted(false), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

  if (!mounted) return null;
  return (
    <div ref={root} className={className ? `dk-reveal ${className}` : "dk-reveal"} inert={!open}>
      <div className="dk-reveal-body">{open ? children : last.current}</div>
    </div>
  );
}
