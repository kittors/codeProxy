import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { Select, ToggleSwitch } from "@code-proxy/ui";
import type { CodexImageGenerationBridgeEditorState } from "@code-proxy/domain";
import { ModalSettingRow } from "./detail-modal/ModalSettingLayout";

/**
 * Per-account Codex image generation settings.
 *
 * The bridge injects a Responses-native image_generation tool for clients that
 * cannot expose a local image_gen namespace. Which image model that tool asks
 * for comes from the server with the account, not from a constant here, because
 * Codex adds releases over time.
 *
 * 纯正 Satin 设置行：无大灰卡片外壳、无重复「已启用/已禁用」胶囊、合并单一干净开关行，
 * 详细说明收入 `?` 悬浮提示，关闭时自然收起生图模型子行以释放垂直空间。
 */
export function CodexImageGenerationBridgePanel({
  editor,
  setEditor,
}: {
  editor: CodexImageGenerationBridgeEditorState;
  setEditor: Dispatch<SetStateAction<CodexImageGenerationBridgeEditorState>>;
}) {
  const { t } = useTranslation();
  if (!editor.supported) return null;

  const modelOptions = [
    // The default option is not one of the releases: leaving it selected keeps
    // the account following whatever the build defaults to, including after that
    // default changes.
    { value: "", label: t("auth_files.codex_image_generation_model_default") },
    ...editor.availableModels.map((model) => ({
      value: model.id,
      label: model.display_name?.trim() ? `${model.display_name} · ${model.id}` : model.id,
    })),
  ];

  const bridgeDetailTooltip = `${t("auth_files.codex_image_generation_bridge_desc")}\n${t("auth_files.codex_image_generation_bridge_toggle_hint")}`;

  return (
    <div className="min-w-0" data-testid="codex-image-generation-bridge-panel">
      <ModalSettingRow
        label={t("auth_files.codex_image_generation_bridge_title")}
        description={t("auth_files.codex_image_generation_bridge_short")}
        infoTooltip={bridgeDetailTooltip}
        error={editor.error}
        controlWidth="auto"
        control={
          <div data-testid="codex-image-generation-bridge-toggle">
            <ToggleSwitch
              checked={editor.enabled}
              onCheckedChange={(checked) =>
                setEditor((prev) => ({ ...prev, enabled: checked, error: null }))
              }
              disabled={editor.saving}
              ariaLabel={t("auth_files.codex_image_generation_bridge_toggle")}
            />
          </div>
        }
      >
        {editor.enabled && editor.availableModels.length > 0 ? (
          <div
            className="border-t border-sn-line/70 pt-3 pl-4"
            data-testid="codex-image-generation-model-select"
          >
            <ModalSettingRow
              className="py-0"
              label={t("auth_files.codex_image_generation_model_label")}
              htmlFor="codex-image-generation-model"
              description={t("auth_files.codex_image_generation_model_short")}
              infoTooltip={t("auth_files.codex_image_generation_model_hint")}
              controlWidth="md"
              control={
                <Select
                  id="codex-image-generation-model"
                  value={editor.model}
                  onChange={(value) =>
                    setEditor((prev) => ({ ...prev, model: value, error: null }))
                  }
                  options={modelOptions}
                  disabled={editor.saving}
                  aria-label={t("auth_files.codex_image_generation_model_label")}
                  className="w-full"
                />
              }
            />
          </div>
        ) : null}
      </ModalSettingRow>
    </div>
  );
}
