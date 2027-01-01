import { beforeEach, describe, expect, test, vi } from "vitest";

const postMock = vi.fn();

vi.mock("../../client/client", () => ({
  apiClient: { get: vi.fn(), put: vi.fn(), patch: vi.fn(), post: postMock, delete: vi.fn() },
}));

describe("payload rules dry-run", () => {
  beforeEach(() => {
    postMock.mockReset();
  });

  test("posts the request as is", async () => {
    const { payloadRulesApi } = await import("../payload-rules");
    postMock.mockResolvedValue({ body: "{}", models: [], rules: [], changes: [] });
    const request = { model: "gpt-5", protocol: "codex", body: "{}", rules: { override: [] } };
    await payloadRulesApi.dryRun(request);
    expect(postMock).toHaveBeenCalledWith("/payload-rules/dry-run", request);
  });

  test("offers the dry-run only when GET /config says true", async () => {
    const { readConfigCapabilities } = await import("../payload-rules");
    expect(readConfigCapabilities({ capabilities: { "payload-rules-dry-run": true } })).toEqual({
      payloadRulesDryRun: true,
      alerts: false,
      poolCapacity: false,
      privacyMasking: false,
      nodeMetrics: false,
      billing: false,
      serviceStatus: false,
      portalAccess: false,
      portalFeatures: false,
      portalSubjects: false,
      portalAppearance: false,
      portalKeys: false,
      quotaResets: false,
      registration: false,
      announcements: false,
      tutorials: false,
    });
    for (const config of [
      { capabilities: { "payload-rules-dry-run": "true" } },
      { capabilities: [] },
      { capabilities: null },
      {},
      null,
      undefined,
    ]) {
      expect(readConfigCapabilities(config as Record<string, unknown> | null | undefined)).toEqual({
        payloadRulesDryRun: false,
        alerts: false,
        poolCapacity: false,
        privacyMasking: false,
        nodeMetrics: false,
        billing: false,
        serviceStatus: false,
        portalAccess: false,
      portalFeatures: false,
      portalSubjects: false,
      portalAppearance: false,
      portalKeys: false,
        quotaResets: false,
      registration: false,
        announcements: false,
        tutorials: false,
      });
    }
  });

  test("reads the alerts and pool-capacity declarations by their kebab-case keys", async () => {
    const { readConfigCapabilities } = await import("../payload-rules");
    expect(
      readConfigCapabilities({ capabilities: { alerts: true, "pool-capacity": true } }),
    ).toEqual({
      payloadRulesDryRun: false,
      alerts: true,
      poolCapacity: true,
      privacyMasking: false,
      nodeMetrics: false,
      billing: false,
      serviceStatus: false,
      portalAccess: false,
      portalFeatures: false,
      portalSubjects: false,
      portalAppearance: false,
      portalKeys: false,
      quotaResets: false,
      registration: false,
      announcements: false,
      tutorials: false,
    });
    // Only an explicit true unlocks a page: a truthy string or a camelCase key is not a declaration.
    expect(
      readConfigCapabilities({ capabilities: { alerts: "yes", poolCapacity: true, "pool-capacity": 1 } }),
    ).toEqual({
      payloadRulesDryRun: false,
      alerts: false,
      poolCapacity: false,
      privacyMasking: false,
      nodeMetrics: false,
      billing: false,
      serviceStatus: false,
      portalAccess: false,
      portalFeatures: false,
      portalSubjects: false,
      portalAppearance: false,
      portalKeys: false,
      quotaResets: false,
      registration: false,
      announcements: false,
      tutorials: false,
    });
  });

  test("reads the portal access and quota reset declarations by their kebab-case keys", async () => {
    const { readConfigCapabilities } = await import("../payload-rules");
    expect(
      readConfigCapabilities({ capabilities: { "portal-access": true, "quota-resets": true } }),
    ).toMatchObject({ portalAccess: true, quotaResets: true });
    expect(
      readConfigCapabilities({ capabilities: { "portal-subjects": true, announcements: true } }),
    ).toMatchObject({ portalSubjects: true, announcements: true, portalAppearance: false });
    expect(
      readConfigCapabilities({ capabilities: { "portal-appearance": true } }),
    ).toMatchObject({ portalAppearance: true });
    expect(
      readConfigCapabilities({ capabilities: { portalAccess: true, "quota-resets": "true" } }),
    ).toMatchObject({ portalAccess: false, quotaResets: false });
  });

  test("reads the node metrics declaration by its kebab-case key", async () => {
    const { readConfigCapabilities } = await import("../payload-rules");
    expect(readConfigCapabilities({ capabilities: { "node-metrics": true } }).nodeMetrics).toBe(true);
    expect(readConfigCapabilities({ capabilities: { nodeMetrics: true, node_metrics: true, "node-metrics": 1 } }).nodeMetrics).toBe(false);
  });


  test("reads the privacy masking declaration by its kebab-case key", async () => {
    const { readConfigCapabilities } = await import("../payload-rules");
    expect(readConfigCapabilities({ capabilities: { "privacy-masking": true } }).privacyMasking).toBe(true);
    expect(readConfigCapabilities({ capabilities: { privacyMasking: true, "privacy-masking": "true" } }).privacyMasking).toBe(false);
  });

  test("reads the billing declaration by its key", async () => {
    const { readConfigCapabilities } = await import("../payload-rules");
    expect(readConfigCapabilities({ capabilities: { billing: true } }).billing).toBe(true);
    expect(readConfigCapabilities({ capabilities: { billing: "true" } }).billing).toBe(false);
  });
});
