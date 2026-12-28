import { describe, expect, test } from "vitest";
import { parseAttemptQuery } from "../attemptQuery";

describe("parseAttemptQuery", () => {
  test.each([
    ["203.0.113.7", { ip: "203.0.113.7", username: "" }],
    ["203.0.113.0/24", { ip: "203.0.113.0/24", username: "" }],
    ["2001:db8::1", { ip: "2001:db8::1", username: "" }],
    ["198", { ip: "198", username: "" }],
    ["alice", { ip: "", username: "alice" }],
    ["alice@example.com", { ip: "", username: "alice@example.com" }],
    ["  alice   203.0.113.7 ", { ip: "203.0.113.7", username: "alice" }],
    ["", { ip: "", username: "" }],
  ])("%j", (query, expected) => {
    expect(parseAttemptQuery(query)).toEqual(expected);
  });
});
