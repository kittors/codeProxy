import { formatCompactNumber } from "@code-proxy/domain";

/** 紧凑数字：1234 → 1.2K，60625 → 60.6K，统一走 @code-proxy/domain。 */
export const formatCompact = (value: number): string =>
  formatCompactNumber(value, {
    threshold: 1_000,
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
    standardMaximumFractionDigits: 0,
  });
