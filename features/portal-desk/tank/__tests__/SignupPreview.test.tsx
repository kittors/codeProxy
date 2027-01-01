import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import i18n from "@code-proxy/i18n";
import { SignupPreview } from "../SignupPreview";

const SETTINGS = {
  open: true,
  emailVerification: true,
  inviteCodes: true,
  inviteRequired: false,
  creditUsd: 5,
};

describe("SignupPreview", () => {
  beforeEach(() => i18n.changeLanguage("en"));

  test("shows whose sign-up it is, and nothing in its place when the tenant has no name", () => {
    const { unmount } = render(<SignupPreview {...SETTINGS} tenantName="Acme Labs" />);
    const preview = within(screen.getByTestId("signup-preview"));
    expect(preview.getAllByText("Acme Labs")[0]).toBeInTheDocument();
    expect(preview.getByText("Sign in")).toBeInTheDocument();

    unmount();
    render(<SignupPreview {...SETTINGS} tenantName="" />);
    expect(document.querySelector(".dk-signup-preview-host")).not.toBeInTheDocument();
  });
});
