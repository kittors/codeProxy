import { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";

const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 32;
const MORPH_SAMPLES = 32;
const MORPH_DURATION_MS = 400;
const FLAT_Y = VIEW_HEIGHT - 0.5;
const EPSILON = 0.01;

/** 与 Satin 过渡曲线 cubic-bezier(0.2, 0.85, 0.25, 1) 完全同频的纯函数缓动器。 */
function easeSatin(progress: number): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  const x1 = 0.2;
  const y1 = 0.85;
  const x2 = 0.25;
  const y2 = 1;
  const sampleX = (u: number) => ((3 * (1 - u) * (1 - u) * x1 + 3 * (1 - u) * u * x2) + u * u) * u;
  const sampleDX = (u: number) =>
    3 * (1 - u) * (1 - u) * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2);
  const sampleY = (u: number) => ((3 * (1 - u) * (1 - u) * y1 + 3 * (1 - u) * u * y2) + u * u) * u;

  let u = progress;
  for (let i = 0; i < 5; i++) {
    const err = sampleX(u) - progress;
    if (Math.abs(err) < 1e-6) break;
    const dx = sampleDX(u);
    if (Math.abs(dx) < 1e-6) break;
    u = Math.max(0, Math.min(1, u - err / dx));
  }
  return sampleY(u);
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof document !== "undefined" && document.documentElement.classList.contains("sn-reduce-motion")) {
    return true;
  }
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

/** 将任意长度序列映射到统一采样点数的 Y 坐标数组，便于旧/新曲线直接做 SVG Path Morphing。 */
function sampleTargetYs(values: readonly number[], baseline: "zero" | "auto"): number[] {
  const count = values.length;
  if (count < 2) {
    return Array.from({ length: MORPH_SAMPLES }, () => FLAT_Y);
  }
  const peak = Math.max(...values, 0);
  const floor = baseline === "auto" ? Math.min(...values) : 0;
  const span = peak - floor;
  // 自适应下限留出 15% 的底边，线不会贴着卡片底；整条线都一样时画在中间。
  const low = baseline === "auto" ? floor - span * 0.15 : 0;
  const high = baseline === "auto" ? peak : Math.max(1, peak);

  const rawYs = values.map((value) =>
    high - low <= 0
      ? VIEW_HEIGHT / 2
      : VIEW_HEIGHT - ((Math.max(low, value) - low) / (high - low)) * (VIEW_HEIGHT - 4) - 1,
  );

  return Array.from({ length: MORPH_SAMPLES }, (_, idx) => {
    const pos = (idx / (MORPH_SAMPLES - 1)) * (count - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(count - 1, lo + 1);
    const frac = pos - lo;
    return rawYs[lo] + (rawYs[hi] - rawYs[lo]) * frac;
  });
}

function ysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > EPSILON) return false;
  }
  return true;
}

function buildPaths(ys: readonly number[]): { line: string; area: string } {
  const n = ys.length;
  const points = ys.map((y, index) => ({
    x: n <= 1 ? VIEW_WIDTH / 2 : (index / (n - 1)) * VIEW_WIDTH,
    y,
  }));
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1].x.toFixed(2)} ${VIEW_HEIGHT} L ${points[0].x.toFixed(2)} ${VIEW_HEIGHT} Z`;
  return { line, area };
}

/**
 * 迷你趋势线（纯 SVG + SVG Path Morphing）。
 *
 * 指标卡和排行表共几十条趋势线：保持同一个 <svg>、渐变 ID、折线 <path> 与填充 <path> 稳定挂载，
 * 绝不因轮询或切时间窗重建节点或重播入场动画。新序列到来时重采样到统一采样点数，通过 rAF 与
 * Satin 节奏（400ms cubic-bezier(.2, .85, .25, 1)）连续插值更新路径，中途再次更新则从当前帧无缝续播。
 */
export function MonitorSparkline({
  values,
  failed,
  color,
  className = "h-9 w-full",
  label,
  baseline = "zero",
}: {
  values: readonly number[];
  failed?: readonly number[];
  color: string;
  className?: string;
  /** 读屏文字；不传则视为装饰。 */
  label?: string;
  baseline?: "zero" | "auto";
}) {
  const gradientId = `monitor-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const lineRef = useRef<SVGPathElement | null>(null);
  const areaRef = useRef<SVGPathElement | null>(null);
  const currentYsRef = useRef<number[] | null>(null);
  const rafRef = useRef<number>(0);

  const count = values.length;
  const hasTrend = count >= 2;
  const targetYs = useMemo(() => sampleTargetYs(values, baseline), [values, baseline]);

  const applyPaths = (ys: readonly number[]) => {
    const { line, area } = buildPaths(ys);
    lineRef.current?.setAttribute("d", line);
    areaRef.current?.setAttribute("d", area);
  };

  useLayoutEffect(() => {
    const prev = currentYsRef.current;
    // 首次挂载同步落位，首帧即完整图形、零闪绘。
    if (!prev) {
      currentYsRef.current = targetYs.slice();
      applyPaths(currentYsRef.current);
      return;
    }
    if (ysEqual(prev, targetYs)) {
      applyPaths(prev);
      return;
    }

    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }

    if (prefersReducedMotion() || typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      currentYsRef.current = targetYs.slice();
      applyPaths(currentYsRef.current);
      return;
    }

    const from = prev.slice();
    const to = targetYs.slice();
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const progress = Math.min(1, Math.max(0, (now - startTime) / MORPH_DURATION_MS));
      const eased = easeSatin(progress);
      const frame = from.map((startY, idx) => startY + (to[idx] - startY) * eased);
      currentYsRef.current = frame;
      applyPaths(frame);
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
        currentYsRef.current = to;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [targetYs]);

  useEffect(
    () => () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    },
    [],
  );

  const max = Math.max(1, ...values, 0);
  const barWidth = count > 0 ? Math.max(0.6, Math.min(2.2, (VIEW_WIDTH / count) * 0.55)) : 1;
  const failedBars = useMemo(() => {
    if (!hasTrend || !failed || failed.length === 0) return [];
    const bars: { index: number; x: number; height: number }[] = [];
    for (let index = 0; index < failed.length; index++) {
      const value = failed[index];
      if (!(value > 0) || index >= count) continue;
      // 失败按与请求同一刻度画。只有一两像素高的不画：看不出多少，只剩底边上几粒红点像没擦干净，
      // 失败次数在成功率那列已经写着；除非这一段几乎全是失败。
      const barHeight = (value / max) * (VIEW_HEIGHT - 4);
      const share = value / Math.max(1, values[index] ?? 0);
      if (barHeight < 2.5 && share < 0.5) continue;
      bars.push({
        index,
        x: (index / (count - 1)) * VIEW_WIDTH - barWidth / 2,
        height: Math.max(1.5, barHeight),
      });
    }
    return bars;
  }, [barWidth, count, failed, hasTrend, max, values]);

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      preserveAspectRatio="none"
      data-sparkline-morph="true"
      className={`${className} overflow-visible`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.26} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path
        ref={areaRef}
        data-sparkline-area="true"
        fill={`url(#${gradientId})`}
        className="transition-opacity duration-[400ms] ease-[cubic-bezier(0.2,0.85,0.25,1)] motion-reduce:transition-none"
        style={{ opacity: hasTrend ? 1 : 0 }}
      />
      <path
        ref={lineRef}
        data-sparkline-line="true"
        fill="none"
        stroke={hasTrend ? color : "var(--sn-line)"}
        strokeWidth={hasTrend ? 1.75 : 1}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="transition-colors duration-[400ms] ease-[cubic-bezier(0.2,0.85,0.25,1)] motion-reduce:transition-none"
      />
      {failedBars.map((bar) => (
        <rect
          key={bar.index}
          x={bar.x}
          y={VIEW_HEIGHT - bar.height}
          width={barWidth}
          height={bar.height}
          rx={0.6}
          className="fill-rose-500/80 transition-[opacity,transform] duration-[400ms] ease-[cubic-bezier(0.2,0.85,0.25,1)] motion-reduce:transition-none dark:fill-rose-400/80"
          style={{ transformBox: "fill-box", transformOrigin: "bottom center" }}
        />
      ))}
    </svg>
  );
}

/** 单调三次插值的简化版：控制点取相邻点的中点斜率，不会冲过数据点形成假波峰。 */
function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 1) {
    const p = points[0];
    return `M ${(p.x - 1).toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 1).toFixed(2)} ${p.y.toFixed(2)}`;
  }
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx = (p1.x - p0.x) / 2;
    d += ` C ${(p0.x + dx).toFixed(2)} ${p0.y.toFixed(2)}, ${(p1.x - dx).toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
}
