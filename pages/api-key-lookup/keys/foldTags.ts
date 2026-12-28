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

/** 织带荡多久才停。 */
const SWING = 1150;
/** 牌子从右边 dx 远的地方飞过来，织带先往那边拖，停下时荡过头，再一下比一下小。 */
const swingOf = (dx: number, rank: number): PropertyIndexedKeyframes => {
  const push = Math.abs(dx) < 40 ? (rank % 2 === 0 ? 9 : -9) : Math.max(-20, Math.min(20, dx / 16));
  return {
    rotate: [0, push, -0.55 * push, 0.3 * push, -0.12 * push, 0].map(
      (degrees) => `calc(var(--tilt) + ${degrees.toFixed(1)}deg)`,
    ),
    offset: [0, 0.2, 0.44, 0.64, 0.82, 1],
    easing: "ease-in-out",
  };
};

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

function play(
  node: HTMLElement | SVGElement,
  frames: Keyframe[] | PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
) {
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
      play(
        node,
        { transform: [start.toString(), to.matrix.toString()] },
        { ...timing, easing: LAND },
      ),
      // 藏在最底下的也要画出来，直到叠好；层次在路上保持不变，落定才换。
      play(
        node,
        { visibility: ["visible", "visible"], opacity: [1, 1], zIndex: [z, z] },
        { ...timing, delay: 0, duration: DURATION + rank * gap },
      ),
      // 飞起来时朝人这边抬一点（看着大一圈），往去的方向歪一下，落下来摆正。
      play(
        node,
        {
          scale: ["1", "1.045", "1"],
          rotate: [
            "0deg",
            `${Math.max(-4, Math.min(4, -dx / 110 + (folded ? -1 : 1) * 0.8)).toFixed(2)}deg`,
            "0deg",
          ],
          offset: [0, 0.3, 1],
        },
        { ...timing, easing: "ease-in-out" },
      ),
    );
    const straps = (root: ParentNode) => root.querySelectorAll<SVGElement>(":scope > .dk-strap");
    // 织带是软的：牌子飞起来它拖在后面，停下来再荡两下。
    const swing = (strap: SVGElement, delay: number) =>
      play(strap, swingOf(dx, rank), { duration: SWING, delay, fill: "backwards" });
    if (rank > 0) {
      for (const strap of straps(node)) {
        // 快叠上时松开，从孔里往上抽走；展开时离开环以后，自己的那条从上面穿回孔里。
        animations.push(
          play(
            strap,
            folded
              ? {
                  opacity: [1, 1, 0],
                  translate: ["0 0", "0 0", "0 -1.25rem"],
                  offset: [0, 0.3, 0.6],
                }
              : {
                  opacity: [0, 0, 1],
                  translate: ["0 -2rem", "0 -2rem", "0 0"],
                  offset: [0, 0.3, 0.72],
                },
            timing,
          ),
          swing(strap, folded ? (timing.delay ?? 0) : (timing.delay ?? 0) + DURATION * 0.3),
        );
      }
      return;
    }
    // 最上面那张的织带就是扣住整摞的那个环：路上一直是它自己那条，落定那一刻才换成环，看着是同一条。
    for (const strap of straps(node)) {
      const size = folded ? ["1", "1.2"] : ["1.2", "1"];
      animations.push(play(strap, { scale: size }, { ...timing, easing: LAND }), swing(strap, 0));
      if (folded) animations.push(play(strap, { opacity: [1, 1] }, { duration: DURATION }));
    }
    const loop = folded ? list.querySelector<HTMLElement>(".dk-deck-loop") : null;
    for (const strap of loop ? straps(loop) : []) {
      animations.push(
        play(strap, { opacity: [0, 0] }, { duration: DURATION - 30 }),
        swing(strap, 0),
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
      play(
        blank,
        { opacity: [0, 1] },
        { duration: 320, delay: DURATION * 0.55, fill: "backwards", easing: "ease-out" },
      ),
    );
  }
  running.set(list, animations);
  void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (running.get(list) === animations) running.delete(list);
  });
}
