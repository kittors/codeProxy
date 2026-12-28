import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import i18n from "@code-proxy/i18n";
import { EndUserSettingsMenu } from "../components/EndUserSettingsMenu";

const Where = () => <output>{useLocation().pathname}</output>;
const renderMenu = (props: Partial<Parameters<typeof EndUserSettingsMenu>[0]>) =>
  render(
    <MemoryRouter initialEntries={["/access/end-users"]}>
      <EndUserSettingsMenu canReadProfiles={false} canReadPortalSettings={false} {...props} />
      <Where />
    </MemoryRouter>,
  );

describe("EndUserSettingsMenu", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  test("goes straight to the page behind each entry", async () => {
    renderMenu({ canReadProfiles: true, canReadPortalSettings: true });
    await userEvent.click(screen.getByRole("button", { name: "More settings" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Portal Settings" }));
    expect(screen.getByRole("status")).toHaveTextContent("/access/portal-settings");
  });

  test("lists only what the person may open, and nothing at all when that is nothing", async () => {
    const onOpenFreezes = vi.fn();
    const { unmount } = renderMenu({ onOpenFreezes });
    await userEvent.click(screen.getByRole("button", { name: "More settings" }));
    expect(await screen.findAllByRole("menuitem")).toHaveLength(1);
    await userEvent.click(screen.getByRole("menuitem"));
    expect(onOpenFreezes).toHaveBeenCalledOnce();
    unmount();

    renderMenu({});
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
