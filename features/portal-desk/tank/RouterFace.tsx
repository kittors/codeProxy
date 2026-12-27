import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../shell/motion";

/**
 * 加载画面里那台小路由器（packages/ui/src/feedback/loader/scene.svg 的 rl-bot，轮廓用同一份路径），
 * 这里换成会变的脸：表情说的就是当前状况，不用读字也知道还好不好。
 *
 * - calm：一切正常（加载画面的默认脸）
 * - happy：额度很宽裕
 * - worried：额度快用完，或有上游不稳
 * - down：额度用完，或服务出故障
 * - asleep：还没有查询对象
 * - reading：正在输入或正在加载，眼珠跟着指针走
 */
export type RouterMood = "calm" | "happy" | "worried" | "down" | "asleep" | "reading";

function Face({ mood }: { mood: RouterMood }) {
  switch (mood) {
    case "happy":
      return (
        <>
          <path className="dk-eye" d="M146.5 84.5c1.6-5 7-5 8.6 0" />
          <path className="dk-eye" d="M165 84.5c1.6-5 7-5 8.6 0" />
          <path d="M156.5 90.5c2 2.4 5 2.4 7 0" />
        </>
      );
    case "worried":
      return (
        <>
          <path d="M146.5 74.5l6.5-2M173.5 74.5l-6.5-2" />
          <circle className="dk-eye dk-eye-dot" cx="150.5" cy="82" r="2.6" />
          <circle className="dk-eye dk-eye-dot" cx="169.5" cy="82" r="2.6" />
          <path d="M154.5 92.5c1.8-2 3.7-2 5.5 0s3.7 2 5.5 0" />
        </>
      );
    case "down":
      return (
        <>
          <path d="M147 77.5l7 7M154 77.5l-7 7M166 77.5l7 7M173 77.5l-7 7" />
          <path d="M155.5 93.5c2.7-2.6 6.3-2.6 9 0" />
        </>
      );
    case "asleep":
      return <path d="M146.5 82.5c2 1.8 6 1.8 8 0M165.5 82.5c2 1.8 6 1.8 8 0M157.5 91.5h5" />;
    case "reading":
      return (
        <>
          <g className="dk-gaze">
            <circle className="dk-eye dk-eye-dot" cx="150.5" cy="81.5" r="3" />
            <circle className="dk-eye dk-eye-dot" cx="169.5" cy="81.5" r="3" />
          </g>
          <path d="M157 92h6" />
        </>
      );
    default:
      return (
        <g className="dk-gaze">
          <path className="dk-eye" d="M147.5 75.5c2.7 2.2 5.2 4.3 7.6 6.5-2.4 2.2-4.9 4.3-7.6 6.5" />
          <path className="dk-eye" d="M163.5 88.6c3.3-.3 6.5-.3 9.7 0" />
        </g>
      );
  }
}

/** 隔几秒眨一下眼，只在看得见的时候。 */
const BLINK_EVERY_MS = 4_200;
const BLINK_MS = 130;

/** 眼珠最多偏这么多（SVG 单位），再多就贴到屏幕边框上了。 */
const GAZE_X = 5;
const GAZE_Y = 3.5;

export function RouterFace({ mood, className }: { mood: RouterMood; className?: string }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const seen = useRef(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      seen.current = entry.isIntersecting;
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || prefersReducedMotion()) return undefined;
    let open = 0;
    const blink = window.setInterval(() => {
      if (!seen.current || document.hidden) return;
      node.toggleAttribute("data-blink", true);
      open = window.setTimeout(() => node.toggleAttribute("data-blink", false), BLINK_MS);
    }, BLINK_EVERY_MS);
    return () => {
      window.clearInterval(blink);
      window.clearTimeout(open);
    };
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || (mood !== "calm" && mood !== "reading")) return undefined;
    // 触屏没有悬停的指针，眼睛保持看前方。
    if (!window.matchMedia?.("(hover: hover)").matches) return undefined;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      if (frame || !seen.current) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const box = node.getBoundingClientRect();
        const dx = (event.clientX - box.left - box.width / 2) / (window.innerWidth / 2);
        const dy = (event.clientY - box.top - box.height / 2) / (window.innerHeight / 2);
        const clamp = (value: number) => Math.max(-1, Math.min(1, value));
        node.style.setProperty("--gaze-x", `${clamp(dx) * GAZE_X}px`);
        node.style.setProperty("--gaze-y", `${clamp(dy) * GAZE_Y}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [mood]);

  return (
    <svg
      ref={ref}
      viewBox="108 30 104 106"
      className={className ? `dk-bot ${className}` : "dk-bot"}
      data-mood={mood}
      aria-hidden="true"
    >
      <path d="M150 107.5c-.4 8-.3 15.5.2 23M143.5 131.6c2.3-1.7 5-1.8 7.2-.2M170 107.5c.4 8 .3 15.5-.2 23M176.5 131.6c-2.3-1.7-5-1.8-7.2-.2" />
      <path className="dk-arm-l" d="M132 88c-5.5 5.5-10 4.5-13-2.5M119 85.5c-2.5-.6-4 .2-4.6 2.3M119 85.5c.3-2.3-.6-3.7-2.7-4.3" />
      <path className="dk-arm-r" d="M188 88c5.5 5.5 10 4.5 13-2.5M201 85.5c2.5-.6 4 .2 4.6 2.3M201 85.5c-.3-2.3.6-3.7 2.7-4.3" />
      <path
        className="dk-bot-body"
        d="M144.5 58.8c10.5-.9 21-.9 31.5.1 7.2.6 11.3 4.7 11.8 11.9.5 7.9.5 15.8 0 23.7-.5 7.2-4.6 11.3-11.8 11.9-10.6.8-21.3.8-31.9 0-7.2-.6-11.3-4.7-11.8-11.9-.5-7.9-.5-15.8 0-23.7.5-7.3 4.9-11.5 12.2-12Z"
      />
      <path d="M160 58c-.3-3.8-.2-7.4.2-11" />
      <circle className="dk-bulb" cx="160.2" cy="42.5" r="4" />
      {mood === "asleep" ? (
        <path className="dk-zzz" d="M192 60h7l-7 8h7M203 46h5l-5 6h5" />
      ) : (
        <path className="dk-wave" d="M151.5 49.5c-3.6-4.3-3.6-9.7 0-14M168.9 49.5c3.6-4.3 3.6-9.7 0-14" />
      )}
      <Face mood={mood} />
    </svg>
  );
}
