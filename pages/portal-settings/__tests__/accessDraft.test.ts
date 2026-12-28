import { describe, expect, test } from "vitest";
import type { PortalAccess } from "@code-proxy/api-client";
import {
  allowed,
  changeBetween,
  DEFAULT_ROLE,
  differs,
  draftOf,
  withAllowed,
} from "../accessDraft";

const access: PortalAccess = {
  features: [
    { id: "quota-resets", default: false, ready: true, exceptions: { dev: true } },
    { id: "manage-keys", default: true, ready: true, exceptions: { intern: false } },
  ],
  profiles: [
    { id: "dev", name: "Dev", accounts: 3 },
    { id: "intern", name: "Intern", accounts: 1 },
  ],
  unbound_accounts: 2,
};
const saved = draftOf(access);

describe("portal access draft", () => {
  test("a profile without a setting of its own follows the default, also after the default changes", () => {
    expect(allowed(saved, "intern", "quota-resets")).toBe(false);
    const draft = withAllowed(saved, DEFAULT_ROLE, "quota-resets", true);
    expect(allowed(draft, "intern", "quota-resets")).toBe(true);
    expect(differs(draft, "intern", "quota-resets")).toBe(false);
    // 单独设成了 true，和新的默认一样：看不出区别，但设置还在
    expect(differs(draft, "dev", "quota-resets")).toBe(false);
    expect(changeBetween(saved, draft)).toEqual({ default: { "quota-resets": true } });
  });

  test("turning a switch there and back changes nothing", () => {
    const there = withAllowed(saved, DEFAULT_ROLE, "quota-resets", true);
    expect(
      changeBetween(saved, withAllowed(there, DEFAULT_ROLE, "quota-resets", false)),
    ).toBeNull();
    const own = withAllowed(saved, "dev", "manage-keys", false);
    expect(changeBetween(saved, own)).toEqual({ profiles: { dev: { "manage-keys": false } } });
    expect(changeBetween(saved, withAllowed(own, "dev", "manage-keys", true))).toBeNull();
  });

  test("a profile that goes back to what the default says stops being an exception", () => {
    const draft = withAllowed(saved, "intern", "manage-keys", true);
    expect(changeBetween(saved, draft)).toEqual({ profiles: { intern: { "manage-keys": null } } });
  });
});
