import { isRecord } from "./response";

/**
 * 分时段的倍率按服务器的钟点算，不按看的人的电脑。后端在能力声明里给出它和 UTC 差几分钟；没给就是
 * 不支持分时段的旧后端。整个部署只有一个时区，所以记一份就够，不必一层层往下传。
 */
let offsetMinutes: number | null = null;

export const rememberBillingClock = (capabilities: unknown): void => {
  if (!isRecord(capabilities) || capabilities["rate-schedules"] !== true) return;
  const offset = capabilities["rate-utc-offset-minutes"];
  offsetMinutes = typeof offset === "number" && Number.isFinite(offset) ? offset : 0;
};

/** 单测用：回到还没读过后端的样子。 */
export const forgetBillingClock = (): void => {
  offsetMinutes = null;
};

export const supportsRateSchedules = (): boolean => offsetMinutes !== null;

/** 服务器现在是星期几（1 是周一、7 是周日）、几点几分（零点起的分钟数）。 */
export const billingClockNow = (at: number = Date.now()): { day: number; minute: number } => {
  const shifted = new Date(at + (offsetMinutes ?? 0) * 60_000);
  return { day: shifted.getUTCDay() || 7, minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() };
};

/** 「UTC+8」：写在时段旁边，说明钟点按哪里的算。 */
export const billingClockZone = (): string => {
  const offset = offsetMinutes ?? 0;
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;
  return `UTC${offset < 0 ? "-" : "+"}${hours}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
};
