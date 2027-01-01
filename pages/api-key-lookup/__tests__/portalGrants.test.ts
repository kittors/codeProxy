import { describe, expect, test } from "vitest";
import { emptyQuotaMatrix } from "@code-proxy/api-client";
import {
  NO_PORTAL_GRANTS,
  figuredLimits,
  portalGrantsOf,
  portalTabAvailable,
  publicSubjectOf,
  usageSubjectOf,
  type PortalGrants,
} from "../portalGrants";

const grants = (over: Partial<PortalGrants>): PortalGrants => ({ ...NO_PORTAL_GRANTS, ...over });

describe("portal grants", () => {
  test("privacy masking and billing are there when the backend declares them", () => {
    // 字段缺省按旧后端处理：Key 照常能管，额度重置没有
    expect(portalGrantsOf({})).toEqual(NO_PORTAL_GRANTS);
    expect(portalGrantsOf({ wordPolicyAllowed: true, privacyMasking: false, billingEnabled: true })).toEqual(
      grants({ words: true, billing: true }),
    );
    expect(portalGrantsOf({ privacyMasking: true })).toEqual(grants({ privacyMasking: true }));
  });

  test("inviting is there only when the tenant says so, and only for an account", () => {
    expect(portalGrantsOf({ invitesEnabled: true })).toEqual(grants({ invites: true }));
    expect(portalGrantsOf({ invitesEnabled: false }).invites).toBe(false);
    expect(portalTabAvailable("invites", true, grants({ invites: true }))).toBe(true);
    expect(portalTabAvailable("invites", false, grants({ invites: true }))).toBe(false);
    expect(portalTabAvailable("invites", true, NO_PORTAL_GRANTS)).toBe(false);
  });

  test("what the administrator switched off for this account is gone", () => {
    const features = { "manage-keys": false, "privacy-masking": false, "quota-resets": true };
    expect(portalGrantsOf({ privacyMasking: true, features })).toEqual(grants({ manageKeys: false, quotaResets: true }));
    expect(portalGrantsOf({ features: { "quota-resets": false } }).quotaResets).toBe(false);
  });

  test("limits on one's own keys are there unless withheld, templates only when given", () => {
    expect(portalGrantsOf({ features: {} })).toMatchObject({ keyLimits: true, keyTemplates: false });
    expect(portalGrantsOf({ features: { "key-limits": false, "key-templates": true } })).toMatchObject({
      keyLimits: false,
      keyTemplates: true,
    });
  });

  test("figures are shown until the administrator withholds them", () => {
    const figures = portalGrantsOf({ features: { "today-usage": true, "requests-left": false, balance: false } }).figures;
    expect(figures).toEqual({ today: true, requests: false, balance: false });
    const limits = emptyQuotaMatrix();
    limits.cost.day = 5;
    limits.requests.day = 10;
    expect(figuredLimits(limits, { today: true, requests: true, balance: false })).toEqual({
      ...limits,
      cost: emptyQuotaMatrix().cost,
    });
  });

  test("public data is read as the account, else as the key that was looked up", () => {
    expect(publicSubjectOf(null, "")).toBeNull();
    expect(publicSubjectOf(null, "sk-test")).toEqual({ apiKey: "sk-test", portal: false });
    expect(publicSubjectOf({ id: "u1" }, "sk-test")).toEqual({ apiKey: "", portal: true, accountId: "u1" });
    // 还没改初始密码时后端什么都不给，先不问
    expect(publicSubjectOf({ id: "u1", must_change_password: true }, "")).toBeNull();
  });

  test("usage is read and cached per account, else per key", () => {
    expect(usageSubjectOf(null, "  ")).toBeNull();
    expect(usageSubjectOf(null, " sk-test ")).toEqual({ mode: "legacy", apiKey: "sk-test", cacheKey: "sk-test" });
    expect(usageSubjectOf({ id: "u1" }, "sk-test")).toEqual({ mode: "portal", apiKey: "", cacheKey: "account:u1" });
  });

  test("the privacy masking and billing tabs go on an older backend or once signed out", () => {
    const masking = grants({ privacyMasking: true });
    const billing = grants({ billing: true });
    expect(portalTabAvailable("privacy", true, masking)).toBe(true);
    expect(portalTabAvailable("privacy", true, NO_PORTAL_GRANTS)).toBe(false);
    expect(portalTabAvailable("privacy", false, masking)).toBe(false);
    expect(portalTabAvailable("billing", true, masking)).toBe(false);
    expect(portalTabAvailable("billing", true, billing)).toBe(true);
    expect(portalTabAvailable("billing", false, billing)).toBe(false);
    expect(portalTabAvailable("words", true, masking)).toBe(false);
    expect(portalTabAvailable("words", true, grants({ words: true }))).toBe(true);
    expect(portalTabAvailable("usage", false, NO_PORTAL_GRANTS)).toBe(true);
  });
});
