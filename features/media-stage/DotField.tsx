import { useEffect, useImperativeHandle, useRef, type Ref, type RefObject } from "react";
import { usePrefersReducedMotion } from "@code-proxy/ui";
import { DotEngine, type FieldMode, type FieldMotion } from "./dotEngine";
import type { Insets, Rect } from "./geometry";
import type { StageGlyph } from "./glyphs";
import { readFieldPalette } from "./palette";
import { sampleSource } from "./sampleSource";

export interface DotFieldHandle {
  movePointer: (x: number, y: number) => void;
  leavePointer: () => void;
  ripple: (x: number, y: number) => void;
  /** 成品画得出来了：点从光最亮的地方长成它。subject 要已经是这张成品的尺寸。 */
  develop: (source: HTMLImageElement | HTMLVideoElement, size: { w: number; h: number }) => void;
}

/** 高分屏上超过两倍的像素看不出区别，只多花力气。 */
const MAX_DPR = 2;
/** 没人碰、也没在生成的时候，呼吸得很慢，二十来帧就够顺。 */
const CALM_FRAME_MS = 42;

/** 一个元素落在画布的哪里。弹窗进场时整个在缩放，量出来的要除回去。 */
function spotOf(element: HTMLElement | null, within: HTMLElement | null): Rect | null {
  if (!element || !within || within.clientWidth === 0) return null;
  const outer = within.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = outer.width / within.clientWidth || 1;
  return {
    x: (box.left - outer.left) / scale,
    y: (box.top - outer.top) / scale,
    w: box.width / scale,
    h: box.height / scale,
  };
}

/**
 * 铺满画布的点阵。只管画，不接指针事件，也不经过 React：每一帧直接写到 canvas 上，
 * 静下来就停，一帧都不多画。
 */
export function DotField({
  mode,
  motion = "drift",
  glyph,
  ratio,
  inset,
  subject,
  quietKey,
  quietRef,
  onForming,
  onScan,
  ref,
}: {
  mode: FieldMode;
  motion?: FieldMotion;
  glyph: StageGlyph;
  /** 选了的画幅；null 是没有限定，铺满。 */
  ratio: number | null;
  inset: Insets;
  /** 正在显示的成品有多大（真实像素）：那一块不画点，透明的图也不会透出点来。 */
  subject: { w: number; h: number } | null;
  /** 画布上那行字；点会让开它占的地方。字换了要跟着换 quietKey，好重新量。 */
  quietRef: RefObject<HTMLElement | null>;
  quietKey: string;
  /** 正在长成画面：这段时间点在画面上层，过后退到下层。 */
  onForming?: (forming: boolean) => void;
  /** 扫描光带走到画幅的几成（0–1），每一帧都报。 */
  onScan?: (at: number) => void;
  ref?: Ref<DotFieldHandle>;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const engine = useRef<DotEngine | null>(null);
  const wake = useRef<() => void>(() => undefined);
  const report = useRef({ onForming, onScan });
  const reduced = usePrefersReducedMotion();
  const still = useRef(reduced);

  engine.current ??= new DotEngine();

  useEffect(() => {
    report.current = { onForming, onScan };
  });

  useEffect(() => {
    const dots = engine.current;
    if (!dots) return;
    dots.glyphKind = glyph;
    dots.motion = motion;
    dots.ratio = ratio;
    dots.subject = subject;
    dots.inset = inset;
    dots.quiet = spotOf(quietRef.current, canvas.current);
    dots.setMode(mode);
    still.current = reduced;
    wake.current();
  }, [mode, motion, glyph, ratio, inset, subject, reduced, quietRef, quietKey]);

  useImperativeHandle(
    ref,
    () => ({
      movePointer: (x, y) => {
        engine.current?.movePointer(x, y);
        wake.current();
      },
      leavePointer: () => engine.current?.leavePointer(),
      ripple: (x, y) => {
        engine.current?.ripple(x, y);
        wake.current();
      },
      develop: (source, size) => {
        const dots = engine.current;
        const rect = dots?.rectFor(size);
        if (!dots || !rect) return;
        report.current.onForming?.(true);
        dots.develop(rect, sampleSource(source, rect), () => report.current.onForming?.(false));
        wake.current();
      },
    }),
    [],
  );

  useEffect(() => {
    const element = canvas.current;
    const dots = engine.current;
    const pen = element?.getContext?.("2d") ?? null;
    if (!element || !dots || !pen) return undefined;

    let frame = 0;
    let last = 0;
    let onScreen = true;

    const paint = () => {
      dots.paint(pen);
      report.current.onScan?.(dots.scanAt);
    };
    const tick = (now: number) => {
      frame = 0;
      // 刚醒来的第一帧一定要画，不能算进「画得慢一点」里。
      const elapsed = last === 0 ? CALM_FRAME_MS : now - last;
      if (dots.calm && elapsed < CALM_FRAME_MS) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const more = dots.step(last === 0 ? 16 : Math.min(elapsed, 64));
      last = now;
      paint();
      if (more && onScreen) frame = requestAnimationFrame(tick);
      else last = 0;
    };
    wake.current = () => {
      if (still.current) {
        dots.settle();
        paint();
      } else if (frame === 0 && onScreen) {
        frame = requestAnimationFrame(tick);
      }
    };

    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width === 0 || height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      element.width = Math.round(width * dpr);
      element.height = Math.round(height * dpr);
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots.resize(width, height);
      dots.quiet = spotOf(quietRef.current, element);
      // 改尺寸会清空画布，当场补一帧，不留白。
      dots.step(0);
      paint();
      wake.current();
    };
    const recolor = () => {
      dots.setPalette(readFieldPalette(element));
      wake.current();
    };

    dots.setPalette(readFieldPalette(element));
    measure();
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sized?.observe(element);
    const themed = new MutationObserver(recolor);
    themed.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-palette"],
    });
    const seen =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            onScreen = entry?.isIntersecting ?? true;
            if (onScreen) wake.current();
          });
    seen?.observe(element);

    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => undefined;
      sized?.disconnect();
      themed.disconnect();
      seen?.disconnect();
    };
  }, [quietRef]);

  return <canvas ref={canvas} aria-hidden="true" className="ms-field" />;
}
