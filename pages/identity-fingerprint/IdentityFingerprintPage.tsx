import { useTranslation } from "react-i18next";
import {
  Button,
  Callout,
  Card,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextInput,
  Textarea,
  ToggleSwitch,
  surface,
} from "@code-proxy/ui";
import { CodexRecommendationsModal } from "./CodexRecommendationsModal";
import { ClaudeIdentityFingerprintTab } from "./components/ClaudeIdentityFingerprintTab";
import { CodexIdentityFingerprintTab } from "./components/CodexIdentityFingerprintTab";
import { Field, PreviewRow, ProviderNotice, SimplePanel } from "./components/FingerprintPanels";
import { GeminiIdentityFingerprintTab } from "./components/GeminiIdentityFingerprintTab";
import { XAIIdentityFingerprintTab } from "./components/XAIIdentityFingerprintTab";
import { KIMI_FIELDS, PROVIDERS, type ProviderTab } from "./fingerprintMerge";
import { RuntimeStatePanel } from "./RuntimeStatePanel";
import { useIdentityFingerprintState } from "./useIdentityFingerprintState";

export function IdentityFingerprintPage() {
  const { t } = useTranslation();
  const state = useIdentityFingerprintState();

  return (
    <div className="overflow-x-hidden">
      <PageHeader
        title={t("shell.nav_identity_fingerprint")}
        description={t("identity_fingerprint.description")}
      />
      <Card flat loading={state.loading}>
        <Tabs value={state.tab} onValueChange={(next) => state.setTab(next as ProviderTab)}>
          <TabsList>
            {PROVIDERS.map((provider) => (
              <TabsTrigger key={provider.id} value={provider.id}>
                {provider.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="codex" className="mt-5">
            <CodexIdentityFingerprintTab
              value={state.codex}
              customHeadersText={state.customHeadersText}
              availableTLSProfiles={state.availableTLSProfiles}
              previewItems={state.previewItems}
              loading={state.loading}
              saving={state.saving}
              onChange={state.updateCodex}
              onCustomHeadersChange={state.setCustomHeadersText}
              onOpenRecommendations={() => state.setCodexRecommendationsOpen(true)}
              onRestoreDefaults={state.restoreDefaults}
              onSave={() => void state.save()}
              runtimePanel={
                <RuntimeStatePanel
                  provider="codex"
                  status={state.providerStatus.codex}
                  learned={state.learnedRecords.codex}
                  effective={state.effectiveRecords.codex}
                  disabled={state.saving}
                  onClear={state.clearLearnedRecord}
                />
              }
            />
          </TabsContent>

          <TabsContent value="claude" className="mt-5">
            <ClaudeIdentityFingerprintTab
              value={state.claude}
              customHeadersText={state.claudeCustomHeadersText}
              previewItems={state.claudePreviewItems}
              loading={state.loading}
              saving={state.saving}
              onChange={state.updateClaude}
              onCustomHeadersChange={state.setClaudeCustomHeadersText}
              onRestoreDefaults={state.restoreClaudeDefaults}
              onSave={() => void state.saveClaude()}
              runtimePanel={
                <RuntimeStatePanel
                  provider="claude"
                  status={state.providerStatus.claude}
                  learned={state.learnedRecords.claude}
                  effective={state.effectiveRecords.claude}
                  disabled={state.saving}
                  onClear={state.clearLearnedRecord}
                />
              }
            />
          </TabsContent>

          <TabsContent value="gemini" className="mt-5">
            <GeminiIdentityFingerprintTab
              value={state.geminiFingerprint}
              customHeadersText={state.geminiCustomHeadersText}
              geminiHeadersText={state.geminiHeadersText}
              geminiKeyCount={state.geminiKeyCount}
              previewItems={state.geminiPreviewItems}
              loading={state.loading}
              saving={state.saving}
              onChange={state.updateGeminiFingerprint}
              onCustomHeadersChange={state.setGeminiCustomHeadersText}
              onGeminiHeadersChange={state.setGeminiHeadersText}
              onRestoreFingerprintDefaults={state.restoreGeminiFingerprintDefaults}
              onSaveFingerprint={() => void state.saveGeminiFingerprint()}
              onRestoreGeminiDefaults={state.restoreGeminiDefaults}
              onSaveGeminiHeaders={() => void state.saveGemini()}
              runtimePanel={
                <RuntimeStatePanel
                  provider="gemini"
                  status={state.providerStatus.gemini}
                  learned={state.learnedRecords.gemini}
                  effective={state.effectiveRecords.gemini}
                  disabled={state.saving}
                  onClear={state.clearLearnedRecord}
                />
              }
            />
          </TabsContent>

          <TabsContent value="xai" className="mt-5">
            <XAIIdentityFingerprintTab
              value={state.xaiFingerprint}
              customHeadersText={state.xaiCustomHeadersText}
              availableTLSProfiles={state.availableTLSProfiles}
              previewItems={state.xaiPreviewItems}
              loading={state.loading}
              saving={state.saving}
              onChange={state.updateXAIFingerprint}
              onCustomHeadersChange={state.setXAICustomHeadersText}
              onRestoreDefaults={state.restoreXAIDefaults}
              onSave={() => void state.saveXAI()}
              runtimePanel={
                <RuntimeStatePanel
                  provider="xai"
                  status={state.providerStatus.xai}
                  learned={state.learnedRecords.xai}
                  effective={state.effectiveRecords.xai}
                  disabled={state.saving}
                  onClear={state.clearLearnedRecord}
                />
              }
            />
          </TabsContent>

          <TabsContent value="kimi" className="mt-5">
            <div className="space-y-4">
              <section className={`${surface()} p-4`}>
                <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
                  <ToggleSwitch
                    checked={Boolean(state.kimiFingerprint.enabled)}
                    onCheckedChange={(enabled) => state.updateKimiFingerprint({ enabled })}
                    label={t("identity_fingerprint.kimi_enabled")}
                    description={t("identity_fingerprint.kimi_enabled_desc")}
                    disabled={state.saving}
                  />
                  <div className="flex w-full flex-wrap gap-2 2xl:w-auto 2xl:justify-end">
                    <Button
                      variant="secondary"
                      onClick={state.restoreKimiDefaults}
                      disabled={state.loading || state.saving}
                    >
                      {t("identity_fingerprint.restore_defaults")}
                    </Button>
                    <Button
                      onClick={() => void state.saveKimi()}
                      disabled={state.loading || state.saving}
                    >
                      {state.saving
                        ? t("identity_fingerprint.saving")
                        : t("identity_fingerprint.save_kimi")}
                    </Button>
                  </div>
                </div>
              </section>

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-4">
                  <SimplePanel
                    title={t("identity_fingerprint.kimi_title")}
                    description={t("identity_fingerprint.kimi_desc")}
                  >
                    <div className="grid gap-3 md:grid-cols-2">
                      {KIMI_FIELDS.map((field) => (
                        <Field
                          key={field.key}
                          label={t(field.labelKey)}
                          hint={field.hintKey ? t(field.hintKey) : undefined}
                        >
                          <TextInput
                            value={state.kimiFingerprint[field.key]}
                            onChange={(event) =>
                              state.updateKimiFingerprint({ [field.key]: event.target.value })
                            }
                            disabled={state.saving}
                            placeholder={t(field.placeholderKey)}
                          />
                        </Field>
                      ))}
                    </div>
                    <Field label={t("identity_fingerprint.custom_headers")}>
                      <Textarea
                        value={state.kimiCustomHeadersText}
                        onChange={(event) => state.setKimiCustomHeadersText(event.target.value)}
                        disabled={state.saving}
                        spellCheck={false}
                        className="font-mono"
                      />
                      <p className="mt-2 text-xs text-sn-label3">
                        {t("identity_fingerprint.kimi_custom_headers_hint")}
                      </p>
                    </Field>
                  </SimplePanel>
                </div>

                <div className="space-y-4">
                  <SimplePanel
                    title={t("identity_fingerprint.preview_title")}
                    description={t("identity_fingerprint.kimi_preview_desc")}
                  >
                    <div className="space-y-2">
                      {state.kimiPreviewItems.map(([label, value]) => (
                        <PreviewRow key={label} label={label} value={value} />
                      ))}
                    </div>
                    <ProviderNotice>{t("identity_fingerprint.kimi_notice")}</ProviderNotice>
                  </SimplePanel>
                  <RuntimeStatePanel
                    provider="kimi"
                    status={state.providerStatus.kimi}
                    learned={state.learnedRecords.kimi}
                    effective={state.effectiveRecords.kimi}
                    disabled={state.saving}
                    onClear={state.clearLearnedRecord}
                  />
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="antigravity" className="mt-5">
            <div className="space-y-4">
              <section className={`${surface()} p-4`}>
                <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
                  <ToggleSwitch
                    checked={Boolean(state.antigravityFingerprint.enabled)}
                    onCheckedChange={(enabled) => state.updateAntigravityFingerprint({ enabled })}
                    label={t("identity_fingerprint.antigravity_enabled")}
                    description={t("identity_fingerprint.antigravity_enabled_desc")}
                    disabled={state.saving}
                  />
                  <div className="flex w-full flex-wrap gap-2 2xl:w-auto 2xl:justify-end">
                    <Button
                      variant="secondary"
                      onClick={state.restoreAntigravityDefaults}
                      disabled={state.loading || state.saving}
                    >
                      {t("identity_fingerprint.restore_defaults")}
                    </Button>
                    <Button
                      onClick={() => void state.saveAntigravity()}
                      disabled={state.loading || state.saving}
                    >
                      {state.saving
                        ? t("identity_fingerprint.saving")
                        : t("identity_fingerprint.save_antigravity")}
                    </Button>
                  </div>
                </div>
              </section>

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-4">
                  <SimplePanel
                    title={t("identity_fingerprint.antigravity_title")}
                    description={t("identity_fingerprint.antigravity_desc")}
                  >
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field
                        label={t("identity_fingerprint.user_agent")}
                        hint={t("identity_fingerprint.antigravity_user_agent_hint")}
                      >
                        <TextInput
                          value={state.antigravityFingerprint["user-agent"]}
                          onChange={(event) =>
                            state.updateAntigravityFingerprint({
                              "user-agent": event.target.value,
                            })
                          }
                          disabled={state.saving}
                          placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                        />
                      </Field>
                      <Field
                        label={t("identity_fingerprint.version")}
                        hint={t("identity_fingerprint.antigravity_version_hint")}
                      >
                        <TextInput
                          value={state.antigravityFingerprint.version}
                          onChange={(event) =>
                            state.updateAntigravityFingerprint({ version: event.target.value })
                          }
                          disabled={state.saving}
                          placeholder={t("identity_fingerprint.auto_learn_placeholder")}
                        />
                      </Field>
                    </div>
                    <Field label={t("identity_fingerprint.custom_headers")}>
                      <Textarea
                        value={state.antigravityCustomHeadersText}
                        onChange={(event) =>
                          state.setAntigravityCustomHeadersText(event.target.value)
                        }
                        disabled={state.saving}
                        spellCheck={false}
                        className="font-mono"
                      />
                      <p className="mt-2 text-xs text-sn-label3">
                        {t("identity_fingerprint.antigravity_custom_headers_hint")}
                      </p>
                    </Field>
                  </SimplePanel>
                </div>

                <div className="space-y-4">
                  <SimplePanel
                    title={t("identity_fingerprint.preview_title")}
                    description={t("identity_fingerprint.antigravity_preview_desc")}
                  >
                    <div className="space-y-2">
                      {state.antigravityPreviewItems.map(([label, value]) => (
                        <PreviewRow key={label} label={label} value={value} />
                      ))}
                    </div>
                    <ProviderNotice>{t("identity_fingerprint.antigravity_notice")}</ProviderNotice>
                  </SimplePanel>
                  <RuntimeStatePanel
                    provider="antigravity"
                    status={state.providerStatus.antigravity}
                    learned={state.learnedRecords.antigravity}
                    effective={state.effectiveRecords.antigravity}
                    disabled={state.saving}
                    onClear={state.clearLearnedRecord}
                  />
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {state.error ? (
          <Callout
            tone="danger"
            role="alert"
            className="mt-4 colorful:text-rose-700 colorful:dark:text-rose-200"
          >
            {state.error}
          </Callout>
        ) : null}
      </Card>
      <CodexRecommendationsModal
        open={state.codexRecommendationsOpen}
        current={state.codex}
        currentCustomHeaders={state.parsedCodexCustomHeaders}
        onApply={state.applyCodexRecommendation}
        onClose={() => state.setCodexRecommendationsOpen(false)}
      />
    </div>
  );
}
