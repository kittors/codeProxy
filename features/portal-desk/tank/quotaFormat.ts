import { formatCompactNumber, formatInteger, formatUsd } from "@code-proxy/domain";
import type { QuotaUnit } from "./quotaReadings";

/** 千位以上的金额不再带分，读数短一截。 */
const usd = (value: number, round: (value: number) => number) => {
  const whole = Math.abs(value) >= 1000;
  // 1e-9 抵掉浮点误差：13.8 * 100 是 1380.0000000000002，也可能是 1379.9999999999998。
  const rounded = whole ? round(value) : round(value * 100 + 1e-9) / 100;
  return formatUsd(rounded, { fractionDigits: whole ? 0 : 2 });
};

const count = (unit: QuotaUnit, value: number) =>
  unit === "tokens" ? formatCompactNumber(value) : formatInteger(value);

/** 还剩多少：往小了取，不多报。 */
export const formatLeft = (unit: QuotaUnit, value: number) =>
  unit === "usd" ? usd(value, Math.floor) : count(unit, Math.floor(value));

/** 用了多少、上限多少：四舍五入，和页面别处的同一个数对得上。 */
export const formatSpent = (unit: QuotaUnit, value: number) =>
  unit === "usd" ? usd(value, Math.round) : count(unit, Math.round(value));
