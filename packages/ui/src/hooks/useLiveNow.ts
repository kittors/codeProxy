import { useCallback, useRef, useSyncExternalStore } from "react";

interface ClockBucket {
  now: number;
  timer: ReturnType<typeof setInterval> | undefined;
  listeners: Set<() => void>;
}

const clockBuckets = new Map<number, ClockBucket>();
const idleSubscribe = () => () => {};

function subscribeBucket(intervalMs: number, listener: () => void): () => void {
  let bucket = clockBuckets.get(intervalMs);
  if (!bucket) {
    bucket = {
      now: Date.now(),
      timer: undefined,
      listeners: new Set(),
    };
    clockBuckets.set(intervalMs, bucket);
  }
  bucket.listeners.add(listener);
  if (bucket.timer === undefined) {
    bucket.now = Date.now();
    bucket.timer = setInterval(() => {
      const current = clockBuckets.get(intervalMs);
      if (!current) return;
      current.now = Date.now();
      for (const notify of current.listeners) notify();
    }, intervalMs);
  }
  return () => {
    const current = clockBuckets.get(intervalMs);
    if (!current) return;
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      if (current.timer !== undefined) {
        clearInterval(current.timer);
        current.timer = undefined;
      }
      clockBuckets.delete(intervalMs);
    }
  };
}

/**
 * 全站共享周期时钟：相同 `intervalMs` 的所有订阅组件共用一个 `setInterval`，
 * 仅重渲染订阅文本节点，零订阅时自动停止定时器；`active === false` 时保持挂载时刻快照不变。
 */
export function useLiveNow(active = true, intervalMs = 1000): number {
  const mountNowRef = useRef<number | null>(null);
  if (mountNowRef.current === null) {
    mountNowRef.current = Date.now();
  }

  const subscribe = useCallback(
    (listener: () => void) =>
      active ? subscribeBucket(intervalMs, listener) : idleSubscribe(),
    [active, intervalMs],
  );

  const getSnapshot = useCallback(() => {
    if (!active) return mountNowRef.current as number;
    return clockBuckets.get(intervalMs)?.now ?? (mountNowRef.current as number);
  }, [active, intervalMs]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
