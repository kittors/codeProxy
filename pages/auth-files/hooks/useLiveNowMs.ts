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
 * 当前时间；同 `intervalMs` 的倒计时组件共享同一个定时器，每隔 `intervalMs` 只让订阅它的小组件
 * 同步重渲染一次，不牵动整页，也避免 N 张卡片并排建 N 个 `setInterval`。
 *
 * 页面级的 `nowMs`（useAuthFilesStatusState）只在开了额度自动刷新时才走表，而这个开关默认是关的：
 * 关着的时候它停在页面打开的那一刻。天、小时量级的文案不在乎，几十秒的冷却倒计时在乎——
 * 用它的话「剩余 1m 30s」会一直停在 1m 30s。倒计时因此订阅这个共享时钟。
 *
 * `active` 为 false 时不建定时器，返回的是挂载那一刻的时间；它应当在组件的整个生命周期里保持不变。
 */
export function useLiveNowMs(intervalMs = 1000, active = true): number {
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
