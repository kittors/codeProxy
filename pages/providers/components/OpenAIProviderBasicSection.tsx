import { useTranslation } from "react-i18next";
import { diagnoseUrl } from "@code-proxy/domain";
import { FormField, TextInput } from "@code-proxy/ui";
import { ChannelCoolingField, useChannelCoolingSupported } from "@features/channel-cooling";
import { CodexToolBridgeSection } from "./CodexToolBridgeSection";
import { KeyValueInputList } from "../KeyValueInputList";
import { buildModelsEndpoint } from "../providers-helpers";
import type { OpenAIDraft } from "../providers-helpers";

/**
 * 一组字段。弹窗本身就是一层，组与组之间靠留白分开，不再各自套一张描边卡片——以前一个页签里
 * 叠着五六张描边小卡，读起来像一摞框。
 */
const FieldGroup = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;

interface OpenAIProviderBasicSectionProps {
  openaiDraft: OpenAIDraft;
  setOpenaiDraft: (value: React.SetStateAction<OpenAIDraft>) => void;
}

export function OpenAIProviderBasicSection({
  openaiDraft,
  setOpenaiDraft,
}: OpenAIProviderBasicSectionProps) {
  const { t } = useTranslation();
  const coolingSupported = useChannelCoolingSupported();
  const baseUrlIssue = openaiDraft.baseUrl.trim()
    ? diagnoseUrl(openaiDraft.baseUrl, { protocols: ["http", "https"] })
    : null;
  const baseUrlError = baseUrlIssue
    ? t(`validation.${baseUrlIssue.key}`, { ...baseUrlIssue.params, defaultValue: t("validation.url") })
    : null;

  return (
    <div className="space-y-6">
      <FieldGroup>
        {openaiDraft.id ? (
          <div className="mb-4 rounded-xl border border-sn-line px-4 py-3">
            <p className="text-xs font-semibold text-sn-label3">
              {t("content_moderation.channel_id")}
            </p>
            <p className="mt-1 break-all font-mono text-xs text-sn-label2">
              {openaiDraft.id}
            </p>
          </div>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-sn-label">
              {t("providers.name")}
            </p>
            <TextInput
              value={openaiDraft.name}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setOpenaiDraft((prev) => ({ ...prev, name: value }));
              }}
              placeholder={t("providers.name_placeholder")}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-sn-label">
              {t("providers.base_url")}
            </p>
            <TextInput
              value={openaiDraft.baseUrl}
              invalid={Boolean(baseUrlError)}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setOpenaiDraft((prev) => ({ ...prev, baseUrl: value }));
              }}
              placeholder={t("providers.base_url_placeholder")}
            />
            {baseUrlError ? (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {baseUrlError}
              </p>
            ) : null}
            {openaiDraft.baseUrl.trim() ? (
              <p className="text-xs text-sn-label3">
                {t("providers.models_fetch_url")}
                {buildModelsEndpoint(openaiDraft.baseUrl)}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <FormField label={t("providers.prefix_optional")} optional>
            <TextInput
              value={openaiDraft.prefix}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setOpenaiDraft((prev) => ({ ...prev, prefix: value }));
              }}
              placeholder={t("providers.prefix_placeholder")}
            />
          </FormField>
          <FormField label={t("providers.priority_label")} optional>
            <TextInput
              value={openaiDraft.priorityText}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setOpenaiDraft((prev) => ({ ...prev, priorityText: value }));
              }}
              placeholder={t("providers.priority_placeholder")}
              inputMode="numeric"
            />
          </FormField>
          <FormField label={t("providers.test_model_label")} optional>
            <TextInput
              value={openaiDraft.testModel}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setOpenaiDraft((prev) => ({ ...prev, testModel: value }));
              }}
              placeholder={t("providers.test_model_placeholder")}
            />
          </FormField>
        </div>
      </FieldGroup>

      <FieldGroup>
        <KeyValueInputList
          title={t("providers.provider_headers")}
          entries={openaiDraft.headersEntries}
          onChange={(next) => setOpenaiDraft((prev) => ({ ...prev, headersEntries: next }))}
        />
      </FieldGroup>

      {coolingSupported ? (
        <FieldGroup>
          <ChannelCoolingField
            scope="channel"
            value={openaiDraft.coolingMode}
            onChange={(coolingMode) => setOpenaiDraft((prev) => ({ ...prev, coolingMode }))}
          />
        </FieldGroup>
      ) : null}

      <CodexToolBridgeSection
        provider="openai-compatibility"
        checked={openaiDraft.codexToolBridge}
        present={openaiDraft.codexToolBridgePresent}
        onCheckedChange={(codexToolBridge) =>
          setOpenaiDraft((prev) => ({ ...prev, codexToolBridge }))
        }
      />
    </div>
  );
}
