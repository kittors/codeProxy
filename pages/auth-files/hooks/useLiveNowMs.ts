import { useLiveNow } from "@code-proxy/ui";

/**
 * 当前时间（薄适配 `@code-proxy/ui` 共享周期时钟）：同 `intervalMs` 的倒计时组件共享同一个定时器，
 * `active` 为 false 时不建定时器并返回挂载时刻快照。
 */
export function useLiveNowMs(intervalMs = 1000, active = true): number {
  return useLiveNow(active, intervalMs);
}
