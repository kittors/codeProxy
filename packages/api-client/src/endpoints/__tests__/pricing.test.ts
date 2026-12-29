import { describe, expect, test } from "vitest";
import { isPricingAtCost, isPricingEmpty, normalizePricing, normalizeRealSpending, pricingOver } from "../pricing";

const astra = { id: "a", models: ["gpt-6.3-astra"], rate: 0.6 };
const claude = { id: "c", models: ["claude-*"], rate: 2 };

describe("normalizePricing", () => {
  test("keeps a rate of zero, which is not the same as no rate", () => {
    expect(normalizePricing({ rate: 0 })).toEqual({ rate: 0 });
    expect(isPricingEmpty({ rate: 0 })).toBe(false);
    expect(isPricingEmpty({})).toBe(true);
    expect(isPricingEmpty(undefined)).toBe(true);
  });

  test("drops what is not a rate", () => {
    expect(
      normalizePricing({
        rate: "0.6",
        "model-rates": [astra, { id: "x", models: [], rate: 1 }, { models: ["m"], rate: -1 }, "junk"],
      }),
    ).toEqual({ "model-rates": [astra] });
    expect(normalizePricing(null)).toEqual({});
  });
});

describe("pricingOver", () => {
  test("a rate for all models leaves nothing to what is below", () => {
    expect(pricingOver({ rate: 1 }, { rate: 0.5, "model-rates": [claude] })).toEqual({ rate: 1 });
  });

  test("own models win; the rest and the other models come from below", () => {
    expect(
      pricingOver({ "model-rates": [astra] }, { rate: 0.8, "model-rates": [claude, { ...astra, rate: 3 }] }),
    ).toEqual({ rate: 0.8, "model-rates": [astra, claude] });
  });
});

test("everything at cost is a rate of one everywhere, or none at all", () => {
  expect(isPricingAtCost(undefined)).toBe(true);
  expect(isPricingAtCost({ rate: 1 })).toBe(true);
  expect(isPricingAtCost({ rate: 0.6 })).toBe(false);
  expect(isPricingAtCost({ "model-rates": [claude] })).toBe(false);
});

test("real spending is only there when the backend sends it", () => {
  expect(normalizeRealSpending(undefined)).toBeUndefined();
  expect(normalizeRealSpending({ day: 1.5 })).toEqual({ day: 1.5, lifetime: 0 });
});
