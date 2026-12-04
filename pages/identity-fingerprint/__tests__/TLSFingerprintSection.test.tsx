import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { TLSFingerprintSection } from "../components/TLSFingerprintSection";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key,
  }),
}));

describe("TLSFingerprintSection", () => {
  test("toggles enabled state while keeping recommended rustls profile", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <TLSFingerprintSection
        value={{ enabled: false, profile: "" }}
        availableProfiles={["chrome", "firefox", "rustls"]}
        recommendedProfile="rustls"
        title="TLS Title"
        description="TLS Desc"
        enabledLabel="Enable TLS"
        enabledDescription="Enable Desc"
        profileHint="Profile Hint"
        onChange={onChange}
      />,
    );

    const toggle = screen.getByRole("switch");
    await user.click(toggle);

    expect(onChange).toHaveBeenCalledWith({ enabled: true, profile: "rustls" });
  });

  test("renders rustls profile marked as recommended when enabled", () => {
    render(
      <TLSFingerprintSection
        value={{ enabled: true, profile: "rustls" }}
        availableProfiles={["chrome", "rustls"]}
        recommendedProfile="rustls"
        title="TLS Title"
        description="TLS Desc"
        enabledLabel="Enable TLS"
        enabledDescription="Enable Desc"
        profileHint="Profile Hint"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/rustls/i)).toBeTruthy();
  });
});
