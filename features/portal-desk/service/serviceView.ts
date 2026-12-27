import type { ServicePool, ServiceState, ServiceStatus, ServiceVendor } from "../data/serviceStatusApi";

/** 商标名不翻译；other 是后端归不了类的上游，用文案。 */
const VENDOR_NAMES: Record<string, string> = {
  openai: "OpenAI",
  claude: "Claude",
  gemini: "Gemini",
  grok: "Grok",
  deepseek: "DeepSeek",
  qwen: "Qwen",
  kimi: "Kimi",
  glm: "GLM",
  minimax: "MiniMax",
};

export const vendorName = (id: string): string | null => VENDOR_NAMES[id] ?? null;

export type PoolWindow = "short" | "week" | "month" | "other";

/** 池窗口的名字：上游叫法各不相同，对用户只说「5 小时」「本周」「本月」。 */
export function poolWindow(pool: Pick<ServicePool, "window_key" | "window_seconds">): PoolWindow {
  const hours = pool.window_seconds / 3600;
  if (hours > 0 && hours <= 12) return "short";
  if (hours > 12 && hours <= 24 * 8) return "week";
  if (hours > 24 * 8) return "month";
  if (/5h|five_hour/.test(pool.window_key)) return "short";
  if (/week|seven_day/.test(pool.window_key)) return "week";
  if (/month/.test(pool.window_key)) return "month";
  return "other";
}

/** 这一家账号池里最紧的窗口：它决定现在还能接多少请求。 */
export const tightestPool = (vendor: ServiceVendor): ServicePool | null =>
  vendor.pools?.length
    ? vendor.pools.reduce((least, pool) => (pool.remaining_percent < least.remaining_percent ? pool : least))
    : null;

export type PoolTone = "ok" | "low" | "out";
export const poolTone = (percent: number): PoolTone => (percent >= 40 ? "ok" : percent >= 12 ? "low" : "out");

const RANK: Record<ServiceState, number> = { down: 0, degraded: 1, operational: 2, idle: 3 };

/** 出问题的排最前面，其余保持后端的顺序（按请求量）。 */
export const sortVendors = (vendors: readonly ServiceVendor[]): ServiceVendor[] =>
  vendors
    .map((vendor, index) => ({ vendor, index }))
    .sort((a, b) => RANK[a.vendor.state] - RANK[b.vendor.state] || a.index - b.index)
    .map((item) => item.vendor);

export function overallState(status: ServiceStatus | null): ServiceState | null {
  if (!status?.enabled) return null;
  return status.state ?? null;
}

export interface ServiceHeadline {
  kind: "ok" | "idle" | "some-slow" | "some-down" | "all-down";
  /** 出问题的厂商 id，写进标题里。 */
  vendors: string[];
}

export function serviceHeadline(status: ServiceStatus): ServiceHeadline {
  const vendors = status.vendors ?? [];
  const down = vendors.filter((vendor) => vendor.state === "down").map((vendor) => vendor.id);
  const slow = vendors.filter((vendor) => vendor.state === "degraded").map((vendor) => vendor.id);
  if (down.length > 0) {
    const working = vendors.some((vendor) => vendor.state === "operational" || vendor.state === "degraded");
    return { kind: working ? "some-down" : "all-down", vendors: down };
  }
  if (slow.length > 0) return { kind: "some-slow", vendors: slow };
  const known = vendors.some((vendor) => vendor.state === "operational");
  return { kind: known ? "ok" : "idle", vendors: [] };
}
