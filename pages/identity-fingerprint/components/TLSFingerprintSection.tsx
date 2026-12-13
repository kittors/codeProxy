import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { TLSFingerprintConfig } from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { Select, ToggleSwitch } from "@code-proxy/ui";
import { Field, SimplePanel } from "./FingerprintPanels";

const DEFAULT_TLS_PROFILES = [
  "rustls",
  "chrome",
  "firefox",
  "safari",
  "edge",
  "ios",
  "android",
  "randomized",
] as const;

export interface TLSFingerprintSectionProps {
  value: TLSFingerprintConfig;
  availableProfiles?: string[];
  recommendedProfile: string;
  title: string;
  description: string;
  enabledLabel: string;
  enabledDescription: string;
  profileHint: string;
  disabled?: boolean;
  onChange: (next: TLSFingerprintConfig) => void;
}

export function TLSFingerprintSection({
  value,
  availableProfiles,
  recommendedProfile,
  title,
  description,
  enabledLabel,
  enabledDescription,
  profileHint,
  disabled,
  onChange,
}: TLSFingerprintSectionProps) {
  const { t } = useTranslation();

  const options = useMemo(() => {
    const source =
      availableProfiles && availableProfiles.length > 0
        ? availableProfiles
        : [...DEFAULT_TLS_PROFILES];
    const unique = Array.from(new Set([recommendedProfile, ...source].filter(Boolean)));
    return unique.map((profile) => {
      const key = `identity_fingerprint.tls_profile_${profile}`;
      const baseLabel = t(key, { defaultValue: profile });
      const label =
        profile === recommendedProfile
          ? `${baseLabel} (${t("identity_fingerprint.tls_profile_recommended")})`
          : baseLabel;
      return { value: profile, label };
    });
  }, [availableProfiles, recommendedProfile, t]);

  const effectiveProfile = value.profile?.trim() || recommendedProfile;

  return (
    <SimplePanel title={title} description={description}>
      <ToggleSwitch
        checked={Boolean(value.enabled)}
        onCheckedChange={(enabled) =>
          onChange({
            enabled,
            profile: value.profile?.trim() || recommendedProfile,
          })
        }
        label={enabledLabel}
        description={enabledDescription}
        disabled={disabled}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t("identity_fingerprint.tls_profile_label")} hint={profileHint}>
          <Select
            value={effectiveProfile}
            onChange={(profile) =>
              onChange({
                enabled: Boolean(value.enabled),
                profile,
              })
            }
            options={options}
            aria-label={t("identity_fingerprint.tls_profile_label")}
            className={[
              "w-full justify-between",
              disabled || !value.enabled ? "pointer-events-none opacity-60" : null,
            ]
              .filter(Boolean)
              .join(" ")}
          />
        </Field>
      </div>
    </SimplePanel>
  );
}
