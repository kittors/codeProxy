import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SlidersHorizontal } from "@code-proxy/ui/icons";
import type { CodexIdentityFingerprint } from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { Button, Select, TextInput, Textarea, ToggleSwitch, surface } from "@code-proxy/ui";
import { SESSION_MODE_OPTIONS } from "../fingerprintMerge";
import { Field, PreviewRow, ProviderNotice, SimplePanel } from "./FingerprintPanels";
import { TLSFingerprintSection } from "./TLSFingerprintSection";

export interface CodexIdentityFingerprintTabProps {
  value: Required<CodexIdentityFingerprint>;
  customHeadersText: string;
  availableTLSProfiles: string[];
  previewItems: Array<[string, string]>;
  loading: boolean;
  saving: boolean;
  onChange: (patch: Partial<CodexIdentityFingerprint>) => void;
  onCustomHeadersChange: (next: string) => void;
  onOpenRecommendations: () => void;
  onRestoreDefaults: () => void;
  onSave: () => void;
  runtimePanel: ReactNode;
}

export function CodexIdentityFingerprintTab({
  value,
  customHeadersText,
  availableTLSProfiles,
  previewItems,
  loading,
  saving,
  onChange,
  onCustomHeadersChange,
  onOpenRecommendations,
  onRestoreDefaults,
  onSave,
  runtimePanel,
}: CodexIdentityFingerprintTabProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <section className={`${surface()} p-4`}>
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
          <ToggleSwitch
            checked={Boolean(value.enabled)}
            onCheckedChange={(enabled) => onChange({ enabled })}
            label={t("identity_fingerprint.codex_enabled")}
            description={t("identity_fingerprint.codex_enabled_desc")}
            disabled={saving}
          />
          <div className="flex w-full flex-wrap gap-2 2xl:w-auto 2xl:justify-end">
            <Button
              variant="secondary"
              onClick={onOpenRecommendations}
              disabled={loading || saving}
            >
              <SlidersHorizontal size={15} />
              {t("identity_fingerprint.recommend_open")}
            </Button>
            <Button
              variant="secondary"
              onClick={onRestoreDefaults}
              disabled={loading || saving}
            >
              {t("identity_fingerprint.restore_defaults")}
            </Button>
            <Button onClick={onSave} disabled={loading || saving}>
              {saving ? t("identity_fingerprint.saving") : t("identity_fingerprint.save")}
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.basic_title")}
            description={t("identity_fingerprint.basic_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field
                label={t("identity_fingerprint.user_agent")}
                hint={t("identity_fingerprint.user_agent_hint")}
              >
                <TextInput
                  value={value["user-agent"]}
                  onChange={(event) => onChange({ "user-agent": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field
                label={t("identity_fingerprint.version")}
                hint={t("identity_fingerprint.version_hint")}
              >
                <TextInput
                  value={value.version}
                  onChange={(event) => onChange({ version: event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
            </div>
          </SimplePanel>

          <SimplePanel
            title={t("identity_fingerprint.session_title")}
            description={t("identity_fingerprint.session_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t("identity_fingerprint.session_mode")}>
                <Select
                  value={value["session-mode"]}
                  onChange={(nextValue) =>
                    onChange({
                      "session-mode": nextValue as CodexIdentityFingerprint["session-mode"],
                    })
                  }
                  options={SESSION_MODE_OPTIONS.map((option) => ({
                    value: option.value,
                    label: t(option.labelKey),
                  }))}
                  aria-label={t("identity_fingerprint.session_mode")}
                  className={[
                    "w-full justify-between",
                    saving ? "pointer-events-none opacity-60" : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                />
              </Field>
              <Field
                label={t("identity_fingerprint.session_id")}
                hint={t("identity_fingerprint.session_id_hint")}
              >
                <TextInput
                  value={value["session-id"]}
                  onChange={(event) => onChange({ "session-id": event.target.value })}
                  disabled={saving || value["session-mode"] !== "fixed"}
                  placeholder={t("identity_fingerprint.session_id_placeholder")}
                />
              </Field>
            </div>
          </SimplePanel>

          <SimplePanel
            title={t("identity_fingerprint.advanced_title")}
            description={t("identity_fingerprint.advanced_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t("identity_fingerprint.originator")}>
                <TextInput
                  value={value.originator}
                  onChange={(event) => onChange({ originator: event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field label={t("identity_fingerprint.websocket_beta")}>
                <TextInput
                  value={value["websocket-beta"]}
                  onChange={(event) => onChange({ "websocket-beta": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field label={t("identity_fingerprint.codex_beta_features")}>
                <TextInput
                  value={value["x-codex-beta-features"]}
                  onChange={(event) => onChange({ "x-codex-beta-features": event.target.value })}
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
                {t("identity_fingerprint.custom_headers_hint")}
              </p>
            </Field>
          </SimplePanel>

          <TLSFingerprintSection
            value={value["tls-fingerprint"]}
            availableProfiles={availableTLSProfiles}
            recommendedProfile="chrome"
            title={t("identity_fingerprint.codex_tls_title")}
            description={t("identity_fingerprint.codex_tls_desc")}
            enabledLabel={t("identity_fingerprint.codex_tls_enabled")}
            enabledDescription={t("identity_fingerprint.codex_tls_enabled_desc")}
            profileHint={t("identity_fingerprint.codex_tls_profile_hint")}
            disabled={saving}
            onChange={(nextTLS) => onChange({ "tls-fingerprint": nextTLS })}
          />
        </div>

        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.preview_title")}
            description={t("identity_fingerprint.preview_desc")}
          >
            <div className="space-y-2">
              {previewItems.map(([label, itemValue]) => (
                <PreviewRow key={label} label={label} value={itemValue} />
              ))}
            </div>
            <ProviderNotice>{t("identity_fingerprint.notice_desc")}</ProviderNotice>
          </SimplePanel>
          {runtimePanel}
        </div>
      </div>
    </div>
  );
}
