/**
 * 紧凑数字：1234 → 1.2K，60625 → 60.6K。和监控中心同一种写法，但功能模块之间不能互相引用，
 * 所以这里自带一份。
 */
export const formatCompact = (value: number): string => {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  const compact = (divisor: number, suffix: string) => {
    const fixed = (value / divisor).toFixed(1);
    return `${fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed}${suffix}`;
  };
  if (abs >= 1_000_000_000) return compact(1_000_000_000, "B");
  if (abs >= 1_000_000) return compact(1_000_000, "M");
  if (abs >= 1_000) return compact(1_000, "K");
  return Math.round(value).toLocaleString();
};
