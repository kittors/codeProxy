import { describe, expect, test } from "vitest";
import { blockedBy, groupPortalFeatures } from "../model";

const SWITCHES = [
  { id: "service-status" },
  { id: "account-pools", requires: "service-status" },
  { id: "reset-periods", requires: "account-pools" },
  { id: "manage-keys" },
];

describe("blockedBy", () => {
  const blocked = (id: string, on: string[]) =>
    blockedBy(SWITCHES, id, (item) => on.includes(item));

  test("names the nearest part that is off, whatever the feature's own switch says", () => {
    expect(blocked("reset-periods", ["service-status", "account-pools"])).toBeNull();
    expect(blocked("reset-periods", ["service-status", "reset-periods"])).toBe("account-pools");
    expect(blocked("reset-periods", ["account-pools", "reset-periods"])).toBe("service-status");
    expect(blocked("account-pools", [])).toBe("service-status");
    expect(blocked("manage-keys", [])).toBeNull();
  });

  test("a backend that names itself in a circle does not hang the page", () => {
    const circle = [
      { id: "a", requires: "b" },
      { id: "b", requires: "a" },
    ];
    expect(blockedBy(circle, "a", () => true)).toBeNull();
  });
});

test("features come in the order people meet them; unknown and missing ones are left out", () => {
  const groups = groupPortalFeatures([
    { id: "from-the-future" },
    { id: "billing" },
    { id: "account-pools" },
    { id: "service-status" },
  ]);
  expect(groups.map((group) => [group.id, group.features.map(({ id }) => id)])).toEqual([
    ["usage", ["service-status", "account-pools"]],
    ["pages", ["billing"]],
  ]);
});
