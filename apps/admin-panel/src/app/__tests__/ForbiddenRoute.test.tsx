import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import i18n from "@code-proxy/i18n";
import type { ManagementPrincipal } from "@code-proxy/api-client";
import { ForbiddenRoute } from "../ForbiddenRoute";
import { LEGACY_SERVICE_MENUS } from "../providers/legacyServiceMenus";

const mocks = vi.hoisted(() => ({ permissions: [] as string[], roles: [] as unknown[] }));

vi.mock("../providers/AuthProvider", () => ({
  useAuth: () => ({
    can: (permission: string) => mocks.permissions.includes(permission),
    state: {
      principal: {
        kind: "user_session",
        roles: mocks.roles,
        menus: LEGACY_SERVICE_MENUS,
      } as unknown as ManagementPrincipal,
    },
  }),
}));

const renderRoute = () =>
  render(
    <MemoryRouter>
      <ForbiddenRoute />
    </MemoryRouter>,
  );

describe("ForbiddenRoute", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    mocks.roles = [{ id: "r" }];
  });

  test("leads to the dashboard only when it can be opened", () => {
    mocks.permissions = ["dashboard.read", "billing.read"];
    const { unmount } = renderRoute();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/dashboard");
    unmount();

    mocks.permissions = ["models.read", "end_users.read"];
    renderRoute();
    // 顺序和侧边栏一致：「门户与用户」排在「模型与路由」前面。
    expect(screen.getByRole("link", { name: "Go to Portal Users" })).toHaveAttribute(
      "href",
      "/access/end-users",
    );
  });

  test("somebody without a role is told who to ask instead of being sent in circles", () => {
    mocks.permissions = [];
    mocks.roles = [];
    renderRoute();
    expect(screen.getByRole("heading", { name: "You have no role yet" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  test("a role that opens nothing gets no button", () => {
    mocks.permissions = [];
    renderRoute();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
