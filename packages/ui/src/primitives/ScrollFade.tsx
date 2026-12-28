import { forwardRef, useCallback, useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { createScrollArea } from "satin-ui";
import { useScrollFade } from "../hooks/useScrollFade";

/**
 * 带上下（或左右）渐隐的滚动容器：`useScrollFade` 的组件形式，直接替换原来的
 * `<div className="overflow-y-auto">`。只在内容确实溢出时才渐隐，到顶 / 到底那一侧不淡。
 *
 * 不要用在：外面有底色 / 圆角的「盒子」本身（渐隐会把盒子的底色和边一起淡掉——把它放在盒子里面）。
 * 里面的 sticky 页签栏、表头、贴底操作条加 `data-scroll-fade-pin="top" | "bottom"`，否则会被一起淡掉。
 */
export const ScrollFade = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    /** 渐隐长度上限（px）。 */
    fadeSize?: number;
    axis?: "x" | "y";
    /** 使用 Satin 悬浮细滚动条（0px 布局占位，不挤占右侧内容宽度）。 */
    overlayScrollbar?: boolean;
    /** 纵向滚到边界的行为：none 会一直锁定 overscroll-behavior-y: none。 */
    overscroll?: "auto" | "contain" | "chain" | "none";
  }
>(function ScrollFade(
  { fadeSize = 28, axis = "y", overlayScrollbar = false, overscroll = "auto", className, hidden, ...rest },
  forwardedRef,
) {
  const fade = useScrollFade<HTMLDivElement>({ size: fadeSize, axis });
  const localRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLElement | null>(null);
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      fade.ref.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [fade.ref, forwardedRef],
  );

  useLayoutEffect(() => {
    const el = localRef.current;
    if (!overlayScrollbar || !el || !el.parentElement) return undefined;
    const api = createScrollArea(el, {
      fade: "none",
      bar: "auto",
      barInset: 2,
      overscroll: overscroll === "none" ? "contain" : overscroll,
    });
    if (overscroll === "none") el.style.overscrollBehaviorY = "none";
    api.box.classList.add("flex", "min-h-0", "flex-1", "flex-col");
    boxRef.current = api.box;
    return () => {
      boxRef.current = null;
      api.destroy();
    };
  }, [overlayScrollbar, overscroll]);

  // 悬浮滚动条外面多包了一层撑满剩余高度的盒子：内容隐藏时它也要隐藏，否则看不见却照样占地方，
  // 同级的面板会被压掉一半高度。写在上面那个 effect 之后，外壳重建时也会补上。
  useLayoutEffect(() => {
    if (boxRef.current) boxRef.current.hidden = Boolean(hidden);
  }, [hidden, overlayScrollbar, overscroll]);

  return (
    <div
      {...rest}
      hidden={hidden}
      ref={setRef}
      className={[overlayScrollbar ? "table-scrollbar" : null, className].filter(Boolean).join(" ")}
    />
  );
});
