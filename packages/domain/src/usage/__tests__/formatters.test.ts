import { describe, expect, test } from "vitest";
import {
  formatByteRate,
  formatBytes,
  formatCnyCents,
  formatCompactNumber,
  formatCompactUsd,
  formatDuration,
  formatDurationMs,
  formatFixedNumber,
  formatInteger,
  formatNumber,
  formatPercent,
  formatPerMinuteValue,
  formatRate,
  formatUsageMetricCost,
  formatUsageMetricNumber,
  formatUsageMetricRate,
  formatUsageMetricTooltipCost,
  formatUsageMetricTooltipNumber,
  formatUsd,
  getCompactNumberParts,
  isUsageMetricCompact,
} from "../formatters";

describe("usage formatters", () => {
  test("formats compact numbers through billion and larger units with uppercase suffixes", () => {
    expect(formatCompactNumber(1_400)).toBe("1.4K");
    expect(formatCompactNumber(3_200_000)).toBe("3.2M");
    expect(formatCompactNumber(7_900_000_000)).toBe("7.9B");
    expect(formatCompactNumber(23_800, { locale: "en-US", threshold: 10_000 })).toBe("23.8K");
    expect(formatCompactNumber(2_819_900_000, { locale: "en-US", threshold: 10_000 })).toBe("2.8B");
    expect(formatCompactNumber(1_500_000_000_000, { locale: "en-US", threshold: 10_000 })).toBe(
      "1.5T",
    );
    expect(formatCompactNumber(999_960, { threshold: 1_000, maximumFractionDigits: 1 })).toBe("1M");
    expect(formatCompactNumber(-12_340, { threshold: 1_000, maximumFractionDigits: 1 })).toBe(
      "-12.3K",
    );
  });

  test("returns compact metadata for tooltip decisions", () => {
    const parts = getCompactNumberParts(2_819_900_000, {
      locale: "en-US",
      threshold: 10_000,
    });

    expect(parts.compact).toBe(true);
    expect(parts.suffix).toBe("B");
    expect(parts.text).toBe("2.8B");
  });

  test("formats integers and general numbers using en-US separators by default", () => {
    expect(formatInteger(1234567.6)).toBe("1,234,568");
    expect(formatInteger(-0)).toBe("0");
    expect(formatInteger(Number.NaN)).toBe("0");
    expect(formatNumber(1234.567)).toBe("1,234.57");
    expect(formatNumber(0.000125, { maximumFractionDigits: 6, useGrouping: false })).toBe(
      "0.000125",
    );
    expect(formatFixedNumber(2_819_900_000, { locale: "en-US", fractionDigits: 2 })).toBe(
      "2,819,900,000.00",
    );
  });

  test("formats unified USD amounts across all required boundary cases", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(-0)).toBe("$0.00");
    expect(formatUsd(0.0004)).toBe("$0.0004");
    expect(formatUsd(0.0528)).toBe("$0.0528");
    expect(formatUsd(0.99999)).toBe("$1.00");
    expect(formatUsd(1)).toBe("$1.00");
    expect(formatUsd(999.995)).toBe("$1,000.00");
    expect(formatUsd(1234.5)).toBe("$1,234.50");
    expect(formatUsd(1e6)).toBe("$1,000,000.00");
    expect(formatUsd(-12.345)).toBe("-$12.35");
    expect(formatUsd(-0.0528)).toBe("-$0.0528");
    expect(formatUsd(-0.00001)).toBe("$0.00");
    expect(formatUsd(Number.NaN)).toBe("$0.00");
    expect(formatUsd(Number.POSITIVE_INFINITY)).toBe("$0.00");
  });

  test("supports specialized USD options for unit prices, tooltips, floors, and CNY", () => {
    expect(
      formatUsd(0.000125, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 6,
        useGrouping: false,
        symbol: false,
      }),
    ).toBe("0.000125");
    expect(formatUsd(0.0528, { minimumFractionDigits: 2, maximumFractionDigits: 6 })).toBe(
      "$0.0528",
    );
    expect(formatUsd(0.0004, { floor: 0.005, floorLabel: "$0.01" })).toBe("<$0.01");
    expect(formatUsd(1234.56, { wholeThreshold: 1000 })).toBe("$1,235");
    expect(formatCnyCents(2990)).toBe("¥29.90");
    expect(formatCnyCents(123456)).toBe("¥1,234.56");
  });

  test("formats compact USD values with two decimals and raw USD values with four", () => {
    expect(formatCompactUsd(12_345.67891, { locale: "en-US", threshold: 10_000 })).toBe("$12.35K");
    expect(formatCompactUsd(-12_345.67891, { locale: "en-US", threshold: 10_000 })).toBe("-$12.35K");
    expect(formatCompactUsd(2_315.2875, { locale: "en-US", threshold: 10_000 })).toBe("$2,315.29");
    expect(formatCompactUsd(0.0528, { locale: "en-US", threshold: 10_000 })).toBe("$0.0528");
    expect(formatCompactUsd(0, { locale: "en-US", threshold: 10_000 })).toBe("$0.00");
    expect(
      formatCompactUsd(2_315.2875, {
        locale: "en-US",
        threshold: 10_000,
        standardMinimumFractionDigits: 4,
        standardMaximumFractionDigits: 4,
      }),
    ).toBe("$2,315.2875");
    expect(formatUsd(12_345.67891, { locale: "en-US", fractionDigits: 4 })).toBe("$12,345.6789");
  });

  test("formats percentages, rates, durations, bytes, and byte rates", () => {
    expect(formatPercent(91.234)).toBe("91.2%");
    expect(formatPercent(91.234, { digits: 2 })).toBe("91.23%");
    expect(formatPercent(0.9996, { ratio: true, floorDown: true, digits: 1 })).toBe("99.9%");
    expect(formatPercent(12.0, { digits: 1, trimTrailingZero: true })).toBe("12%");
    expect(formatPercent(5, { digits: 1, signed: true })).toBe("+5.0%");
    expect(formatPercent(-3.2, { digits: 1, signed: true })).toBe("−3.2%");

    expect(formatPerMinuteValue(1234)).toBe("1,234");
    expect(formatPerMinuteValue(120.4)).toBe("120");
    expect(formatPerMinuteValue(12.34)).toBe("12.3");
    expect(formatPerMinuteValue(0.19)).toBe("0.19");
    expect(formatRate(0, { trimTrailingZero: true })).toBe("0");
    expect(formatRate(1.43, { trimTrailingZero: true })).toBe("1.4");
    expect(formatRate(12.34, { unit: " t/s" })).toBe("12.3 t/s");

    expect(formatDurationMs(0.4, { subMs: true })).toBe("<1ms");
    expect(formatDurationMs(999.6)).toBe("1.00s");
    expect(formatDurationMs(9_996)).toBe("10.0s");
    expect(formatDurationMs(59_960)).toBe("1m 00s");
    expect(formatDurationMs(125_000)).toBe("2m 05s");
    expect(formatDurationMs(3_720_000, { includeHours: true })).toBe("1h 02m");
    expect(formatDurationMs(0, { compact: true })).toBe("0");
    expect(formatDurationMs(90_000, { compact: true })).toBe("1.5m");

    expect(formatDuration(4 * 86_400 + 15 * 3_600, { style: "long", locale: "zh-CN" })).toBe(
      "4 天 15 小时",
    );
    expect(
      formatDuration(4 * 86_400 + 15 * 3_600 + 12 * 60, {
        style: "long",
        locale: "zh-CN",
        maxUnits: 2,
      }),
    ).toBe("4 天 15 小时");
    expect(formatDuration(4 * 86_400 + 15 * 3_600, { style: "short" })).toBe("4d 15h");
    expect(formatDuration(3_600, { style: "short", maxUnits: 2, keepZeroSubunit: true })).toBe(
      "1h 0m",
    );
    expect(formatDuration(43 * 3_600, { style: "short", unit: "h" })).toBe("43h");
    expect(formatDuration(0, { style: "long", locale: "zh-CN" })).toBe("0 秒");

    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(310_400, { base: 1000, units: ["B", "kB", "MB", "GB"], space: false })).toBe(
      "310.4kB",
    );
    expect(formatByteRate(512)).toBe("512 B/s");
    expect(formatByteRate(2048)).toBe("2.0 KB/s");
    expect(formatByteRate(1024 * 1024 * 1.5)).toBe("1.50 MB/s");
    expect(formatByteRate(1024 * 12, { short: true })).toBe("12.0K");
    expect(formatByteRate(1024 * 120, { short: true })).toBe("120K");
  });

  test("formats usage metric values with dashboard compact precision", () => {
    expect(formatUsageMetricNumber(9_999, { locale: "en-US" })).toBe("9,999");
    expect(formatUsageMetricNumber(23_800, { locale: "en-US" })).toBe("23.8K");
    expect(formatUsageMetricNumber(2_819_900_000, { locale: "en-US" })).toBe("2.8B");
    expect(formatUsageMetricTooltipNumber(2_819_900_000, { locale: "en-US" })).toBe(
      "2,819,900,000.00",
    );
    expect(isUsageMetricCompact(9_999)).toBe(false);
    expect(isUsageMetricCompact(10_000)).toBe(true);
  });

  test("formats usage metric cost and rate values with dashboard precision", () => {
    expect(formatUsageMetricCost(9_999.12345, { locale: "en-US" })).toBe("$9,999.1235");
    expect(formatUsageMetricCost(12_345.67891, { locale: "en-US" })).toBe("$12.35K");
    expect(formatUsageMetricTooltipCost(12_345.67891, { locale: "en-US" })).toBe("$12,345.6789");
    expect(isUsageMetricCompact(12_345.67891, "currency")).toBe(true);
    expect(formatUsageMetricRate(91.234)).toBe("91.23%");
  });
});
