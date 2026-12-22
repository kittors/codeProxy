import { formatCompactNumber } from "@code-proxy/domain";

export const formatCompact = (value: number): string =>
  formatCompactNumber(value, {
    threshold: 1_000,
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
    standardMaximumFractionDigits: 0,
  });

export const formatLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatMonthDay = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month}/${day}`;
};
