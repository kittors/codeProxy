import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { TextInput } from "@code-proxy/ui";
import type { PrefixProxyEditorState } from "@code-proxy/domain";
import { ChannelCoolingField } from "@features/channel-cooling";
import { ModalSettingRow } from "./detail-modal/ModalSettingLayout";

interface AuthFileSchedulingFieldsProps {
  editor: PrefixProxyEditorState;
  setEditor: Dispatch<SetStateAction<PrefixProxyEditorState>>;
}

/**
 * 账号详情里影响调度的字段：并发上限与 429/5xx 冷却开关。都改在账号 JSON 上，随「保存」一起写回。
 * 采用统一 Satin 设置行（左标题说明、右紧凑定宽控件）。
 */
export function AuthFileSchedulingFields({ editor, setEditor }: AuthFileSchedulingFieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <ModalSettingRow
        label={t("auth_files.concurrency_limit_label")}
        htmlFor="auth-file-concurrency-limit"
        description={t("auth_files.concurrency_limit_hint")}
        controlWidth="sm"
        control={
          <TextInput
            id="auth-file-concurrency-limit"
            type="number"
            min="0"
            step="1"
            value={editor.concurrencyLimit}
            onChange={(e) => {
              const value = e.currentTarget.value;
              setEditor((prev) => ({ ...prev, concurrencyLimit: value }));
            }}
            placeholder={t("auth_files.concurrency_limit_placeholder")}
            aria-label={t("auth_files.concurrency_limit_label")}
            className="w-full font-mono tabular-nums"
          />
        }
      />
      <ChannelCoolingField
        scope="account"
        variant="field"
        layout="inline"
        value={editor.disableCooling}
        onChange={(disableCooling) => setEditor((prev) => ({ ...prev, disableCooling }))}
      />
    </>
  );
}
