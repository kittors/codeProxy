import { describe, expect, test } from "vitest";
import { emptyQuotaMatrix, type QuotaMatrix } from "@code-proxy/api-client";
import type { PublicQuotaScope } from "../../data/types";
import { formatLeft, formatSpent } from "../quotaFormat";
import { buildQuotaReadings, tightestReading } from "../quotaReadings";

const NOW = new Date(2026, 11, 27, 14, 0).getTime();

const table = (fill: (matrix: QuotaMatrix) => void) => {
  const matrix = emptyQuotaMatrix();
  fill(matrix);
  return matrix;
};

const scope = (extra: Partial<PublicQuotaScope> = {}): PublicQuotaScope => ({
  scope: "account",
  "period-spending": [],
  "daily-spending-used": 2.47,
  "lifetime-spending-used": 821.2,
  ...extra,
});

describe("buildQuotaReadings", () => {
  test("reads every cell of the quota table, not only the dollar ones", () => {
    const readings = buildQuotaReadings(
      null,
      [
        scope({
          "quota-limits": table((m) => {
            m.tokens.week = 100_000_000;
            m.requests.day = 2000;
            m.cost.day = 50;
          }),
          "quota-usage": {
            total: table((m) => {
              m.tokens.week = 50_000_000;
              m.requests.day = 52;
              m.cost.day = 2.47;
            }),
          },
        }),
      ],
      NOW,
    );
    expect(readings.map((item) => [item.key, item.unit, item.remaining])).toEqual([
      ["account-day", "usd", 47.53],
      ["account-day-requests", "requests", 1948],
      ["account-week-tokens", "tokens", 50_000_000],
    ]);
  });

  // An account limited only by requests has no dollar period at all: the older response says so
  // with an empty list next to a daily-limit, and reading just the list called it unlimited.
  test("finds a request limit in the older response shape", () => {
    const readings = buildQuotaReadings({ "daily-limit": 2000, "daily-used": 52 }, [scope()], NOW);
    expect(readings).toHaveLength(1);
    expect(readings[0]).toMatchObject({ unit: "requests", period: "day", remaining: 1948 });
  });

  test("does not list the daily dollar limit twice when both older fields carry it", () => {
    const readings = buildQuotaReadings(
      { "daily-spending-limit": 50, "daily-spending-used": 2 },
      [scope({ "period-spending": [{ period: "day", limit: 50, used: 2 }] as never })],
      NOW,
    );
    expect(readings.map((item) => item.key)).toEqual(["account-day"]);
  });

  test("an account without limits has no readings", () => {
    expect(
      buildQuotaReadings(null, [scope({ "quota-limits": emptyQuotaMatrix() })], NOW),
    ).toEqual([]);
  });
});

describe("tightestReading", () => {
  const readings = (requestsUsed: number, costUsed = 10) =>
    buildQuotaReadings(
      null,
      [
        scope({
          "quota-limits": table((m) => {
            m.cost.day = 50;
            m.requests.day = 2000;
          }),
          "quota-usage": {
            total: table((m) => {
              m.cost.day = costUsed;
              m.requests.day = requestsUsed;
            }),
          },
        }),
      ],
      NOW,
    );

  test("speaks in dollars until requests are the ones running out", () => {
    expect(tightestReading(readings(900))?.unit).toBe("usd");
    expect(tightestReading(readings(1900))?.unit).toBe("requests");
    expect(tightestReading(readings(1900, 49))?.unit).toBe("usd");
    expect(tightestReading(readings(2000, 49))?.unit).toBe("requests");
  });
});

describe("quota numbers", () => {
  test("never promises more than is left, and agrees with the rest of the page on what was spent", () => {
    expect(formatLeft("usd", 47.538)).toBe("$47.53");
    expect(formatSpent("usd", 2.469958)).toBe("$2.47");
    expect(formatLeft("usd", 13.8)).toBe("$13.80");
    expect(formatLeft("requests", 1948)).toBe("1,948");
  });
});
