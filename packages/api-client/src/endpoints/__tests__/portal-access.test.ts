import { beforeEach, describe, expect, test, vi } from "vitest";
import { endUserPortalAccessApi, portalSwitchesApi } from "../portal-access";

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("../../client/client", () => ({ apiClient: mocks }));

const NEW = { portalFeatures: true, portalAccess: true, serviceStatus: true };
const OLD = { portalFeatures: false, portalAccess: true, serviceStatus: true };

/** 旧后端：公开的开关和给不给用户的开关分在两个接口里。 */
let status = { enabled: false, show_pools: true, notice: "", notice_max_length: 500 };
let access = {
  features: [
    { id: "quota-resets", default: false, ready: true, exceptions: {} },
    { id: "service-status", default: true, ready: false, exceptions: { vip: false } },
    { id: "billing", default: true, ready: false, exceptions: {} },
  ],
  profiles: [],
  unbound_accounts: 0,
};

const onOff = (features: { id: string; default: boolean }[]) =>
  Object.fromEntries(features.map((feature) => [feature.id, feature.default]));

describe("portalSwitchesApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    status = { enabled: false, show_pools: true, notice: "", notice_max_length: 500 };
    access.features.find((feature) => feature.id === "service-status")!.default = true;
    mocks.get.mockImplementation(async (path: string) =>
      path === "/service-status" ? { ...status } : structuredClone(access),
    );
    mocks.put.mockImplementation(async (path: string, body: Record<string, unknown>) => {
      if (path === "/service-status") return Object.assign(status, body);
      for (const [id, on] of Object.entries((body.default ?? {}) as Record<string, boolean>)) {
        const feature = access.features.find((item) => item.id === id);
        if (feature) feature.default = on;
      }
      return structuredClone(access);
    });
  });

  test("a current backend has one list of switches, and only that is asked", async () => {
    const features = [
      { id: "service-status", default: true, ready: true, exceptions: {} },
      {
        id: "account-pools",
        default: false,
        requires: "service-status",
        ready: true,
        exceptions: {},
      },
    ];
    mocks.get.mockResolvedValue({ features, profiles: [], unbound_accounts: 0 });
    mocks.put.mockResolvedValue({ features, profiles: [], unbound_accounts: 0 });
    expect(await portalSwitchesApi.get(NEW)).toEqual(features);
    expect(await portalSwitchesApi.set(NEW, "service-status", true)).toEqual(features);
    expect(mocks.get.mock.calls).toEqual([["/portal-access"]]);
    expect(mocks.put.mock.calls).toEqual([
      ["/portal-access", { default: { "service-status": true } }],
    ]);
  });

  test("an older backend's two switches read as one: on only where both are", async () => {
    const features = await portalSwitchesApi.get(OLD);
    expect(onOff(features)).toEqual({
      "service-status": false,
      "account-pools": true,
      "quota-resets": false,
      billing: true,
    });
    expect(features[0]).toMatchObject({
      id: "service-status",
      ready: true,
      exceptions: { vip: false },
    });
    expect(features[1]).toMatchObject({ id: "account-pools", requires: "service-status" });

    status.enabled = true;
    expect(onOff(await portalSwitchesApi.get(OLD))["service-status"]).toBe(true);
    access.features.find((feature) => feature.id === "service-status")!.default = false;
    expect(onOff(await portalSwitchesApi.get(OLD))["service-status"]).toBe(false);
  });

  test("turning the status on there opens both, turning it off closes one", async () => {
    access.features.find((feature) => feature.id === "service-status")!.default = false;
    expect(onOff(await portalSwitchesApi.set(OLD, "service-status", true))["service-status"]).toBe(
      true,
    );
    expect(mocks.put.mock.calls).toEqual([
      ["/portal-access", { default: { "service-status": true } }],
      ["/service-status", { enabled: true }],
    ]);
    mocks.put.mockClear();
    expect(onOff(await portalSwitchesApi.set(OLD, "service-status", false))["service-status"]).toBe(
      false,
    );
    expect(mocks.put.mock.calls).toEqual([["/service-status", { enabled: false }]]);
  });

  test("the pool share goes where that backend keeps it, the rest to its list", async () => {
    expect(onOff(await portalSwitchesApi.set(OLD, "account-pools", false))["account-pools"]).toBe(
      false,
    );
    expect(onOff(await portalSwitchesApi.set(OLD, "quota-resets", true))["quota-resets"]).toBe(
      true,
    );
    expect(mocks.put.mock.calls).toEqual([
      ["/service-status", { show_pools: false }],
      ["/portal-access", { default: { "quota-resets": true } }],
    ]);
  });

  test("what the backend does not have is not asked for", async () => {
    await portalSwitchesApi.get({ ...OLD, portalAccess: false });
    expect(mocks.get.mock.calls).toEqual([["/service-status"]]);
  });
});

test("one user's portal access", async () => {
  mocks.get.mockResolvedValue({ features: [], profile_id: "", profile_name: "" });
  await endUserPortalAccessApi.get("a/b");
  expect(mocks.get).toHaveBeenLastCalledWith("/end-users/a%2Fb/portal-access");
});
