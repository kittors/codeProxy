import { useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { prefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { requestScrollFadeMeasure } from "../hooks/scrollFadeDom";

/** 一次最多错开这么多块，再往后的和最后一块一起到，整段进场不会越拖越长。 */
const MAX_STEPS = 7;
const STEP_MS = 32;
const RISE_MS = 300;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * 现在看得见的内容。平时透明地等在那里的（没选中东西时的批量操作条）有高度但不算：给它播淡入，
 * 每次打开页面都会闪出来一下。
 */
const visible = (element: Element): element is HTMLElement => {
  if (!(element instanceof HTMLElement) || element.offsetHeight === 0) return false;
  const style = getComputedStyle(element);
  return style.opacity !== "0" && style.visibility !== "hidden";
};

/** 只负责排版的透明包装层：没有底色、边框和影子，里面从上到下放着几块内容。 */
function isPlainStack(element: HTMLElement) {
  if (element.matches("table, form, [role='tabpanel'] table, [data-empty-state]")) return false;
  const style = getComputedStyle(element);
  if (style.backgroundColor !== "rgba(0, 0, 0, 0)" || style.boxShadow !== "none") return false;
  if (parseFloat(style.borderTopWidth) > 0) return false;
  if (style.display === "flex") return style.flexDirection.startsWith("column");
  return style.display === "block";
}

/**
 * 页面里要依次进场的内容块：页头后面的兄弟，一路找到页面根。没有页头的页面取根下的块。
 * 只剩一个包装层时往里拆，最多两层，让「指标、图表、表格」各自到场，而不是一整面板平移。
 */
function contentBlocks(host: HTMLElement): { header: HTMLElement | null; blocks: HTMLElement[] } {
  const header = host.querySelector<HTMLElement>("[data-page-header]");
  let blocks: HTMLElement[] = [];
  if (header) {
    for (let node: Element = header; node !== host && node.parentElement; node = node.parentElement) {
      for (let next = node.nextElementSibling; next; next = next.nextElementSibling) {
        if (visible(next)) blocks.push(next);
      }
    }
  } else {
    blocks = Array.from(host.children).filter(visible);
  }
  for (let depth = 0; depth < 2 && blocks.length === 1; depth += 1) {
    const [only] = blocks;
    if (!isPlainStack(only)) break;
    const inner = Array.from(only.children).filter(visible);
    if (inner.length === 0) break;
    blocks = inner;
  }
  return { header, blocks };
}

/**
 * 切页的内容进场：外壳不动，页头原地淡入，下面的内容块从上到下依次轻轻浮上来。
 *
 * 只在挂载那一刻播一次（按路由给 key 就是每次切页一次），之后数据到了、切标签页都不会再播，
 * 内容不会一遍遍往上跳。动画用 `backwards` 填充，放完不留 transform，页面里的吸顶和
 * 固定定位照常。系统要求减弱动态时什么都不播。
 */
export function PageEnter({ children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const measure = () => requestScrollFadeMeasure(host);
    // 恰好填满一屏的页面，进场那几像素位移会让滚动区以为还能滚，落定后重新量一次。
    const timer = window.setTimeout(measure, RISE_MS + STEP_MS * MAX_STEPS + 40);
    const animations: Animation[] = [];
    if (!prefersReducedMotion() && typeof host.animate === "function") {
      const { header, blocks } = contentBlocks(host);
      if (header) {
        animations.push(header.animate({ opacity: [0, 1] }, { duration: 160, easing: "ease-out" }));
      }
      blocks.forEach((block, index) => {
        animations.push(
          block.animate(
            { opacity: [0, 1], transform: ["translateY(10px)", "none"] },
            {
              duration: RISE_MS,
              delay: Math.min(index, MAX_STEPS) * STEP_MS,
              easing: EASE,
              fill: "backwards",
            },
          ),
        );
      });
    }
    return () => {
      window.clearTimeout(timer);
      animations.forEach((animation) => animation.cancel());
    };
  }, []);

  return (
    <div ref={ref} {...rest}>
      {children}
    </div>
  );
}
