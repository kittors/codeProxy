import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { usePrefersReducedMotion } from "@code-proxy/ui";
import { EYE, PaperMotion, seeded } from "./motion";
import { BLEED, paintPaper, paperTexture, tornEdge, type PaperInk, type PaperPrint } from "./paint";

/** 条码的细条在三倍屏上按两倍画会发糊。 */
const MAX_DPR = 3;
/** 停稳以后，隔几秒有一丝气流，末尾那截卷边轻轻动一下。 */
const BREATH_MS = [4200, 5200] as const;
const FALL_MS = 420;

function readInk(element: HTMLElement): PaperInk {
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    paper: `rgb(${read("--rc-paper")})`,
    light: read("--rc-light"),
    shade: read("--rc-shade"),
    ink: read("--rc-ink"),
  };
}

/**
 * 小票那张纸。纸面（底色、纤维、明暗、锯齿、条码）画在一张 canvas 上，弯折处是连续的，没有接缝；
 * 字还是页面上真正的字，能选能读，各自贴着纸面那一处的位置和角度走。
 *
 * 带 data-ink 的元素就是印在纸上的一行。它们排在哪由 CSS 决定，这里只在动的时候加 transform，
 * 停稳以后 transform 是 none，排版从头到尾不变，高度不跳。
 *
 * 拿不到 canvas（测试环境、极老的浏览器）时什么都不做，露出 CSS 画的平纸。
 */
export function ReceiptPaper({
  id,
  run,
  slot,
  bars,
  onPrinted,
  children,
}: {
  id: string;
  /** 第几次打印；加一就撕掉旧的重打一张。 */
  run: number;
  /** 整个小票区：鼠标在这里面划过都会带起风，走了多长的纸也写在它身上，给打印机的纸卷用。 */
  slot: RefObject<HTMLElement | null>;
  bars: { bars: [number, number][]; width: number };
  onPrinted: () => void;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const shade = useRef<HTMLSpanElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const latest = useRef({ bars, onPrinted });
  useEffect(() => {
    latest.current = { bars, onPrinted };
  });

  useEffect(() => {
    const paper = sheet.current;
    const surface = canvas.current;
    const zone = slot.current;
    const pen = surface?.getContext?.("2d") ?? null;
    if (!paper || !surface || !zone || !pen) {
      latest.current.onPrinted();
      return undefined;
    }

    const motion = new PaperMotion(seeded(`${id}/${run}`));
    let ink = readInk(paper);
    let print: PaperPrint = { width: 0, barcode: null };
    let texture: HTMLCanvasElement | null = null;
    let edge: [number, number][] = [];
    let lines: { element: HTMLElement; at: number }[] = [];
    let dpr = 1;
    let frame = 0;
    let last = 0;
    let breath = 0;
    let onScreen = true;
    let printed = false;
    const feeders = [...zone.querySelectorAll<HTMLElement>("[data-feed]")];

    const prepare = () => {
      const random = seeded(id);
      edge = tornEdge(print.width, random);
      texture = paperTexture(print.width, motion.length + 8, dpr, ink, random);
    };

    const draw = () => {
      if (!texture || print.width === 0) return;
      paintPaper(pen, dpr, motion, print, texture, edge, ink);
      for (const { element, at } of lines) {
        const pose = motion.pose(at);
        const flat = pose.tilt === 0 && pose.yaw === 0 && pose.z === 0;
        element.style.transform =
          flat && pose.y === at
            ? "none"
            : flat
              ? `translate3d(0, ${(pose.y - at).toFixed(2)}px, 0)`
              : `perspective(${EYE}px) translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, ${pose.z.toFixed(2)}px) ` +
                `rotateY(${pose.yaw.toFixed(5)}rad) rotateX(${pose.tilt.toFixed(5)}rad) translateY(${-at}px)`;
        // 还在机器里的字不该占着焦点和鼠标。
        element.style.visibility = pose.y < 0 ? "hidden" : "";
      }
      const tip = motion.pose(motion.length);
      if (shade.current) {
        shade.current.style.transform = `translate3d(${(tip.x * 0.5).toFixed(1)}px, 0, 0) scale(${(1 + tip.z / 1600).toFixed(4)}, ${(motion.fed / motion.length).toFixed(4)})`;
      }
      for (const element of feeders) {
        const [ratio, period] = (element.dataset.feed ?? "").split("/").map(Number);
        element.style.transform = `translate3d(0, ${((motion.fed * ratio) % period).toFixed(2)}px, 0)`;
      }
    };

    const tick = (now: number) => {
      frame = 0;
      const more = motion.step(last === 0 ? 1 / 60 : (now - last) / 1000);
      last = now;
      draw();
      if (!motion.printing && !printed) {
        printed = true;
        latest.current.onPrinted();
      }
      if (more && onScreen) frame = requestAnimationFrame(tick);
      else {
        last = 0;
        rest();
      }
    };
    const wake = () => {
      if (frame === 0 && onScreen && !reduced) frame = requestAnimationFrame(tick);
    };
    const rest = () => {
      window.clearTimeout(breath);
      if (!onScreen || reduced) return;
      breath = window.setTimeout(
        () => {
          if (document.hidden) return rest();
          motion.breathe();
          wake();
        },
        BREATH_MS[0] + Math.random() * BREATH_MS[1],
      );
    };

    const measure = () => {
      const width = paper.offsetWidth;
      const height = paper.offsetHeight;
      if (width === 0 || height === 0) return;
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const code = paper.querySelector<HTMLElement>(".dk-barcode-spot");
      const { bars: strokes, width: span } = latest.current.bars;
      print = {
        width,
        barcode: code
          ? {
              x: code.offsetLeft,
              y: code.offsetTop,
              w: code.offsetWidth,
              h: code.offsetHeight,
              bars: strokes,
              span,
            }
          : null,
      };
      lines = [...paper.querySelectorAll<HTMLElement>("[data-ink]")].map((element) => {
        element.style.transformOrigin = `${width / 2 - element.offsetLeft}px ${-element.offsetTop}px`;
        return { element, at: element.offsetTop + element.offsetHeight / 2 };
      });
      dpr = ratio;
      surface.width = Math.round((width + BLEED * 2) * dpr);
      surface.height = Math.round((height + BLEED) * dpr);
      if (motion.length === 0) {
        if (reduced) motion.settle(height);
        else motion.print(height);
      } else motion.resize(height);
      prepare();
      draw();
      wake();
    };

    zone.dataset.live = "";
    for (const each of paper.getAnimations?.() ?? []) each.cancel();
    measure();
    if (reduced) latest.current.onPrinted();

    const sized =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (paper.offsetWidth !== print.width || paper.offsetHeight !== motion.length)
              measure();
          });
    sized?.observe(paper);
    const themed = new MutationObserver(() => {
      ink = readInk(paper);
      prepare();
      draw();
    });
    themed.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    const seen =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            onScreen = entry?.isIntersecting ?? true;
            if (onScreen) wake();
          });
    seen?.observe(paper);

    let trail: { x: number; y: number; at: number } | null = null;
    const blow = (event: PointerEvent) => {
      if (event.pointerType === "touch" || reduced) return;
      const spot = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      const gap = trail ? spot.at - trail.at : 0;
      if (trail && gap > 0 && gap < 120) {
        const box = paper.getBoundingClientRect();
        motion.gust(
          ((spot.x - trail.x) / gap) * 1000,
          ((spot.y - trail.y) / gap) * 1000,
          Math.max(0, Math.min(1, (spot.y - box.top) / box.height)),
        );
        wake();
      }
      trail = spot;
    };
    zone.addEventListener("pointermove", blow, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(breath);
      sized?.disconnect();
      themed.disconnect();
      seen?.disconnect();
      zone.removeEventListener("pointermove", blow);
    };
  }, [id, run, reduced, slot]);

  return (
    <div className="dk-receipt-well">
      <div ref={sheet} className="dk-receipt">
        <span ref={shade} className="dk-receipt-shade" aria-hidden="true" />
        <canvas ref={canvas} className="dk-receipt-face" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

/** 撕下来的那张往下掉，掉完了再打新的。 */
export async function tearOff(paper: HTMLElement | null): Promise<void> {
  if (!paper?.animate) return;
  await paper
    .animate(
      [
        { transform: "none", opacity: 1 },
        {
          transform: "translate3d(6px, 14px, 0) rotate(1.4deg)",
          opacity: 1,
          offset: 0.28,
          easing: "cubic-bezier(0.5, 0, 0.9, 0.6)",
        },
        { transform: "translate3d(26px, 190px, 0) rotate(7deg)", opacity: 0 },
      ],
      // 停在掉走的样子，等新的一张开始打时再撤掉，中间不会闪回旧的那张。
      { duration: FALL_MS, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)", fill: "forwards" },
    )
    .finished.catch(() => undefined);
}
