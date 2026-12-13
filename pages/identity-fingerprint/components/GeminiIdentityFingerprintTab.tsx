import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { GeminiIdentityFingerprint } from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { Button, TextInput, Textarea, ToggleSwitch, surface } from "@code-proxy/ui";
import {
  Field,
  PreviewRow,
  ProviderActions,
  ProviderNotice,
  SimplePanel,
} from "./FingerprintPanels";

export interface GeminiIdentityFingerprintTabProps {
  value: Required<GeminiIdentityFingerprint>;
  customHeadersText: string;
  geminiHeadersText: string;
  geminiKeyCount: number;
  previewItems: Array<[string, string]>;
  loading: boolean;
  saving: boolean;
  onChange: (patch: Partial<GeminiIdentityFingerprint>) => void;
  onCustomHeadersChange: (next: string) => void;
  onGeminiHeadersChange: (next: string) => void;
  onRestoreFingerprintDefaults: () => void;
  onSaveFingerprint: () => void;
  onRestoreGeminiDefaults: () => void;
  onSaveGeminiHeaders: () => void;
  runtimePanel: ReactNode;
}

export function GeminiIdentityFingerprintTab({
  value,
  customHeadersText,
  geminiHeadersText,
  geminiKeyCount,
  previewItems,
  loading,
  saving,
  onChange,
  onCustomHeadersChange,
  onGeminiHeadersChange,
  onRestoreFingerprintDefaults,
  onSaveFingerprint,
  onRestoreGeminiDefaults,
  onSaveGeminiHeaders,
  runtimePanel,
}: GeminiIdentityFingerprintTabProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <section className={`${surface()} p-4`}>
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
          <ToggleSwitch
            checked={Boolean(value.enabled)}
            onCheckedChange={(enabled) => onChange({ enabled })}
            label={t("identity_fingerprint.gemini_enabled")}
            description={t("identity_fingerprint.gemini_enabled_desc")}
            disabled={saving}
          />
          <div className="flex w-full flex-wrap gap-2 2xl:w-auto 2xl:justify-end">
            <Button
              variant="secondary"
              onClick={onRestoreFingerprintDefaults}
              disabled={loading || saving}
            >
              {t("identity_fingerprint.restore_defaults")}
            </Button>
            <Button onClick={onSaveFingerprint} disabled={loading || saving}>
              {saving
                ? t("identity_fingerprint.saving")
                : t("identity_fingerprint.save_gemini_fingerprint")}
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.gemini_fingerprint_title")}
            description={t("identity_fingerprint.gemini_fingerprint_desc")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <Field
                label={t("identity_fingerprint.user_agent")}
                hint={t("identity_fingerprint.gemini_user_agent_hint")}
              >
                <TextInput
                  value={value["user-agent"]}
                  onChange={(event) => onChange({ "user-agent": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
              <Field label={t("identity_fingerprint.gemini_api_client")}>
                <TextInput
                  value={value["x-goog-api-client"]}
                  onChange={(event) => onChange({ "x-goog-api-client": event.target.value })}
                  disabled={saving}
                  placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                />
              </Field>
            </div>
            <Field label={t("identity_fingerprint.gemini_client_metadata")}>
              <TextInput
                value={value["client-metadata"]}
                onChange={(event) => onChange({ "client-metadata": event.target.value })}
                disabled={saving}
                placeholder={t("identity_fingerprint.auto_learn_placeholder")}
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
                {t("identity_fingerprint.gemini_custom_headers_hint")}
              </p>
            </Field>
          </SimplePanel>

          <SimplePanel
            title={t("identity_fingerprint.gemini_title")}
            description={t("identity_fingerprint.gemini_desc")}
          >
            <Field label={t("identity_fingerprint.headers_json")}>
              <Textarea
                value={geminiHeadersText}
                onChange={(event) => onGeminiHeadersChange(event.target.value)}
                disabled={saving}
                spellCheck={false}
                className="min-h-36 font-mono"
              />
              <p className="mt-2 text-xs text-sn-label3">
                {t("identity_fingerprint.gemini_headers_hint")}
              </p>
            </Field>
            <ProviderActions
              restoreLabel={t("identity_fingerprint.restore_defaults")}
              saveLabel={
                saving ? t("identity_fingerprint.saving") : t("identity_fingerprint.save_gemini")
              }
              onRestore={onRestoreGeminiDefaults}
              onSave={onSaveGeminiHeaders}
              disabled={loading || saving || geminiKeyCount === 0}
            />
          </SimplePanel>
        </div>

        <div className="space-y-4">
          <SimplePanel
            title={t("identity_fingerprint.preview_title")}
            description={t("identity_fingerprint.gemini_preview_desc")}
          >
            <div className="space-y-2">
              {previewItems.map(([label, itemValue]) => (
                <PreviewRow key={label} label={label} value={itemValue} />
              ))}
              <PreviewRow
                label={t("identity_fingerprint.gemini_key_count")}
                value={t("identity_fingerprint.gemini_key_count_value", {
                  count: geminiKeyCount,
                })}
              />
            </div>
            <ProviderNotice>
              {geminiKeyCount > 0
                ? t("identity_fingerprint.gemini_notice")
                : t("identity_fingerprint.gemini_empty_notice")}
            </ProviderNotice>
          </SimplePanel>
          {runtimePanel}
        </div>
      </div>
    </div>
  );
}
