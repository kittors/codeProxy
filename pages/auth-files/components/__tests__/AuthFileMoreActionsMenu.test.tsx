import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import type { AuthFileItem } from "@code-proxy/api-client";
import {
  AuthFileMoreActionsMenu,
  canReauthorizeAuthFile,
  needsReauthorizeAuthFile,
} from "../AuthFileMoreActionsMenu";

describe("AuthFileMoreActionsMenu", () => {
  test("recognizes OAuth-backed auth files as re-authorizable and skips runtime-only or API-key entries", () => {
    expect(canReauthorizeAuthFile({ name: "codex-a.json", type: "codex" })).toBe(true);
    expect(canReauthorizeAuthFile({ name: "claude-a.json", type: "claude" })).toBe(true);
    expect(
      canReauthorizeAuthFile({ name: "codex-virtual.json", type: "codex", runtime_only: true }),
    ).toBe(false);
    expect(canReauthorizeAuthFile({ name: "vertex.json", type: "vertex" })).toBe(false);
  });

  test("triggers re-authorize with the account file from the card actions menu", async () => {
    const user = userEvent.setup();
    const onReauthorizeFile = vi.fn();
    const file: AuthFileItem = {
      name: "codex-vk.json",
      type: "codex",
      proxy_id: "sg-82-25-225-114-5762",
    };

    render(
      <AuthFileMoreActionsMenu
        file={file}
        runtimeOnly={false}
        actionSize="sm"
        actionIconSize={15}
        clearStatusDisabled={false}
        clearStatusBusy={false}
        openTagsEditor={vi.fn()}
        onReauthorizeFile={onReauthorizeFile}
        clearAuthFileStatus={vi.fn(async () => undefined)}
        downloadAuthFile={vi.fn(async () => undefined)}
      />,
    );

    await user.click(screen.getByRole("button"));
    await user.click(await screen.findByRole("menuitem", { name: /Re-authorize|重新登录授权/ }));

    expect(onReauthorizeFile).toHaveBeenCalledWith(file);
  });

  test("surfaces a direct one-click re-authorize button when an OAuth account requires re-login", async () => {
    const user = userEvent.setup();
    const onReauthorizeFile = vi.fn();
    const healthyFile: AuthFileItem = {
      name: "codex-ok.json",
      type: "codex",
      proxy_id: "sg-1",
    };
    const expiredFile: AuthFileItem = {
      name: "codex-expired.json",
      type: "codex",
      proxy_id: "sg-1",
      restrictions: [
        {
          scope: "auth",
          cooldown_reason: "reauth_required",
          http_status: 401,
        },
      ],
    };

    expect(needsReauthorizeAuthFile(healthyFile)).toBe(false);
    expect(needsReauthorizeAuthFile(expiredFile)).toBe(true);
    expect(
      needsReauthorizeAuthFile({
        name: "codex-msg.json",
        type: "codex",
        status_message: "token refresh failed with status 401: invalid_refresh_token",
      }),
    ).toBe(true);

    render(
      <AuthFileMoreActionsMenu
        file={expiredFile}
        runtimeOnly={false}
        actionSize="sm"
        actionIconSize={15}
        clearStatusDisabled={false}
        clearStatusBusy={false}
        openTagsEditor={vi.fn()}
        onReauthorizeFile={onReauthorizeFile}
        clearAuthFileStatus={vi.fn(async () => undefined)}
        downloadAuthFile={vi.fn(async () => undefined)}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Re-authorize|重新登录授权/ }));
    expect(onReauthorizeFile).toHaveBeenCalledWith(expiredFile);
  });
});
