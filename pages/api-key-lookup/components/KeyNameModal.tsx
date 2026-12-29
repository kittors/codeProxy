import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Callout, FormField, Modal, TextInput } from "@code-proxy/ui";

/** 额度由管理员定的账号，新建、修改 Key 时能填的只有名称。 */
export function KeyNameModal({
  initial,
  existingNames,
  saving,
  serverError,
  onSubmit,
  onClose,
}: {
  /** 正在改名的 Key；新建时没有。 */
  initial?: string;
  existingNames: readonly string[];
  saving: boolean;
  serverError: string;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial ?? "");
  const [submitted, setSubmitted] = useState(false);
  const trimmed = name.trim();
  const issue = !trimmed
    ? t("validation.required")
    : existingNames.some((other) => other.trim().toLowerCase() === trimmed.toLowerCase())
      ? t("validation.duplicate_name")
      : "";
  const submit = () => {
    setSubmitted(true);
    if (!issue) onSubmit(trimmed);
  };
  const label = t("api_keys_page.form_name_label");
  return (
    <Modal
      open
      onClose={onClose}
      title={t(initial === undefined ? "api_keys_page.create_key" : "portal_desk.keys.rename")}
      description={t("portal_desk.keys.limits_managed")}
      size="sm"
      onSubmitShortcut={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={saving} onClick={submit}>
            {t(initial === undefined ? "api_keys_page.create_btn" : "api_keys_page.save_btn")}
          </Button>
        </>
      }
    >
      <FormField label={label} required error={submitted ? issue : undefined}>
        <TextInput
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("api_keys_page.form_name_placeholder")}
          aria-label={label}
          aria-invalid={submitted && issue ? true : undefined}
        />
      </FormField>
      {serverError ? (
        <Callout tone="danger" role="alert" className="mt-4">
          {serverError}
        </Callout>
      ) : null}
    </Modal>
  );
}
