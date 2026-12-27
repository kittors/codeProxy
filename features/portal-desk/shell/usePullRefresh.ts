import { useEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "./motion";

/** 拉到这么深（像素）松手就刷新；刷新时内容停在 HOLD，水珠悬在空出来的地方。 */
const TRIGGER = 68;
const HOLD = 64;
/** 阻尼：手指走得越远，内容跟得越少，永远拉不过 REACH。 */
const REACH = 300;
const STIFFNESS = 0.68;
/** 请求快的时候也让水珠转够这么久，否则一闪而过，看不出刚刷新过。 */
const MIN_BUSY_MS = 650;
const SETTLE_MS = 480;
/** 请求一直不回也不能把页面一直压着。 */
const GIVE_UP_MS = 15_000;

const rubber = (distance: number) => (1 - 1 / ((distance * STIFFNESS) / REACH + 1)) * REACH;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

type Phase = "idle" | "pull" | "armed" | "busy" | "done" | "failed";

/**
 * 手机上在页面最顶端往下拉就刷新。
 *
 * 位移每一帧都在变，直接写到元素上，不经过 React；松手后由一根弹簧接着手指的速度往回收，
 * 所以快甩和慢放手感不同，落点会轻轻回弹。只在页面已经到顶、手指明确往下时才接管，
 * 其余时候一概不拦，正常滚动照旧。
 */
export function usePullRefresh(
  content: RefObject<HTMLElement | null>,
  bead: RefObject<HTMLElement | null>,
  onPull: (() => Promise<boolean>) | undefined,
  onFailed: () => void,
) {
  const latest = useRef({ onPull, onFailed });
  latest.current = { onPull, onFailed };
  const enabled = onPull !== undefined;

  useEffect(() => {
    const main = content.current;
    const drop = bead.current;
    const page = main?.parentElement;
    if (!enabled || !main || !drop || !page) return undefined;

    let phase: Phase = "idle";
    let offset = 0;
    let velocity = 0;
    let frame = 0;
    let alive = true;
    let start: { x: number; y: number } | null = null;
    let engaged = false;
    let last = { at: 0, offset: 0 };

    const setPhase = (next: Phase) => {
      phase = next;
      drop.dataset.phase = next;
    };
    const paint = () => {
      const down = Math.max(0, offset);
      const progress = Math.min(1, down / TRIGGER);
      const over = Math.max(0, down - TRIGGER) / TRIGGER;
      main.style.translate = offset === 0 ? "" : `0 ${offset.toFixed(2)}px`;
      drop.style.translate = `-50% ${(down / 2).toFixed(2)}px`;
      // 过了触发点还在拉：水珠跟着被抻长一点，像表面张力快兜不住。
      drop.style.scale = `${(0.55 + 0.45 * progress - over * 0.1).toFixed(3)} ${(0.55 + 0.45 * progress + over * 0.16).toFixed(3)}`;
      drop.style.opacity = Math.min(1, down / 30).toFixed(3);
      if (phase === "pull" || phase === "armed") drop.style.setProperty("--level", progress.toFixed(3));
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    /** 弹簧收到 target。略欠阻尼：到位后越过几像素再回来。 */
    const spring = (target: number, done?: () => void) => {
      stop();
      if (prefersReducedMotion()) {
        offset = target;
        velocity = 0;
        paint();
        done?.();
        return;
      }
      let before = performance.now();
      const step = (now: number) => {
        // 切到后台再回来时间差会很大，封顶后按小步积分，弹簧不会炸开。
        let left = Math.min(0.05, (now - before) / 1000);
        before = now;
        while (left > 0) {
          const dt = Math.min(1 / 240, left);
          velocity += (-300 * (offset - target) - 21 * velocity) * dt;
          offset += velocity * dt;
          left -= dt;
        }
        if (Math.abs(offset - target) < 0.3 && Math.abs(velocity) < 8) {
          offset = target;
          velocity = 0;
          frame = 0;
          paint();
          done?.();
          return;
        }
        paint();
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const settle = () => spring(0, () => setPhase("idle"));
    const refresh = async () => {
      setPhase("busy");
      spring(HOLD);
      const run = latest.current.onPull;
      const [ok] = await Promise.all([
        Promise.race([run ? run().catch(() => false) : Promise.resolve(false), wait(GIVE_UP_MS).then(() => false)]),
        wait(MIN_BUSY_MS),
      ]);
      if (!alive) return;
      setPhase(ok ? "done" : "failed");
      await wait(SETTLE_MS);
      if (!alive) return;
      settle();
      // 水珠收回去了再说原因：提示条从顶上出来，会把它盖住。
      if (!ok) latest.current.onFailed();
    };

    const onStart = (event: TouchEvent) => {
      start = null;
      engaged = false;
      if (phase === "busy" || phase === "done" || phase === "failed") return;
      if (event.touches.length !== 1 || window.scrollY > 0 || (window.visualViewport?.scale ?? 1) > 1.01) return;
      // 手指落在自己能滚、而且已经滚下去的区域里：那是在滚它，不是在拉页面。
      for (let node = event.target as Element | null; node && node !== page; node = node.parentElement) {
        if (node.scrollTop > 0) return;
      }
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY };
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      if (event.touches.length !== 1) return onEnd();
      const touch = event.touches[0];
      const dy = touch.clientY - start.y;
      if (!engaged) {
        const dx = Math.abs(touch.clientX - start.x);
        if (dy < -4 || dx > Math.max(6, dy) || window.scrollY > 0) {
          start = null;
          return;
        }
        if (dy > 0 && event.cancelable) event.preventDefault();
        if (dy < 6) return;
        engaged = true;
        // 从真正接管的那一点算起，内容不会突然跳几像素；正在回弹时被接住，就从当前位置继续拉。
        stop();
        const held = Math.max(0, Math.min(offset, REACH * 0.9));
        start = { x: touch.clientX, y: touch.clientY - (held / (REACH - held)) * (REACH / STIFFNESS) };
        velocity = 0;
        last = { at: event.timeStamp, offset };
        setPhase("pull");
        return;
      }
      if (event.cancelable) event.preventDefault();
      offset = dy > 0 ? rubber(dy) : 0;
      const elapsed = (event.timeStamp - last.at) / 1000;
      if (elapsed > 0) velocity = 0.6 * ((offset - last.offset) / elapsed) + 0.4 * velocity;
      last = { at: event.timeStamp, offset };
      const next: Phase = offset >= TRIGGER ? "armed" : "pull";
      if (next !== phase) {
        setPhase(next);
        if (next === "armed") navigator.vibrate?.(8);
      }
      if (frame === 0) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          paint();
        });
      }
    };
    const onEnd = () => {
      const pulled = engaged;
      start = null;
      engaged = false;
      if (!pulled) return;
      stop();
      paint();
      velocity = Math.max(-1600, Math.min(1600, velocity));
      if (phase === "armed") void refresh();
      else settle();
    };

    // 要能拦下浏览器自己的下拉，所以不能是 passive。但挂着它，浏览器每次滚动都得先等主线程点头，
    // 所以只在页面停在最顶上时挂，滚下去就摘掉。
    let armed = false;
    const arm = () => {
      const next = window.scrollY <= 0;
      if (next === armed) return;
      armed = next;
      if (next) page.addEventListener("touchmove", onMove, { passive: false });
      else page.removeEventListener("touchmove", onMove);
    };
    arm();
    window.addEventListener("scroll", arm, { passive: true });
    page.addEventListener("touchstart", onStart, { passive: true });
    page.addEventListener("touchend", onEnd);
    page.addEventListener("touchcancel", onEnd);
    return () => {
      alive = false;
      stop();
      main.style.translate = "";
      drop.removeAttribute("style");
      setPhase("idle");
      window.removeEventListener("scroll", arm);
      page.removeEventListener("touchstart", onStart);
      page.removeEventListener("touchmove", onMove);
      page.removeEventListener("touchend", onEnd);
      page.removeEventListener("touchcancel", onEnd);
    };
  }, [bead, content, enabled]);
}
