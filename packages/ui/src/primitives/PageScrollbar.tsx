import { useEffect, useRef } from "react";
import "./pageScrollbar.css";

const HOVER = "(hover: hover) and (pointer: fine)";
/** 停下多久以后淡出，和 ScrollArea 一样。 */
const IDLE_MS = 700;
const MIN_THUMB = 40;
const TIMELINE = typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: scroll()");

/**
 * 整页滚动时的滚动条：样子、手感和 ScrollArea 里那根一样（细、浮在内容上、停下就淡出），
 * 只是它跟的是整个页面，不是某个盒子。滚动仍然是浏览器原生的，这里只藏掉系统那根、画上自己的。
 *
 * 只给鼠标和触控板用：触屏上系统自己的就是浮着的细条。位置跟着滚动时间线走，不支持的浏览器逐帧写。
 */
export function PageScrollbar({
  top = 0,
}: {
  /** 轨道从哪里开始，给吸顶的栏让位。 */ top?: number;
}) {
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const element = box.current;
    const track = element?.firstElementChild as HTMLElement | null;
    const thumb = track?.firstElementChild as HTMLElement | null;
    if (!element || !track || !thumb || !window.matchMedia?.(HOVER).matches) return undefined;

    let idle = 0;
    let frame = 0;
    const range = () => root.scrollHeight - root.clientHeight;
    const travel = () => track.clientHeight - thumb.offsetHeight;
    const place = () => {
      if (TIMELINE) return;
      thumb.style.translate = `0 ${range() > 0 ? (root.scrollTop / range()) * travel() : 0}px`;
    };
    const measure = () => {
      frame = 0;
      const fits = range() <= 1;
      track.hidden = fits;
      if (fits) return;
      const long = track.clientHeight;
      const size = Math.max(MIN_THUMB, Math.round((root.clientHeight / root.scrollHeight) * long));
      track.style.setProperty("--sn-track", `${long}px`);
      track.style.setProperty("--sn-thumb", `${size}px`);
      place();
    };
    const later = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    const onScroll = () => {
      element.classList.add("sn-active");
      window.clearTimeout(idle);
      idle = window.setTimeout(() => element.classList.remove("sn-active"), IDLE_MS);
      place();
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (event.target !== thumb) {
        const before = event.clientY < thumb.getBoundingClientRect().top;
        window.scrollBy({ top: (before ? -0.9 : 0.9) * root.clientHeight, behavior: "smooth" });
        return;
      }
      const from = event.clientY;
      const start = root.scrollTop;
      const scale = range() / Math.max(1, travel());
      const move = (next: PointerEvent) =>
        window.scrollTo({ top: start + (next.clientY - from) * scale, behavior: "instant" });
      const stop = () => {
        track.classList.remove("sn-drag");
        thumb.removeEventListener("pointermove", move);
      };
      thumb.setPointerCapture?.(event.pointerId);
      track.classList.add("sn-drag");
      thumb.addEventListener("pointermove", move);
      thumb.addEventListener("pointerup", stop, { once: true });
      thumb.addEventListener("pointercancel", stop, { once: true });
    };

    root.dataset.pageBar = "";
    measure();
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
    sized?.observe(root);
    sized?.observe(document.body);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", later);
    track.addEventListener("pointerdown", onDown);
    return () => {
      delete root.dataset.pageBar;
      cancelAnimationFrame(frame);
      window.clearTimeout(idle);
      sized?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", later);
      track.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return (
    <div ref={box} className="sn-sa cp-page-bar" style={{ top }} aria-hidden="true">
      <div className="sn-sa-bar sn-y" hidden>
        <div className="sn-sa-thumb" />
      </div>
    </div>
  );
}
