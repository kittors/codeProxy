import { useCallback, useEffect, useMemo, useRef, useState, type RefObject, type UIEvent } from "react";

/** 选项超过该阈值时自动切换虚拟滚动，避免海量 DOM 节点卡顿。 */
export const SELECT_VIRTUALIZE_THRESHOLD = 40;

const FALLBACK_VIEWPORT_HEIGHT = 260;
const ROW_GAP = 2;

export interface VirtualSelectRow {
  index: number;
  start: number;
  size: number;
}

export interface UseVirtualSelectListOptions {
  enabled: boolean;
  count: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  estimateSize: number;
  overscan?: number;
  activeIndex?: number;
  threshold?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}

/** 二分定位首个底部进入 [target] 的行下标。 */
function findStartIndex(offsets: Float64Array, count: number, target: number): number {
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (offsets[mid + 1] <= target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

/**
 * 零依赖轻量动态行高虚拟滚动引擎：
 * - 避免将大型虚拟滚动依赖静态打包进首屏 `index` 入口 chunk；
 * - 支持真实浏览器动态测高与 jsdom 无布局环境回退（260px 可视高度）；
 * - 内置键盘 activeIndex 自动滚入视口与滚动触底自动加载更多。
 */
export function useVirtualSelectList({
  enabled,
  count,
  scrollRef,
  estimateSize,
  overscan = 8,
  activeIndex = -1,
  threshold = SELECT_VIRTUALIZE_THRESHOLD,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: UseVirtualSelectListOptions) {
  const virtualized = enabled && count >= threshold;
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(FALLBACK_VIEWPORT_HEIGHT);
  const [measureVersion, setMeasureVersion] = useState(0);
  const measuredHeightsRef = useRef<Map<number, number>>(new Map());
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setScrollTop(0);
      measuredHeightsRef.current.clear();
    }
  }, [enabled]);

  useEffect(() => {
    // 列表条数收缩或切换数据源时清理失效行高缓存。
    const map = measuredHeightsRef.current;
    let changed = false;
    for (const key of map.keys()) {
      if (key >= count) {
        map.delete(key);
        changed = true;
      }
    }
    if (changed) setMeasureVersion((v) => v + 1);
  }, [count]);

  useEffect(() => {
    if (!virtualized) return undefined;
    const el = scrollRef.current;
    if (!el) return undefined;

    const syncHeight = () => {
      const h = el.getBoundingClientRect().height || el.clientHeight;
      setViewportHeight(h > 0 ? h : FALLBACK_VIEWPORT_HEIGHT);
    };
    syncHeight();

    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRef, virtualized]);

  useEffect(
    () => () => {
      if (rafRef.current !== null && typeof window !== "undefined") {
        window.cancelAnimationFrame(rafRef.current);
      }
    },
    [],
  );

  const offsets = useMemo(() => {
    const arr = new Float64Array(count + 1);
    if (!virtualized || count === 0) return arr;
    const measured = measuredHeightsRef.current;
    let cursor = 0;
    for (let i = 0; i < count; i += 1) {
      arr[i] = cursor;
      const h = measured.get(i) ?? estimateSize;
      cursor += h + (i < count - 1 ? ROW_GAP : 0);
    }
    arr[count] = cursor;
    return arr;
    // measureVersion 用于在行高更新后重算前缀和
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, estimateSize, measureVersion, virtualized]);

  const totalSize = virtualized ? offsets[count] : 0;

  const virtualItems = useMemo<VirtualSelectRow[]>(() => {
    if (!virtualized || count === 0) return [];
    const safeTop = Math.max(0, Math.min(scrollTop, totalSize));
    const startRaw = findStartIndex(offsets, count, safeTop);
    const endRaw = findStartIndex(offsets, count, safeTop + viewportHeight);
    const start = Math.max(0, startRaw - overscan);
    const end = Math.min(count - 1, endRaw + overscan);
    const measured = measuredHeightsRef.current;
    const rows: VirtualSelectRow[] = [];
    for (let i = start; i <= end; i += 1) {
      rows.push({
        index: i,
        start: offsets[i],
        size: measured.get(i) ?? estimateSize,
      });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, estimateSize, measureVersion, offsets, overscan, scrollTop, totalSize, viewportHeight, virtualized]);

  const measureElement = useCallback(
    (node: Element | null) => {
      if (!virtualized || !node) return;
      const rawIdx = node.getAttribute("data-index");
      if (rawIdx == null) return;
      const idx = Number.parseInt(rawIdx, 10);
      if (!Number.isFinite(idx) || idx < 0) return;
      const height = node.getBoundingClientRect().height;
      if (height <= 0) return;
      const prev = measuredHeightsRef.current.get(idx);
      if (prev === undefined || Math.abs(prev - height) > 0.5) {
        measuredHeightsRef.current.set(idx, height);
        if (rafRef.current === null && typeof window !== "undefined") {
          rafRef.current = window.requestAnimationFrame(() => {
            rafRef.current = null;
            setMeasureVersion((v) => v + 1);
          });
        }
      }
    },
    [virtualized],
  );

  useEffect(() => {
    if (!virtualized || activeIndex < 0 || activeIndex >= count) return;
    const el = scrollRef.current;
    if (!el || el.clientHeight <= 0) return;
    const itemTop = offsets[activeIndex];
    const itemHeight = measuredHeightsRef.current.get(activeIndex) ?? estimateSize;
    const itemBottom = itemTop + itemHeight;
    if (itemTop < el.scrollTop) {
      el.scrollTop = itemTop;
      setScrollTop(itemTop);
    } else if (itemBottom > el.scrollTop + el.clientHeight) {
      const nextTop = Math.max(0, itemBottom - el.clientHeight);
      el.scrollTop = nextTop;
      setScrollTop(nextTop);
    }
  }, [activeIndex, count, estimateSize, offsets, scrollRef, virtualized]);

  const handleScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      const el = event.currentTarget;
      if (virtualized) {
        setScrollTop(el.scrollTop);
      }
      if (!hasMore || loadingMore || !onLoadMore) return;
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (remaining <= 80) {
        onLoadMore();
      }
    },
    [hasMore, loadingMore, onLoadMore, virtualized],
  );

  const virtualizer = useMemo(() => ({ measureElement }), [measureElement]);

  return {
    virtualized,
    virtualizer,
    virtualItems,
    totalSize,
    handleScroll,
  };
}
