import { describe, expect, test } from "vitest";
import type { ManagementPrincipal } from "@code-proxy/api-client";
import { effectivePermissions } from "../effectivePermissions";

const principal = (permissions: string[], permission_version?: number) =>
  ({ permissions, permission_version }) as ManagementPrincipal;

describe("effectivePermissions", () => {
  test("an older backend keeps what its own permissions already allowed", () => {
    const held = effectivePermissions(
      principal(["auth_files.read", "api_keys.read", "tenant_settings.read"]),
    );
    expect([...held].sort()).toEqual([
      "api_keys.read",
      "api_keys.reveal",
      "auth_files.export",
      "auth_files.read",
      "billing.read",
      "tenant_settings.read",
    ]);
  });

  test("a backend with the split permissions is taken at its word", () => {
    const held = effectivePermissions(principal(["auth_files.read", "tenant_settings.write"], 2));
    expect([...held].sort()).toEqual(["auth_files.read", "tenant_settings.write"]);
  });
});
