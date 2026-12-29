import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiClientError } from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { AccountProfileModal } from "../AccountProfileModal";

const account = { username: "alice", display_name: "Alice" };
const apiError = (status: number, code: string) =>
  new ApiClientError({ message: code, status, payload: { error: { code, message: code } } });

describe("AccountProfileModal", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  test("sends only what changed", async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<AccountProfileModal account={account} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.clear(screen.getByLabelText(/^Display name/));
    await userEvent.type(screen.getByLabelText(/^Display name/), "Alice Lee");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({ display_name: "Alice Lee" });
  });

  test("saving without a change just closes", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const onClose = vi.fn();
    render(<AccountProfileModal account={account} onSubmit={onSubmit} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("a username somebody else has is reported under the username", async () => {
    const onSubmit = vi.fn(async () => {
      throw apiError(409, "username_taken");
    });
    render(<AccountProfileModal account={account} onSubmit={onSubmit} onClose={vi.fn()} />);
    const username = screen.getByLabelText(/^Username/);
    await userEvent.clear(username);
    await userEvent.type(username, " Bob ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({ username: "bob" });
    await waitFor(() => expect(username).toHaveAccessibleDescription(/already taken/));
  });

  test("renaming oneself takes the current password, and says when it is wrong", async () => {
    const onSubmit = vi.fn(async () => {
      throw apiError(401, "invalid_credentials");
    });
    render(<AccountProfileModal own account={account} onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.queryByLabelText(/^Current password/)).toBeNull();
    const username = screen.getByLabelText(/^Username/);
    await userEvent.clear(username);
    await userEvent.type(username, "alice2");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).not.toHaveBeenCalled();

    const password = screen.getByLabelText(/^Current password/);
    await userEvent.type(password, "Wrong-Password-1!");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({
      username: "alice2",
      current_password: "Wrong-Password-1!",
    });
    await waitFor(() => expect(password).toHaveAccessibleDescription(/isn't your current password/));
  });
});
