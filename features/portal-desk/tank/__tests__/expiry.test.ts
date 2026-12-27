import type { TFunction } from "i18next";
import { describe, expect, test } from "vitest";
import { describeExpiry } from "../expiry";

const t = ((key: string, options: Record<string, unknown>) =>
  `${key} ${String(options.date)}`) as unknown as TFunction;
const now = new Date(2026, 11, 27, 12, 0, 0).getTime();
const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

describe("describeExpiry", () => {
  test("names the day while it is far away, and the hour on the last day", () => {
    expect(describeExpiry(at(24 * 20), now, t, "en")).toMatchObject({
      expired: false,
      soon: false,
      text: "billing.expiry_banner_active 1/16/2027",
    });
    expect(describeExpiry(at(5), now, t, "en")).toMatchObject({
      expired: false,
      soon: true,
      text: "billing.expiry_banner_active 12/27/2026, 17:00",
    });
  });

  test("says so once it has passed, and stays quiet without a date", () => {
    expect(describeExpiry(at(-72), now, t, "en")).toMatchObject({
      expired: true,
      text: "billing.expiry_banner_expired 12/24/2026",
    });
    expect(describeExpiry(null, now, t)).toBeNull();
    expect(describeExpiry("not a date", now, t)).toBeNull();
  });
});
