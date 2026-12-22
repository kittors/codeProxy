export const DEFAULT_NUMBER_LOCALE = "en-US";

export type CompactNumberUnit = {
  value: number;
  suffix: string;
};

export type CompactNumberParts = {
  value: number;
  displayValue: number;
  suffix: string;
  text: string;
  compact: boolean;
};

export type CompactNumberOptions = {
  locale?: string;
  units?: CompactNumberUnit[];
  threshold?: number;
  maximumFractionDigits?: number;
  minimumFractionDigits?: number;
  standardMaximumFractionDigits?: number;
  standardMinimumFractionDigits?: number;
};

export type NumberFormatOptions = {
  locale?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  useGrouping?: boolean;
};

export type IntegerFormatOptions = {
  locale?: string;
  useGrouping?: boolean;
};

export type FixedNumberOptions = {
  locale?: string;
  fractionDigits?: number;
  useGrouping?: boolean;
};

export type UsdFormatOptions = {
  locale?: string;
  /** Force an exact number of decimal places (e.g. 2 for billing, 4 for fixed cost tables). */
  fractionDigits?: number;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  useGrouping?: boolean;
  /** Include the currency symbol prefix. Defaults to true. */
  symbol?: boolean;
  /** Currency symbol prefix. Defaults to "$". */
  currencySymbol?: string;
  /** Show "<{symbol}{floorLabel}" for non-zero values smaller than `floor`. */
  floor?: number;
  floorLabel?: string;
  /** Use whole units (0 decimal places) when |value| >= wholeThreshold. */
  wholeThreshold?: number;
};

export type PercentFormatOptions = {
  locale?: string;
  /** Decimal digits after the point. Defaults to 1. */
  digits?: number;
  /** Treat input as a 0–1 ratio and multiply by 100. */
  ratio?: boolean;
  /** Clamp the percentage value to [0, 100]. */
  clamp?: boolean;
  /** Trim trailing decimal zeros (e.g. 12.0% -> 12%). */
  trimTrailingZero?: boolean;
  /** Prefix with +, −, or ±. */
  signed?: boolean;
  /** Round down instead of half-up so 99.96% never displays as 100.0%. */
  floorDown?: boolean;
};

export type DurationMsOptions = {
  /** Render (0, 1) ms as "<1ms". */
  subMs?: boolean;
  /** Axis-friendly compact format (0, 850ms, 12.3s, 2.1m). */
  compact?: boolean;
  /** Keep two decimals for all values >= 1s (e.g. 12.34s). */
  fixedSecondsDigits?: number;
  /** Trim trailing zeros in seconds (e.g. 1.00s -> 1s). */
  trimTrailingZero?: boolean;
  /** Roll >= 60m into hours (e.g. 1h 02m). */
  includeHours?: boolean;
  /** Roll >= 60m into decimal hours (e.g. 1.5h) when using compact unit scaling. */
  decimalMinutesAndHours?: boolean;
  /** Insert a space before the unit (e.g. "2.3 s"). */
  space?: boolean;
};

export type DurationOptions = {
  locale?: string;
  /** "short" emits "4d 15h"; "long" emits localized text like "4 天 15 小时". */
  style?: "short" | "long";
  /** Maximum number of non-zero units to display. */
  maxUnits?: number;
  /** Include seconds when formatting durations >= 1m. */
  includeSeconds?: boolean;
  /** Always include seconds even if 0 (used by countdown timers). */
  alwaysIncludeSeconds?: boolean;
  /** Keep a zero minor unit for two-part short ages (e.g. "1h 0m", "2d 0h"). */
  keepZeroSubunit?: boolean;
  /** Format in a single fixed unit instead of rolling up (e.g. "43h" instead of "1d"). */
  unit?: "d" | "h" | "m" | "s";
};

export type BytesFormatOptions = {
  /** Unit base: 1024 (binary, default) or 1000 (decimal, e.g. docker sizes). */
  base?: 1024 | 1000;
  units?: readonly string[];
  /** Decimal digits for units above bytes. Defaults to 1. */
  fractionDigits?: number;
  /** Insert a space between number and unit. Defaults to true. */
  space?: boolean;
  /** Trim trailing ".0". Defaults to false. */
  trimTrailingZero?: boolean;
};

export type ByteRateFormatOptions = {
  /** Short format for narrow cards (e.g. "61B", "78.6K", "1.2M"). */
  short?: boolean;
};

export type RateFormatOptions = {
  locale?: string;
  /** Optional suffix appended to the formatted number (e.g. " t/s"). */
  unit?: string;
  /** Trim trailing decimal zeros on values < 10. */
  trimTrailingZero?: boolean;
  /** Switch to compact notation (K/M/B) at or above this threshold. */
  compactThreshold?: number;
  /** Keep integer precision at >= 100 (default true). */
  roundAbove100?: boolean;
};

export type UsageMetricFormatOptions = {
  locale?: string;
};

export type UsageMetricVariant = "number" | "currency";

export const USAGE_METRIC_COMPACT_OPTIONS = {
  threshold: 10_000,
  maximumFractionDigits: 1,
  standardMaximumFractionDigits: 0,
} satisfies CompactNumberOptions;

export const USAGE_COST_COMPACT_OPTIONS = {
  threshold: 10_000,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  standardMinimumFractionDigits: 4,
  standardMaximumFractionDigits: 4,
} satisfies CompactNumberOptions;

const DEFAULT_COMPACT_UNITS: CompactNumberUnit[] = [
  { value: 1, suffix: "" },
  { value: 1_000, suffix: "K" },
  { value: 1_000_000, suffix: "M" },
  { value: 1_000_000_000, suffix: "B" },
  { value: 1_000_000_000_000, suffix: "T" },
  { value: 1_000_000_000_000_000, suffix: "P" },
  { value: 1_000_000_000_000_000_000, suffix: "E" },
];

const DEFAULT_BINARY_BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

const toFiniteNumber = (value: number | null | undefined): number => {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return 0;
  return num;
};

const isZeroFormatted = (text: string): boolean => /^0(?:\.0+)?$/.test(text.replaceAll(",", ""));

const trimZeros = (text: string): string =>
  text.includes(".") ? text.replace(/\.?0+$/, "") : text;

const formatNumberWithOptions = (
  value: number,
  locale: string | undefined,
  minimumFractionDigits: number,
  maximumFractionDigits: number,
  useGrouping = true,
) =>
  value.toLocaleString(locale ?? DEFAULT_NUMBER_LOCALE, {
    minimumFractionDigits,
    maximumFractionDigits,
    useGrouping,
  });

export function formatNumber(
  value: number | null | undefined,
  options: NumberFormatOptions = {},
): string {
  const num = toFiniteNumber(value);
  const minimumFractionDigits = options.minimumFractionDigits ?? 0;
  const maximumFractionDigits = Math.max(
    minimumFractionDigits,
    options.maximumFractionDigits ?? 2,
  );
  const absFormatted = formatNumberWithOptions(
    Math.abs(num),
    options.locale,
    minimumFractionDigits,
    maximumFractionDigits,
    options.useGrouping ?? true,
  );
  if (num < 0 && !isZeroFormatted(absFormatted)) return `-${absFormatted}`;
  return absFormatted;
}

export function formatInteger(
  value: number | null | undefined,
  options: IntegerFormatOptions = {},
): string {
  const rounded = Math.round(toFiniteNumber(value));
  const normalized = rounded === 0 ? 0 : rounded;
  return formatNumberWithOptions(
    normalized,
    options.locale,
    0,
    0,
    options.useGrouping ?? true,
  );
}

export function formatFixedNumber(
  value: number | null | undefined,
  options: FixedNumberOptions = {},
): string {
  const num = toFiniteNumber(value);
  const fractionDigits = options.fractionDigits ?? 2;
  const absFormatted = formatNumberWithOptions(
    Math.abs(num),
    options.locale,
    fractionDigits,
    fractionDigits,
    options.useGrouping ?? true,
  );
  if (num < 0 && !isZeroFormatted(absFormatted)) return `-${absFormatted}`;
  return absFormatted;
}

export function getCompactNumberParts(
  value: number | null | undefined,
  options: CompactNumberOptions = {},
): CompactNumberParts {
  const num = toFiniteNumber(value);
  const abs = Math.abs(num);
  const threshold = options.threshold ?? 1_000;
  const units = [...(options.units ?? DEFAULT_COMPACT_UNITS)].sort((a, b) => a.value - b.value);
  const fallbackUnit = units[0] ?? { value: 1, suffix: "" };
  let unitIndex = 0;

  if (abs >= threshold) {
    for (let i = units.length - 1; i >= 0; i -= 1) {
      if (abs >= units[i].value) {
        unitIndex = i;
        break;
      }
    }
  }

  let unit = units[unitIndex] ?? fallbackUnit;
  let compact = unit.value > 1;
  const maxCompactDigits = options.maximumFractionDigits ?? 1;
  const minCompactDigits = options.minimumFractionDigits ?? 0;

  // Carry over when rounding pushes a value to the next unit (e.g. 999,960 -> 1M instead of 1000K).
  if (compact && unitIndex < units.length - 1) {
    const nextUnit = units[unitIndex + 1];
    const ratio = nextUnit.value / unit.value;
    const roundedScaled = Number(
      formatNumberWithOptions(
        abs / unit.value,
        DEFAULT_NUMBER_LOCALE,
        minCompactDigits,
        maxCompactDigits,
        false,
      ),
    );
    if (Number.isFinite(roundedScaled) && roundedScaled >= ratio) {
      unitIndex += 1;
      unit = nextUnit;
      compact = unit.value > 1;
    }
  }

  const displayAbs = compact ? abs / unit.value : abs;
  const displayValue = num < 0 ? -displayAbs : displayAbs;
  const maximumFractionDigits = compact
    ? maxCompactDigits
    : (options.standardMaximumFractionDigits ?? 0);
  const minimumFractionDigits = compact
    ? minCompactDigits
    : (options.standardMinimumFractionDigits ?? 0);
  const absFormatted = formatNumberWithOptions(
    displayAbs,
    options.locale,
    minimumFractionDigits,
    Math.max(minimumFractionDigits, maximumFractionDigits),
  );
  const sign = num < 0 && !isZeroFormatted(absFormatted) ? "-" : "";

  return {
    value: num,
    displayValue,
    suffix: unit.suffix,
    compact,
    text: `${sign}${absFormatted}${unit.suffix}`,
  };
}

export function formatCompactNumber(
  value: number | null | undefined,
  options: CompactNumberOptions = {},
): string {
  return getCompactNumberParts(value, {
    standardMaximumFractionDigits: 2,
    ...options,
  }).text;
}

/**
 * Unified USD formatter:
 * - 0 / non-finite -> "$0.00"
 * - |value| >= 1   -> 2 decimal places with en-US thousands separators ("$3,818.92")
 * - 0 < |value| < 1 -> 2 to 4 decimal places ("$0.0528", "$0.0004")
 * - Negative sign precedes the currency symbol ("-$12.35").
 */
export function formatUsd(
  value: number | null | undefined,
  options: UsdFormatOptions = {},
): string {
  const num = toFiniteNumber(value);
  const abs = Math.abs(num);
  const currencySymbol = options.currencySymbol ?? "$";
  const prefix = options.symbol === false ? "" : currencySymbol;
  const useGrouping = options.useGrouping ?? true;

  if (options.floor !== undefined && abs > 0 && abs < options.floor) {
    const sign = num < 0 ? "-" : "";
    const label = options.floorLabel ?? `${prefix}${options.floor}`;
    return `${sign}<${label}`;
  }

  let minDigits: number;
  let maxDigits: number;

  if (options.fractionDigits !== undefined) {
    minDigits = options.fractionDigits;
    maxDigits = options.fractionDigits;
  } else if (options.wholeThreshold !== undefined && abs >= options.wholeThreshold) {
    minDigits = 0;
    maxDigits = 0;
  } else if (options.minimumFractionDigits !== undefined || options.maximumFractionDigits !== undefined) {
    minDigits = options.minimumFractionDigits ?? 0;
    maxDigits = Math.max(minDigits, options.maximumFractionDigits ?? 4);
  } else if (abs === 0 || abs >= 1) {
    minDigits = 2;
    maxDigits = 2;
  } else {
    minDigits = 2;
    maxDigits = 4;
  }

  const formattedAbs = formatNumberWithOptions(
    abs,
    options.locale,
    minDigits,
    maxDigits,
    useGrouping,
  );
  const sign = num < 0 && !isZeroFormatted(formattedAbs) ? "-" : "";
  return `${sign}${prefix}${formattedAbs}`;
}

export function formatCnyCents(
  cents: number | null | undefined,
  options: { locale?: string } = {},
): string {
  return formatUsd(toFiniteNumber(cents) / 100, {
    currencySymbol: "¥",
    fractionDigits: 2,
    locale: options.locale,
  });
}

export function formatCompactUsd(
  value: number | null | undefined,
  options: CompactNumberOptions = {},
): string {
  const num = toFiniteNumber(value);
  const parts = getCompactNumberParts(num, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...options,
  });
  if (parts.compact) {
    const sign = parts.text.startsWith("-") ? "-" : "";
    const body = sign ? parts.text.slice(1) : parts.text;
    return `${sign}$${body}`;
  }
  if (
    options.standardMinimumFractionDigits !== undefined ||
    options.standardMaximumFractionDigits !== undefined
  ) {
    const sign = parts.text.startsWith("-") ? "-" : "";
    const body = sign ? parts.text.slice(1) : parts.text;
    return `${sign}$${body}`;
  }
  return formatUsd(num, { locale: options.locale });
}

export function formatPercent(
  value: number | null | undefined,
  options: PercentFormatOptions = {},
): string {
  const raw = toFiniteNumber(value);
  let pct = options.ratio ? raw * 100 : raw;
  if (options.clamp) pct = Math.min(100, Math.max(0, pct));
  const digits = options.digits ?? 1;
  if (options.floorDown) {
    const factor = 10 ** digits;
    pct = Math.floor(pct * factor) / factor;
  }
  const abs = Math.abs(pct);
  let text = formatNumberWithOptions(abs, options.locale, digits, digits, false);
  if (options.trimTrailingZero) text = trimZeros(text);
  if (options.signed) {
    const sign = pct > 0 ? "+" : pct < 0 ? "−" : "±";
    return `${sign}${text}%`;
  }
  const sign = pct < 0 && !isZeroFormatted(text) ? "-" : "";
  return `${sign}${text}%`;
}

export function formatRate(
  value: number | null | undefined,
  options: RateFormatOptions = {},
): string {
  const num = toFiniteNumber(value);
  const abs = Math.abs(num);
  const unit = options.unit ?? "";
  if (options.compactThreshold !== undefined && abs >= options.compactThreshold) {
    return `${formatCompactNumber(num, {
      threshold: options.compactThreshold,
      maximumFractionDigits: 1,
      standardMaximumFractionDigits: 0,
      locale: options.locale,
    })}${unit}`;
  }
  if (abs >= 1000) return `${formatInteger(num, { locale: options.locale })}${unit}`;
  if ((options.roundAbove100 ?? true) && abs >= 100) {
    return `${formatInteger(num, { locale: options.locale })}${unit}`;
  }
  if (abs >= 10) {
    const text = formatFixedNumber(num, { locale: options.locale, fractionDigits: 1 });
    return `${options.trimTrailingZero ? trimZeros(text) : text}${unit}`;
  }
  if (abs === 0) {
    return `${options.trimTrailingZero ? "0" : formatFixedNumber(0, { locale: options.locale, fractionDigits: 2 })}${unit}`;
  }
  const digits = options.trimTrailingZero && abs >= 1 ? 1 : 2;
  const text = formatFixedNumber(num, { locale: options.locale, fractionDigits: digits });
  return `${options.trimTrailingZero ? trimZeros(text) : text}${unit}`;
}

export function formatPerMinuteValue(value: number): string {
  return formatRate(value);
}

/**
 * Duration from milliseconds. Rounds at the target precision before switching
 * units so values never render as "1000ms" or "1m 60s".
 */
export function formatDurationMs(
  ms: number | null | undefined,
  options: DurationMsOptions = {},
): string {
  const value = Math.max(0, toFiniteNumber(ms));
  const sep = options.space ? " " : "";
  if (options.compact && value === 0) return "0";
  if (options.subMs && value > 0 && value < 1) return `<1${sep}ms`;
  if (Math.round(value) < 1_000) return `${Math.round(value)}${sep}ms`;

  const seconds = value / 1_000;
  if (options.fixedSecondsDigits !== undefined) {
    const text = seconds.toFixed(options.fixedSecondsDigits);
    return `${options.trimTrailingZero ? trimZeros(text) : text}${sep}s`;
  }
  if (options.decimalMinutesAndHours) {
    if (value < 60_000) return `${trimZeros(seconds.toFixed(1))}${sep}s`;
    if (!options.compact && value >= 3_600_000) {
      return `${trimZeros((value / 3_600_000).toFixed(1))}${sep}h`;
    }
    return `${trimZeros((value / 60_000).toFixed(1))}${sep}m`;
  }
  if (options.compact) {
    if (value < 60_000) return `${trimZeros(seconds.toFixed(1))}${sep}s`;
    return `${trimZeros((value / 60_000).toFixed(1))}${sep}m`;
  }
  if (Math.round(seconds * 100) < 1_000) {
    const text = seconds.toFixed(2);
    return `${options.trimTrailingZero ? trimZeros(text) : text}${sep}s`;
  }
  if (Math.round(seconds * 10) < 600) {
    const text = seconds.toFixed(1);
    return `${options.trimTrailingZero ? trimZeros(text) : text}${sep}s`;
  }
  const totalSeconds = Math.round(seconds);
  if (options.includeHours && totalSeconds >= 3_600) {
    const totalMinutes = Math.round(totalSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    return `${hours}${sep}h ${String(totalMinutes % 60).padStart(2, "0")}${sep}m`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const rest = totalSeconds % 60;
  return `${minutes}${sep}m ${String(rest).padStart(2, "0")}${sep}s`;
}

/**
 * Multi-unit duration from seconds (e.g. "4 天 15 小时" in Chinese with spaces
 * between numbers and units, or "4d 15h" in short style).
 */
export function formatDuration(
  seconds: number | null | undefined,
  options: DurationOptions = {},
): string {
  const total = Math.max(0, Math.floor(toFiniteNumber(seconds)));
  const isZh = options.style === "long" && /^zh\b/i.test(options.locale ?? "zh-CN");
  const isRu = options.style === "long" && /^ru\b/i.test(options.locale ?? "");
  const isLong = options.style === "long";

  const labels = isZh
    ? { d: "天", h: "小时", m: "分钟", s: "秒" }
    : isRu
      ? { d: "д", h: "ч", m: "мин", s: "с" }
      : { d: "d", h: "h", m: "m", s: "s" };

  const formatUnit = (amount: number, label: string) => (isLong ? `${amount} ${label}` : `${amount}${label}`);

  if (options.unit) {
    const divisor =
      options.unit === "d" ? 86_400 : options.unit === "h" ? 3_600 : options.unit === "m" ? 60 : 1;
    const amount = options.unit === "s" ? total : Math.max(1, Math.round(total / divisor));
    return formatUnit(amount, labels[options.unit]);
  }

  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(formatUnit(days, labels.d));
  if (hours > 0 || (options.keepZeroSubunit && days > 0)) parts.push(formatUnit(hours, labels.h));
  if (minutes > 0 || (options.keepZeroSubunit && days === 0 && hours > 0)) {
    parts.push(formatUnit(minutes, labels.m));
  }
  if (
    options.alwaysIncludeSeconds ||
    (options.includeSeconds && secs > 0) ||
    parts.length === 0
  ) {
    parts.push(formatUnit(secs, labels.s));
  }

  const maxUnits = options.maxUnits;
  return (maxUnits && maxUnits > 0 ? parts.slice(0, maxUnits) : parts).join(" ");
}

export function formatBytes(
  bytes: number | null | undefined,
  options: BytesFormatOptions = {},
): string {
  const value = toFiniteNumber(bytes);
  const base = options.base ?? 1024;
  const units = options.units ?? DEFAULT_BINARY_BYTE_UNITS;
  const sep = (options.space ?? true) ? " " : "";
  if (value <= 0) return `0${sep}${units[0] ?? "B"}`;

  let unitIndex = 0;
  let scaled = value;
  while (scaled >= base && unitIndex < units.length - 1) {
    scaled /= base;
    unitIndex += 1;
  }
  const digits = unitIndex === 0 ? 0 : (options.fractionDigits ?? 1);
  let text = formatNumberWithOptions(scaled, DEFAULT_NUMBER_LOCALE, digits, digits, false);
  if (options.trimTrailingZero && unitIndex > 0) text = trimZeros(text);
  return `${text}${sep}${units[unitIndex] ?? "B"}`;
}

export function formatByteRate(
  bps: number | null | undefined,
  options: ByteRateFormatOptions = {},
): string {
  const value = toFiniteNumber(bps);
  if (options.short) {
    if (value <= 0) return "0";
    if (value < 1024) return `${Math.round(value)}B`;
    if (value < 1024 * 1024) {
      const kb = value / 1024;
      return `${kb.toFixed(kb < 100 ? 1 : 0)}K`;
    }
    const mb = value / (1024 * 1024);
    return `${mb.toFixed(mb < 100 ? 1 : 0)}M`;
  }
  if (value <= 0) return "0 B/s";
  if (value < 1024) return `${Math.round(value)} B/s`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB/s`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB/s`;
}

export function formatUsageMetricNumber(
  value: number,
  options: UsageMetricFormatOptions = {},
): string {
  return formatCompactNumber(value, {
    ...USAGE_METRIC_COMPACT_OPTIONS,
    locale: options.locale,
  });
}

export function formatUsageMetricTooltipNumber(
  value: number,
  options: UsageMetricFormatOptions = {},
): string {
  return formatFixedNumber(value, { locale: options.locale, fractionDigits: 2 });
}

export function formatUsageMetricCost(
  value: number,
  options: UsageMetricFormatOptions = {},
): string {
  return formatCompactUsd(value, {
    ...USAGE_COST_COMPACT_OPTIONS,
    locale: options.locale,
  });
}

export function formatUsageMetricTooltipCost(
  value: number,
  options: UsageMetricFormatOptions = {},
): string {
  return formatUsd(value, { locale: options.locale, fractionDigits: 4 });
}

export function isUsageMetricCompact(
  value: number,
  variant: UsageMetricVariant = "number",
): boolean {
  return getCompactNumberParts(
    value,
    variant === "currency" ? USAGE_COST_COMPACT_OPTIONS : USAGE_METRIC_COMPACT_OPTIONS,
  ).compact;
}

export function formatUsageMetricRate(value: number): string {
  return formatPercent(value, { digits: 2 });
}

export function formatHourLabel(date: Date): string {
  if (!(date instanceof Date)) return "";
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  const hour = date.getHours().toString().padStart(2, "0");
  return `${month}-${day} ${hour}:00`;
}

export function formatDayLabel(date: Date): string {
  if (!(date instanceof Date)) return "";
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** 将分值整数转换为表单输入 / min / max 使用的两位小数字符串（如 1250 -> "12.50"）。 */
export function formatCentsInput(cents: number): string {
  return formatFixedNumber(toFiniteNumber(cents) / 100, {
    fractionDigits: 2,
    useGrouping: false,
  });
}
