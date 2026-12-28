/*
 * 收起和展开之间的动画：先记下每张牌现在的样子，换好布局，再让每张牌从原来的地方飞到新地方。
 * 飞到一半又点了一次也从当时的位置接着走，不会先跳回去。
 */

interface Spot {
  left: number;
  top: number;
  height: number;
  matrix: DOMMatrix;
  z: string;
  /** 叠着时看得见，或者铺开时在屏幕里。 */
  seen: boolean;
}

export interface Snapshot {
  height: number;
  spots: Map<string, Spot>;
}

const DURATION = 720;
/** 收住时只过头一点点：牌子要飞大半屏，回弹大了会乱。 */
const LAND =
  "linear(0, 0.013 2%, 0.049 4.1%, 0.166 8.2%, 0.507 17.9%, 0.65 22.6%, 0.768 27.5%, 0.861 32.7%, 0.93 38.4%, 0.977 44.7%, 1.004 52%, 1.013 60%, 1.011 71%, 1.002 87%, 1)";
const SMOOTH = "cubic-bezier(0.22, 1, 0.36, 1)";

const running = new WeakMap<HTMLElement, Animation[]>();

/** 直接到位。手碰到牌子、或者又要重新排时用。 */
export function finishFold(list: HTMLElement | null) {
  if (!list) return;
  for (const animation of running.get(list) ?? []) animation.cancel();
  running.delete(list);
}

const tagsIn = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>("[data-key-id]")];

export function snapshot(list: HTMLElement): Snapshot | null {
  if (typeof DOMMatrix === "undefined" || typeof list.animate !== "function") return null;
  const top = list.getBoundingClientRect().top;
  const spots = new Map<string, Spot>();
  for (const node of tagsIn(list)) {
    const style = getComputedStyle(node);
    const matrix = new DOMMatrix(style.transform === "none" ? undefined : style.transform);
    const height = node.offsetHeight;
    const at = top + node.offsetTop + matrix.f;
    spots.set(node.dataset.keyId ?? "", {
      left: node.offsetLeft,
      top: node.offsetTop,
      height,
      matrix,
      z: style.zIndex,
      seen: style.visibility !== "hidden" && at < window.innerHeight + 120 && at + height > -120,
    });
  }
  return { height: roomOf(list), spots };
}

/** 这一块一共占多高：牌子，正在播的动画留出的空，叠着时下面还有一条色签。 */
function roomOf(list: HTMLElement): number {
  const px = (value: string) => parseFloat(value) || 0;
  const rail = list.nextElementSibling;
  const extra =
    rail instanceof HTMLElement && rail.classList.contains("dk-rail")
      ? rail.offsetHeight + px(getComputedStyle(rail).marginTop)
      : 0;
  return list.offsetHeight + px(getComputedStyle(list).marginBottom) + extra;
}

function play(node: HTMLElement, frames: Keyframe[] | PropertyIndexedKeyframes, options: KeyframeAnimationOptions) {
  try {
    return node.animate(frames, options);
  } catch {
    // 旧浏览器不认 linear()。
    return node.animate(frames, { ...options, easing: SMOOTH });
  }
}

/** 布局已经换好，从 before 飞到现在的位置。folded：现在是收着的。 */
export function playFold(list: HTMLElement, before: Snapshot, folded: boolean) {
  finishFold(list);
  const after = snapshot(list);
  if (!after) return;
  const animations: Animation[] = [];
  const top = list.getBoundingClientRect().top;
  const floor = window.innerHeight - top + 80;
  // 最上面那张先动，点下去马上有反应；其余的一张跟一张，收起时垫到它下面，展开时发到各自的位置。
  const order = tagsIn(list)
    .map((node) => ({ node, id: node.dataset.keyId ?? "" }))
    .filter(({ id }) => {
      const from = before.spots.get(id);
      const to = after.spots.get(id);
      return Boolean(from && to && (from.seen || to.seen));
    })
    .sort((a, b) => {
      const z = (id: string) => Number((folded ? after : before).spots.get(id)?.z) || 0;
      return z(b.id) - z(a.id);
    });
  const gap = Math.min(26, 200 / Math.max(1, order.length));
  order.forEach(({ node, id }, rank) => {
    const from = before.spots.get(id);
    const to = after.spots.get(id);
    if (!from || !to) return;
    // 展开前在很下面的那些，不从几千像素外飞过来，从屏幕下沿出发。
    const fromTop = folded ? Math.min(from.top, floor) : from.top;
    const dx = from.left - to.left;
    const dy = fromTop - to.top;
    const start = new DOMMatrix().translate(dx, dy).multiply(from.matrix);
    const timing: KeyframeAnimationOptions = {
      duration: DURATION,
      delay: rank * gap,
      fill: "backwards",
    };
    const z = folded ? to.z : from.z;
    animations.push(
      play(node, { transform: [start.toString(), to.matrix.toString()] }, { ...timing, easing: LAND }),
      // 藏在最底下的也要画出来，直到叠好；层次在路上保持不变，落定才换。
      play(node, { visibility: ["visible", "visible"], opacity: [1, 1], zIndex: [z, z] }, { ...timing, delay: 0, duration: DURATION + rank * gap }),
      // 飞起来时往去的方向歪一下，落下来摆正。
      play(
        node,
        { rotate: ["0deg", `${Math.max(-4, Math.min(4, -dx / 110 + (folded ? -1 : 1) * 0.8)).toFixed(2)}deg`, "0deg"], offset: [0, 0.3, 1] },
        { ...timing, easing: "ease-in-out" },
      ),
    );
    if (Math.abs(from.height - to.height) > 1) {
      // 叠着时大家一样高，铺开后各是各的高度。外边距补上差额，不去推别的牌。
      const more = from.height - to.height;
      animations.push(
        play(
          node,
          { height: [`${from.height}px`, `${to.height}px`], marginBottom: [`${-more}px`, "0px"] },
          { ...timing, easing: SMOOTH },
        ),
      );
    }
  });
  // 下面的内容跟着让出或收拢，不会一下子跳上来。
  const room = before.height - after.height;
  if (Math.abs(room) > 1) {
    animations.push(
      play(list, { marginBottom: [`${room}px`, "0px"] }, { duration: DURATION, easing: SMOOTH }),
    );
  }
  // 空着的挂位等牌子落好再现出来。
  const blank = list.querySelector<HTMLElement>("[data-blank]");
  if (blank) {
    animations.push(
      play(blank, { opacity: [0, 1] }, { duration: 320, delay: DURATION * 0.55, fill: "backwards", easing: "ease-out" }),
    );
  }
  running.set(list, animations);
  void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (running.get(list) === animations) running.delete(list);
  });
}
