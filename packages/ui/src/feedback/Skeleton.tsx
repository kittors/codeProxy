import { useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { prefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { surface } from "../primitives/Surface";

const ROUNDED_CLASS = {
  sm: "rounded-sm",
  md: "rounded-lg",
  lg: "rounded-xl",
  full: "rounded-full",
} as const;

/**
 * 基于 Satin `.sn-sk` 的骨架屏占位：
 * 整屏共用一道很柔的光从左扫到右（纯 CSS），尊重 prefers-reduced-motion。
 * 圆角跟随加载后的内容：sm 4px（文字条）、md 8px（行/控件）、lg 12px（卡片）、full（圆形/胶囊）。
 */
export function Skeleton({
  className,
  rounded = "md",
  ...rest
}: HTMLAttributes<HTMLSpanElement> & {
  className?: string;
  rounded?: keyof typeof ROUNDED_CLASS;
}) {
  return (
    <span
      aria-hidden
      {...rest}
      className={["sn-sk", ROUNDED_CLASS[rounded], className].filter(Boolean).join(" ")}
    />
  );
}

const CONTINUED = "data-sk-continued";
let lastLeftAt = Number.NEGATIVE_INFINITY;

/**
 * 骨架被真内容换下时，让顶替它的那几块原地淡入，不是一下跳出来，也不再往上移一次。
 *
 * 卸载时记住同一层还剩哪些兄弟；真内容在同一次提交里插进来，下一帧绘制前新多出来的就是它。
 */
function useHandoff() {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const host = ref.current;
    const parent = host?.parentElement;
    if (!host || !parent) return undefined;
    // 先等能力、再等数据的页面会连着出两块骨架：后一块直接接上，不再淡入一次。
    if (performance.now() - lastLeftAt < 80) host.setAttribute(CONTINUED, "");
    return () => {
      lastLeftAt = performance.now();
      const stayed = new Set(Array.from(parent.children));
      if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") return;
      requestAnimationFrame(() => {
        for (const child of Array.from(parent.children)) {
          if (stayed.has(child) || typeof child.animate !== "function") continue;
          if (child.matches(`[${CONTINUED}]`) || child.querySelector(`[${CONTINUED}]`)) continue;
          child.animate({ opacity: [0, 1] }, { duration: 200, easing: "ease-out" });
        }
      });
    };
  }, []);
  return ref;
}

/** 一整块内容的骨架外壳：读屏只播报一次「加载中」，数据到了淡入交接。 */
export function SkeletonGroup({
  label,
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useHandoff();
  return (
    <div ref={ref} role="status" aria-busy="true" aria-label={label} className={className}>
      {children}
    </div>
  );
}

/** 一段文字的多行骨架。行高与文字字号对齐（12px），圆角 4px，行宽递减。 */
export function SkeletonLines({ rows = 3, className }: { rows?: number; className?: string }) {
  const widths = ["w-full", "w-11/12", "w-9/12", "w-10/12", "w-8/12"];
  return (
    <div className={["space-y-2", className].filter(Boolean).join(" ")} role="presentation">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} rounded="sm" className={`h-3 ${widths[index % widths.length]}`} />
      ))}
    </div>
  );
}

/** 设置行右边那个控件的形状。 */
export type SkeletonControl = "switch" | "input" | "select" | "button" | "none";

const CONTROL_CLASS: Record<Exclude<SkeletonControl, "none">, string> = {
  switch: "h-5 w-9",
  input: "h-8 w-28 sm:w-40",
  select: "h-8 w-24 sm:w-32",
  button: "h-7 w-16",
};
const DEFAULT_CONTROLS: SkeletonControl[] = ["switch", "input", "select", "switch", "input"];
const TITLE_WIDTHS = ["w-20", "w-28", "w-24", "w-32", "w-16"];
const NOTE_WIDTHS = ["w-56", "w-72", "w-48", "w-64", "w-60"];

/**
 * 设置卡的骨架：一张卡里几行「标题 + 说明」配右边的控件，行距和分隔线都照真的画。
 * `header` 是卡片上方的分区标题（小图标 + 标题 + 说明）；`rows` 传数组可以逐行指定控件。
 */
export function SkeletonSettings({
  rows = 4,
  header = false,
}: {
  rows?: number | SkeletonControl[];
  header?: boolean;
}) {
  const controls = Array.isArray(rows)
    ? rows
    : Array.from({ length: rows }, (_, index) => DEFAULT_CONTROLS[index % DEFAULT_CONTROLS.length]);
  return (
    <>
      {header ? (
        <div className="flex items-start gap-2 py-0.5">
          <Skeleton className="size-4 shrink-0" rounded="sm" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-24" rounded="sm" />
            <Skeleton className="h-2 w-64 max-w-full opacity-60" rounded="sm" />
          </div>
        </div>
      ) : null}
      <div className={[surface({ tone: "card", radius: "xl" }), "divide-y divide-sn-line"].join(" ")}>
        {controls.map((control, index) => (
          <div key={index} className="flex min-h-15 items-center justify-between gap-6 px-4 py-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className={`h-3 ${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}`} rounded="sm" />
              <Skeleton
                className={`h-2 max-w-full opacity-60 ${NOTE_WIDTHS[index % NOTE_WIDTHS.length]}`}
                rounded="sm"
              />
            </div>
            {control === "none" ? null : (
              <Skeleton className={`shrink-0 ${CONTROL_CLASS[control]}`} rounded="full" />
            )}
          </div>
        ))}
      </div>
    </>
  );
}

/** 只有一张设置卡的区域：外壳 + 卡片。几张卡放在一起时用 SkeletonGroup 包多个 SkeletonSettings。 */
export function SkeletonSection({
  className,
  label,
  header = true,
  rows,
}: {
  rows?: number | SkeletonControl[];
  header?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonGroup label={label} className={["w-full space-y-3", className].filter(Boolean).join(" ")}>
      <SkeletonSettings rows={rows} header={header} />
    </SkeletonGroup>
  );
}

/** 表格里一格的占位形状，和 DataGrid 首次加载的占位行是同一套（见 vendor 的 table.js）。 */
export type SkeletonCell = "text" | "two-line" | "mark" | "icon" | "pill" | "switch" | "number" | "actions";

function CellShape({ shape, seed }: { shape: SkeletonCell; seed: number }) {
  const main = `${46 + ((seed * 7) % 4) * 10}%`;
  const sub = `${30 + ((seed * 5) % 4) * 9}%`;
  const two = (
    <span className="sn-sk-two">
      <i className="sn-sk" style={{ width: main }} />
      <i className="sn-sk sn-sk-sub" style={{ width: sub }} />
    </span>
  );
  return (
    <span className={shape === "number" ? "sn-sk-cell sn-sk-end" : "sn-sk-cell"}>
      {shape === "icon" ? <i className="sn-sk sn-sk-ico" style={{ width: 18 }} /> : null}
      {shape === "mark" ? <i className="sn-sk sn-sk-box" style={{ width: 16 }} /> : null}
      {shape === "icon" || shape === "two-line" ? two : null}
      {shape === "text" || shape === "mark" ? <i className="sn-sk" style={{ width: main }} /> : null}
      {shape === "number" ? <i className="sn-sk" style={{ width: 34 + (seed % 4) * 6 }} /> : null}
      {shape === "pill" ? <i className="sn-sk sn-sk-pill" style={{ width: 48 + (seed % 3) * 8 }} /> : null}
      {shape === "switch" ? <i className="sn-sk sn-sk-pill" style={{ width: 34 }} /> : null}
      {shape === "actions"
        ? [0, 1].map((index) => <i key={index} className="sn-sk sn-sk-box" style={{ width: 16 }} />)
        : null}
    </span>
  );
}

/** 不是 DataGrid 的列表（日志、记录、规则）的占位行；`columns` 是 grid 的列宽，和 `cells` 一一对应。 */
export function SkeletonRows({
  cells,
  columns,
  rows = 8,
  divided = true,
  className,
}: {
  cells: SkeletonCell[];
  /** `grid-template-columns` 的值。 */
  columns: string;
  rows?: number;
  divided?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={[
        "min-h-0 min-w-0 overflow-hidden [mask-image:linear-gradient(#000_45%,transparent)]",
        divided ? "divide-y divide-sn-line" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid items-center gap-4 py-3"
          style={{ gridTemplateColumns: columns }}
        >
          {cells.map((shape, index) => (
            <CellShape key={index} shape={shape} seed={row * 3 + index} />
          ))}
        </div>
      ))}
    </div>
  );
}
