/** 系统监控与节点视图共用的数值格式，统一委托 @code-proxy/domain。 */
import {
  formatByteRate,
  formatBytes as formatDomainBytes,
  formatDuration,
  formatDurationMs,
} from "@code-proxy/domain";

export function formatBytes(bytes: number): string {
  return formatDomainBytes(bytes);
}

export function formatRate(bps: number): string {
  return formatByteRate(bps);
}

export function formatUptime(s: number): string {
  return formatDuration(s, { style: "short" });
}

export function formatMs(ms: number): string {
  return formatDurationMs(ms, { fixedSecondsDigits: 2 });
}
