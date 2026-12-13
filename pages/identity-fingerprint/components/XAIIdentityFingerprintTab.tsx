import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { XAIIdentityFingerprint } from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { Button, TextInput, Textarea, ToggleSwitch, surface } from "@code-proxy/ui";
import { Field, PreviewRow, ProviderNotice, SimplePanel } from "./FingerprintPanels";
import { TLSFingerprintSection } from "./TLSFingerprintSection";

export interface XAIIdentityFingerprintTabProps {
  value: Required<XAIIdentityFingerprint>;
  customHeadersText: string;
  availableTLSProfiles: string[];
  previewItems: Array<[string, string]>;
  loading: boolean;
  saving: boolean;
  onChange: (patch: Partial<XAIIdentityFingerprint>) => void;
  onCustomHeadersChange: (next: string) => void;
  onRestoreDefaults: () => void;
  onSave: () => void;
  runtimePanel: ReactNode;
}

export function XAIIdentityFingerprintTab({
  value,
  customHeadersText,
  availableTLSProfiles,
  previewItems,
  loading,
  saving,
  onChange,
  onCustomHeadersChange,
  onRestoreDefaults,
  onSave,
  runtimePanel,
}: XAIIdentityFingerprintTabProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <section className={`${surface()} p-4`}>
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
          <ToggleSwitch
            checked={Boolean(value.enabled)}
            onCheckedChange={(enabled) => onChange({ enabled })}
            label={t("identity_fingerprint.xai_enabled")}
            description={t("identity_fingerprint.xai_enabled_desc")}
            disabled={saving}
          />
          <div className="flex w-full flex-wrap gap-2 2xl:w-auto 2xl:justify-end">
            <Button
              variant="secondary"
              onClick={onRestoreDefaults}
              disabled={loading || saving}
            >
              {t("identity_fingerprint.restore_defaults")}
            </Button>
            <Button onClick={onSave} disabled={loading || saving}>
              {saving ? t("identity_fingerprint.saving") : t("identity_fingerprint.save_xai")}
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <TLSFingerprintSection
            value={value["tls-fingerprint"]}
            availableProfiles={availableTLSProfiles}
            recommendedProfile="rustls"
            title={t("identity_fingerprint.xai_tls_title")}
            description={t("identity_fingerprint.xai_tls_desc")}
            enabledLabel={t("identity_fingerprint.xai_tls_enabled")}
            enabledDescription={t("identity_fingerprint.xai_tls_enabled_desc")}
            profileHint={t("identity_fingerprint.xai_tls_profile_hint")}
            disabled={saving}
            onChange={(nextTLS) => onChange({ "tls-fingerprint": nextTLS })}
          />

          <SimplePanel
            title={t("identity_fingerprint.xai_title")}
            description={t("identity_fingerprint.xai_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field
                label={t("identity_fingerprint.user_agent")}
                hint={t("identity_fingerprint.xai_user_agent_hint")}
              >
                <TextInput
                  value={value["user-agent"]}
                  onChange={(event) => onChange({ "user-agent": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field
                label={t("identity_fingerprint.xai_client_identifier")}
                hint={t("identity_fingerprint.xai_client_identifier_hint")}
              >
                <TextInput
                  value={value["x-grok-client-identifier"]}
                  onChange={(event) =>
                    onChange({ "x-grok-client-identifier": event.target.value })
                  }
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field
                label={t("identity_fingerprint.xai_client_version")}
                hint={t("identity_fingerprint.xai_client_version_hint")}
              >
                <TextInput
                  value={value["x-grok-client-version"]}
                  onChange={(event) => onChange({ "x-grok-client-version": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
            </div>
            <Field label={t("identity_fingerprint.custom_headers")}>
              <Textarea
                value={customHeadersText}
                onChange={(event) => onCustomHeadersChange(event.target.value)}
                disabled={saving}
                spellCheck={false}
                className="font-mono"
              />
              <p className="mt-2 text-xs text-sn-label3">
                {t("identity_fingerprint.xai_custom_headers_hint")}
              </p>
            </Field>
          </SimplePanel>
        </div>

        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.preview_title")}
            description={t("identity_fingerprint.xai_preview_desc")}
          >
            <div className="space-y-2">
              {previewItems.map(([label, itemValue]) => (
                <PreviewRow key={label} label={label} value={itemValue} />
              ))}
            </div>
            <ProviderNotice>{t("identity_fingerprint.xai_notice")}</ProviderNotice>
          </SimplePanel>
          {runtimePanel}
        </div>
      </div>
    </div>
  );
}
