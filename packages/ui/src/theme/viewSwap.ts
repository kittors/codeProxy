import { flushSync } from "react-dom";
import "./viewSwap.css";

/**
 * 整页换样子（换主题、换语言）时的过渡：浏览器先把旧画面留一张照片，新画面再从上面铺开。
 * 换主题从按下去的地方铺开（wipe），换语言是整页交叉淡化（fade）。
 * 浏览器不支持、标签页在后台、或者用户要求减少动态时直接换，不等动画。
 */

interface Point {
  x: number;
  y: number;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type TransitionDocument = {
  startViewTransition?: (update: () => void) => ViewTransitionLike;
};

/** 柔边的宽度占铺开距离的比例：边缘像光晕开，不是一个硬圆在长大。 */
const SOFT_EDGE = 0.24;

let running = 0;

const canAnimate = (): boolean =>
  typeof (document as TransitionDocument).startViewTransition === "function" &&
  document.visibilityState === "visible" &&
  !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

/** 把起点和铺满整页要走多远写到根元素上，样式（viewSwap.css）按它画。 */
const placeWipe = (root: HTMLElement, from: Point) => {
  const reach = Math.hypot(
    Math.max(from.x, window.innerWidth - from.x),
    Math.max(from.y, window.innerHeight - from.y),
  );
  root.style.setProperty("--cp-wipe-x", `${from.x}px`);
  root.style.setProperty("--cp-wipe-y", `${from.y}px`);
  root.style.setProperty("--cp-wipe-end", `${reach}px`);
  root.style.setProperty("--cp-wipe-soft", `${reach * SOFT_EDGE}px`);
};

const clear = (root: HTMLElement) => {
  delete root.dataset.viewSwap;
  for (const name of ["x", "y", "end", "soft"]) root.style.removeProperty(`--cp-wipe-${name}`);
};

/** `from` 给了就从那里铺开，没给就整页淡过去。`update` 里要同步改完界面。 */
export function swapView(update: () => void, from: Point | null = null): void {
  if (typeof document === "undefined" || !canAnimate()) {
    update();
    return;
  }
  const root = document.documentElement;
  if (from) placeWipe(root, from);
  root.dataset.viewSwap = from ? "wipe" : "fade";
  running += 1;
  const mine = running;
  const transition = (document as TransitionDocument).startViewTransition?.(() => {
    // 新画面的照片在回调结束时就拍：图表、画布这些跟着主题重画的也要在这之前画完。
    flushSync(update);
  });
  // 连着点两下时前一次会被浏览器跳过，标记归后一次收。
  const finish = () => {
    if (mine === running) clear(root);
  };
  transition?.ready.catch(() => undefined);
  transition?.finished.then(finish, finish);
}

const centerOf = (element: Element): Point | null => {
  const box = element.getBoundingClientRect();
  return box.width > 0 ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
};

/** 按下去多久以内还算「刚按的」：超过它多半是键盘或命令面板触发的。 */
const PRESS_FRESH_MS = 1200;

let lastPress: (Point & { at: number }) | null = null;

export const rememberPress = (event: PointerEvent): void => {
  lastPress = { x: event.clientX, y: event.clientY, at: event.timeStamp };
};

/** 从哪儿铺开：指定的元素，其次刚按下的位置，再次焦点所在；都没有就从顶边正中。 */
export function swapOrigin(anchor?: Element | null): Point {
  const anchored = anchor ? centerOf(anchor) : null;
  if (anchored) return anchored;
  if (lastPress && performance.now() - lastPress.at < PRESS_FRESH_MS) {
    return { x: lastPress.x, y: lastPress.y };
  }
  const active = document.activeElement;
  const focused = active && active !== document.body ? centerOf(active) : null;
  return focused ?? { x: window.innerWidth / 2, y: 0 };
}
