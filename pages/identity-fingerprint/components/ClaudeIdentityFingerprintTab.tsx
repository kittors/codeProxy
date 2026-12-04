import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ClaudeIdentityFingerprint } from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { Button, Select, TextInput, Textarea, ToggleSwitch, surface } from "@code-proxy/ui";
import { SESSION_MODE_OPTIONS } from "../fingerprintMerge";
import { Field, PreviewRow, ProviderNotice, SimplePanel } from "./FingerprintPanels";

export interface ClaudeIdentityFingerprintTabProps {
  value: Required<ClaudeIdentityFingerprint>;
  customHeadersText: string;
  previewItems: Array<[string, string]>;
  loading: boolean;
  saving: boolean;
  onChange: (patch: Partial<ClaudeIdentityFingerprint>) => void;
  onCustomHeadersChange: (next: string) => void;
  onRestoreDefaults: () => void;
  onSave: () => void;
  runtimePanel: ReactNode;
}

export function ClaudeIdentityFingerprintTab({
  value,
  customHeadersText,
  previewItems,
  loading,
  saving,
  onChange,
  onCustomHeadersChange,
  onRestoreDefaults,
  onSave,
  runtimePanel,
}: ClaudeIdentityFingerprintTabProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <section className={`${surface()} p-4`}>
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
          <ToggleSwitch
            checked={Boolean(value.enabled)}
            onCheckedChange={(enabled) => onChange({ enabled })}
            label={t("identity_fingerprint.claude_enabled")}
            description={t("identity_fingerprint.claude_enabled_desc")}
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
              {saving ? t("identity_fingerprint.saving") : t("identity_fingerprint.save_claude")}
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.claude_title")}
            description={t("identity_fingerprint.claude_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field
                label={t("identity_fingerprint.claude_cli_version")}
                hint={t("identity_fingerprint.claude_cli_version_hint")}
              >
                <TextInput
                  value={value["cli-version"]}
                  onChange={(event) => onChange({ "cli-version": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field label={t("identity_fingerprint.claude_entrypoint")}>
                <TextInput
                  value={value.entrypoint}
                  onChange={(event) => onChange({ entrypoint: event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field
                label={t("identity_fingerprint.user_agent")}
                hint={t("identity_fingerprint.claude_user_agent_hint")}
              >
                <TextInput
                  value={value["user-agent"]}
                  onChange={(event) => onChange({ "user-agent": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field label={t("identity_fingerprint.claude_anthropic_beta")}>
                <TextInput
                  value={value["anthropic-beta"]}
                  onChange={(event) => onChange({ "anthropic-beta": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
            </div>
          </SimplePanel>

          <SimplePanel
            title={t("identity_fingerprint.claude_stainless_title")}
            description={t("identity_fingerprint.claude_stainless_desc")}
          >
            <div className="grid gap-3 md:grid-cols-3">
              <Field label={t("identity_fingerprint.claude_stainless_package_version")}>
                <TextInput
                  value={value["stainless-package-version"]}
                  onChange={(event) =>
                    onChange({ "stainless-package-version": event.target.value })
                  }
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field label={t("identity_fingerprint.claude_stainless_runtime_version")}>
                <TextInput
                  value={value["stainless-runtime-version"]}
                  onChange={(event) =>
                    onChange({ "stainless-runtime-version": event.target.value })
                  }
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field
                label={t("identity_fingerprint.claude_stainless_timeout")}
                hint={t("identity_fingerprint.claude_timeout_hint")}
              >
                <TextInput
                  value={value["stainless-timeout"]}
                  onChange={(event) => onChange({ "stainless-timeout": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
            </div>
          </SimplePanel>

          <SimplePanel
            title={t("identity_fingerprint.session_title")}
            description={t("identity_fingerprint.claude_session_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t("identity_fingerprint.session_mode")}>
                <Select
                  value={value["session-mode"]}
                  onChange={(nextValue) =>
                    onChange({
                      "session-mode": nextValue as ClaudeIdentityFingerprint["session-mode"],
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
            <Field
              label={t("identity_fingerprint.claude_device_id")}
              hint={t("identity_fingerprint.claude_device_id_hint")}
            >
              <TextInput
                value={value["device-id"]}
                onChange={(event) => onChange({ "device-id": event.target.value })}
                disabled={saving}
              />
            </Field>
            <Field label={t("identity_fingerprint.custom_headers")}>
              <Textarea
                value={customHeadersText}
                onChange={(event) => onCustomHeadersChange(event.target.value)}
                disabled={saving}
                spellCheck={false}
                className="font-mono"
              />
              <p className="mt-2 text-xs text-sn-label3">
                {t("identity_fingerprint.claude_custom_headers_hint")}
              </p>
            </Field>
          </SimplePanel>
        </div>

        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.preview_title")}
            description={t("identity_fingerprint.claude_preview_desc")}
          >
            <div className="space-y-2">
              {previewItems.map(([label, itemValue]) => (
                <PreviewRow key={label} label={label} value={itemValue} />
              ))}
            </div>
            <ProviderNotice>{t("identity_fingerprint.claude_notice")}</ProviderNotice>
          </SimplePanel>
          {runtimePanel}
        </div>
      </div>
    </div>
  );
}
