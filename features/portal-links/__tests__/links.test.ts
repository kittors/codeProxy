import { describe, expect, test } from "vitest";
import {
  KEY_USAGE_PATH,
  keepTenant,
  PORTAL_PATH,
  portalUrl,
  tenantPortalUrl,
} from "@features/portal-links";

describe("portal links", () => {
  test("names the tenant, and the invite when there is one", () => {
    expect(tenantPortalUrl("acme")).toBe(`${portalUrl()}?tenant=acme`);
    expect(tenantPortalUrl("acme", "FRIEND88")).toBe(`${portalUrl()}?tenant=acme&invite=FRIEND88`);
    expect(tenantPortalUrl("a&b", "x y")).toBe(`${portalUrl()}?tenant=a%26b&invite=x+y`);
  });

  test("carries the tenant between the portal and the key lookup, and never a key", () => {
    expect(keepTenant(KEY_USAGE_PATH, "?tenant=acme&invite=FRIEND88")).toBe(
      "/key?tenant=acme&invite=FRIEND88",
    );
    expect(keepTenant(PORTAL_PATH, "?key=sk-secret&tenant=acme&api_key=sk-secret")).toBe(
      "/portal?tenant=acme",
    );
    expect(keepTenant(PORTAL_PATH, "?key=sk-secret&invite=FRIEND88")).toBe("/portal");
  });
});
