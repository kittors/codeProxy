import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart, PieChart, SankeyChart } from "echarts/charts";
import {
  AxisPointerComponent,
  GridComponent,
  LegendComponent,
  LegendScrollComponent,
  TooltipComponent,
} from "echarts/components";
import { LabelLayout, LegacyGridContainLabel } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";
import type { ECBasicOption } from "echarts/types/dist/shared";
import { useTheme } from "../theme/ThemeProvider";
import { chartPalette } from "./chartTheme";

// 按需注册面板实际用到的图表、组件与特性，避免把全量 ECharts（3D/地图/K线/日历等）打进 bundle。
// 注意：LegacyGridContainLabel 不可省略，ECharts 6 按需引入时 `grid.containLabel: true` 依赖它。
echarts.use([
  LineChart,
  BarChart,
  PieChart,
  SankeyChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  LegendScrollComponent,
  AxisPointerComponent,
  LabelLayout,
  LegacyGridContainLabel,
  CanvasRenderer,
]);

/**
 * 图表是 canvas 画出来的，读不到 CSS 的字体栈，echarts 默认退回系统 sans-serif——
 * 于是同一屏里图表文字和界面文字是两套字形。这里把 `--font-sans` 取出来喂给顶层
 * textStyle，凡是没单独指定 fontFamily 的图表组件都会继承它。
 */
const readSansFontFamily = (): string | undefined => {
  if (typeof document === "undefined") return undefined;
  const value = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim();
  return value || undefined;
};

export type EChartEvents = Record<string, (params: unknown, chart: unknown) => void>;

/** 加载遮罩：中性转圈 + 与内容区同色的半透明底，颜色取自 chartTheme。 */
const loadingOptionFor = (isDark: boolean, text: string) => {
  const palette = chartPalette(isDark);
  return {
    text,
    color: palette.primary,
    textColor: palette.ink2,
    maskColor: isDark ? "rgba(33, 33, 33, 0.6)" : "rgba(255, 255, 255, 0.64)",
    zlevel: 1,
  };
};

export type EChartProps = {
  option: ECBasicOption;
  className?: string;
  onEvents?: EChartEvents;
  notMerge?: boolean;
  replaceMerge?: string | string[];
  overflowVisible?: boolean;
  loading?: boolean;
  loadingText?: string;
  initialAnimationGuardMs?: number;
};

export function EChartRenderer({
  option,
  className,
  onEvents,
  notMerge = false,
  replaceMerge,
  overflowVisible = false,
  loading = false,
  loadingText = "",
  initialAnimationGuardMs = 0,
}: EChartProps) {
  const {
    state: { mode },
  } = useTheme();
  const isDark = mode === "dark";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastSizeRef = useRef<{ width: number; height: number } | null>(null);
  const pendingGuardedResizeRef = useRef<{ width: number; height: number } | null>(null);
  const guardedResizeTimerRef = useRef<number | null>(null);
  const readyTimersRef = useRef<number[]>([]);
  const initialAnimationGuardUntilRef = useRef(0);
  const didResizeOnceRef = useRef(false);
  const [hasMeasuredSize, setHasMeasuredSize] = useState(false);
  const [fontRevision, setFontRevision] = useState(0);

  /*
   * webfont 到位之前 canvas 已经用回退字体把文字画完了，而且 echarts 不会自己重画。
   * 等 document.fonts.ready 之后把版本号 +1，下面的 useMemo 会产出一个新的 option 引用，
   * 逼 echarts 重新排一次文字——否则首次访问会一直停在系统字体上，直到下次交互重绘。
   */
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts || fonts.status === "loaded") return;
    let cancelled = false;
    fonts.ready.then(() => {
      if (!cancelled) setFontRevision((current) => current + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const styledOption = useMemo(() => {
    const fontFamily = readSansFontFamily();
    const palette = chartPalette(isDark);
    const own = option as { textStyle?: Record<string, unknown>; backgroundColor?: unknown };
    return {
      ...option,
      // 图表都画在卡片上，默认透明；调用方写了背景才用调用方的。
      // 同时不引入 `echarts/theme/dark`（它会反向 require 全量 echarts），由 chartPalette 提供默认前景色。
      backgroundColor: own.backgroundColor ?? "transparent",
      // 调用方自己写的 textStyle 优先，这里只补默认字体与前景色。
      textStyle: {
        color: palette.ink2,
        ...(fontFamily ? { fontFamily } : {}),
        ...own.textStyle,
      },
    } as ECBasicOption;
    // fontRevision 只用来在字体就绪后触发重算，不参与 option 内容。
  }, [option, fontRevision, isDark]);

  const clearReadyTimers = () => {
    for (const timer of readyTimersRef.current) {
      window.clearTimeout(timer);
    }
    readyTimersRef.current = [];
  };

  const now = () => Date.now();

  const requestResize = (width: number, height: number) => {
    const container = containerRef.current;
    if (!container) return;

    lastSizeRef.current = { width, height };
    if (width > 0 && height > 0) {
      setHasMeasuredSize(true);
    }

    const guardUntil = initialAnimationGuardUntilRef.current;
    if (guardUntil > 0) {
      const remainingMs = guardUntil - now();
      if (remainingMs > 0) {
        pendingGuardedResizeRef.current = { width, height };
        if (guardedResizeTimerRef.current === null) {
          guardedResizeTimerRef.current = window.setTimeout(() => {
            guardedResizeTimerRef.current = null;
            const size = pendingGuardedResizeRef.current ?? lastSizeRef.current;
            pendingGuardedResizeRef.current = null;
            if (size) requestResize(size.width, size.height);
          }, remainingMs);
        }
        return;
      }
      initialAnimationGuardUntilRef.current = 0;
    }

    if (rafIdRef.current !== null) return;

    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;

      const instance = instanceRef.current;
      if (!instance) return;

      try {
        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;
        const chartWidth = instance.getWidth?.();
        const chartHeight = instance.getHeight?.();

        if (
          didResizeOnceRef.current &&
          typeof chartWidth === "number" &&
          typeof chartHeight === "number" &&
          Math.abs(chartWidth - containerWidth) < 1 &&
          Math.abs(chartHeight - containerHeight) < 1
        ) {
          return;
        }

        instance.resize?.({
          width: containerWidth,
          height: containerHeight,
          animation: { duration: 0 },
        });
        didResizeOnceRef.current = true;
      } catch {
        // 忽略 resize 异常（例如实例尚未就绪）
      }
    });
  };

  useEffect(() => {
    const guardMs = Math.max(0, initialAnimationGuardMs);
    if (guardMs > 0) {
      initialAnimationGuardUntilRef.current = now() + guardMs;
      pendingGuardedResizeRef.current = null;
      if (guardedResizeTimerRef.current !== null) {
        window.clearTimeout(guardedResizeTimerRef.current);
        guardedResizeTimerRef.current = null;
      }
      return;
    }

    initialAnimationGuardUntilRef.current = 0;
    if (guardedResizeTimerRef.current === null) return;

    window.clearTimeout(guardedResizeTimerRef.current);
    guardedResizeTimerRef.current = null;
    const size = pendingGuardedResizeRef.current ?? lastSizeRef.current;
    pendingGuardedResizeRef.current = null;
    if (size) requestResize(size.width, size.height);
  }, [initialAnimationGuardMs]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      requestResize(entry.contentRect.width, entry.contentRect.height);
    });

    observer.observe(element);
    const width = element.clientWidth;
    const height = element.clientHeight;
    if (width > 0 && height > 0) {
      requestResize(width, height);
    }
    return () => {
      observer.disconnect();
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (guardedResizeTimerRef.current !== null) {
        window.clearTimeout(guardedResizeTimerRef.current);
        guardedResizeTimerRef.current = null;
      }
      clearReadyTimers();
    };
  }, []);

  useEffect(() => {
    const handler = () => {
      const container = containerRef.current;
      if (!container) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width > 0 && height > 0) requestResize(width, height);
    };

    window.addEventListener("resize", handler, { passive: true });
    window.addEventListener("orientationchange", handler, { passive: true });

    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", handler, { passive: true });
    viewport?.addEventListener("scroll", handler, { passive: true });

    return () => {
      window.removeEventListener("resize", handler);
      window.removeEventListener("orientationchange", handler);
      viewport?.removeEventListener("resize", handler);
      viewport?.removeEventListener("scroll", handler);
    };
  }, []);

  // 初始化与释放 ECharts 实例；切换深浅主题时重建以对齐原先 ReactECharts 的主题重建语义。
  useEffect(() => {
    if (!hasMeasuredSize) return;
    const host = chartHostRef.current;
    if (!host) return;

    const instance = echarts.init(host);
    instanceRef.current = instance;
    didResizeOnceRef.current = false;

    const container = containerRef.current;
    clearReadyTimers();
    if (container) {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width > 0 && height > 0) {
        readyTimersRef.current.push(
          window.setTimeout(() => {
            requestResize(container.clientWidth, container.clientHeight);
          }, 60),
          window.setTimeout(() => {
            requestResize(container.clientWidth, container.clientHeight);
          }, 240),
          window.setTimeout(() => {
            requestResize(container.clientWidth, container.clientHeight);
          }, 500),
        );
      } else {
        const size = lastSizeRef.current;
        if (size) requestResize(size.width, size.height);
      }
    }

    return () => {
      clearReadyTimers();
      instanceRef.current = null;
      didResizeOnceRef.current = false;
      try {
        instance.dispose();
      } catch {
        // ignore dispose errors on torn-down nodes
      }
    };
  }, [hasMeasuredSize, mode]);

  // 同步图表配置（首次挂载与每次更新共用同一路径）。
  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    try {
      instance.setOption(styledOption, { notMerge, replaceMerge });
    } catch {
      // ignore setOption errors if instance was disposed mid-frame
    }
  }, [hasMeasuredSize, mode, styledOption, notMerge, replaceMerge]);

  // 同步加载遮罩状态。
  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    try {
      if (loading) {
        instance.showLoading(loadingOptionFor(isDark, loadingText));
      } else {
        instance.hideLoading();
      }
    } catch {
      // ignore
    }
  }, [hasMeasuredSize, loading, loadingText, isDark]);

  // 绑定与清理图表交互事件。
  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || !onEvents) return;
    const entries = Object.entries(onEvents).filter(
      (entry): entry is [string, (params: unknown, chart: unknown) => void] =>
        typeof entry[1] === "function",
    );
    const wrapped = entries.map(([eventName, handler]) => {
      const listener = (params: unknown) => handler(params, instance);
      instance.on(eventName, listener);
      return [eventName, listener] as const;
    });
    return () => {
      for (const [eventName, listener] of wrapped) {
        try {
          instance.off(eventName, listener);
        } catch {
          // ignore
        }
      }
    };
  }, [hasMeasuredSize, mode, onEvents]);

  return (
    <div
      ref={containerRef}
      className={[
        "relative w-full min-w-0",
        overflowVisible ? "overflow-visible" : "overflow-hidden",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {hasMeasuredSize ? (
        <div
          ref={chartHostRef}
          style={{ height: "100%", width: "100%" }}
          className="h-full w-full"
        />
      ) : null}
    </div>
  );
}
