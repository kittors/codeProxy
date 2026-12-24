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

export function formatUptime(s: number, locale = "en"): string {
  const total = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0));
  const normalized = locale.toLowerCase();
  if (normalized.startsWith("zh")) {
    const days = Math.floor(total / 86_400);
    const hours = Math.floor((total % 86_400) / 3_600);
    const minutes = Math.floor((total % 3_600) / 60);
    const secs = total % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days} 天`);
    if (hours > 0) parts.push(`${hours} 小时`);
    if (minutes > 0) parts.push(`${minutes} 分`);
    if (parts.length === 0) parts.push(`${secs} 秒`);
    return parts.join(" ");
  }
  if (normalized.startsWith("ru")) {
    return formatDuration(total, { style: "long", locale: "ru" });
  }
  return formatDuration(total, { style: "short" });
}

export function formatMs(ms: number): string {
  return formatDurationMs(ms, { fixedSecondsDigits: 2 });
}
