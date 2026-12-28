import { describe, expect, test } from "vitest";
import { hasVendorIcon } from "@code-proxy/assets";
import { describeRequestLogClient, UNKNOWN_REQUEST_LOG_CLIENT } from "../requestLogClients";

describe("describeRequestLogClient", () => {
  test.each([
    ["plume", "Plume"],
    ["lyra", "Lyra"],
  ])("%s shows its own name and icon", (id, label) => {
    const client = describeRequestLogClient(id);
    expect(client).toMatchObject({ label, vendor: id });
    expect(hasVendorIcon(id)).toBe(true);
  });

  test("a client nobody registered keeps the name it sent; none sent is unknown", () => {
    expect(describeRequestLogClient("go-http-client")).toMatchObject({
      label: "Go-http-client",
      glyph: "package",
    });
    expect(describeRequestLogClient("")).toBeNull();
    expect(describeRequestLogClient(UNKNOWN_REQUEST_LOG_CLIENT)).toBeNull();
  });
});
