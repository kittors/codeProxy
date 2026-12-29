import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiKeyEntriesApi, type ApiKeyEntry } from "@code-proxy/api-client";
import { Coins } from "@code-proxy/ui/icons";
import { Button, Modal, useToast } from "@code-proxy/ui";
import {
  PricingEditor,
  draftToPricing,
  emptyPricingDraft,
  pricingToDraft,
  validatePricingDraft,
  type ModelOption,
} from "@features/access-policy";

/** 没有归属用户的 Key 单独设计费倍率：上一层就是它绑的额度模板，没绑就是原价。 */
export function KeyPricingModal({
  entry,
  name,
  catalog,
  describeError,
  onClose,
  onSaved,
}: {
  entry: ApiKeyEntry | null;
  name: string;
  catalog: readonly ModelOption[];
  /** 报错里可能带着完整的 Key，由调用方遮掉。 */
  describeError: (reason: unknown) => string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [draft, setDraft] = useState(emptyPricingDraft);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!entry) return;
    setDraft(pricingToDraft(entry.pricing));
    setSubmitted(false);
    setError("");
  }, [entry]);

  const issues = validatePricingDraft(draft);

  const save = async () => {
    setSubmitted(true);
    if (!entry?.id || saving || Object.keys(issues).length > 0) return;
    setSaving(true);
    setError("");
    try {
      await apiKeyEntriesApi.update({ id: entry.id, value: { pricing: draftToPricing(draft) } });
      notify({ type: "success", message: t("billing_rate.saved") });
      onClose();
      await onSaved();
    } catch (reason) {
      setError(describeError(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={entry !== null}
      onClose={onClose}
      icon={<Coins />}
      title={t("billing_rate.title_for", { name })}
      description={t("billing_rate.key_desc")}
      onSubmitShortcut={() => void save()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <PricingEditor
        value={draft}
        onChange={setDraft}
        base={{ label: t("billing_rate.source_template"), pricing: entry?.["profile-pricing"] }}
        catalog={catalog}
        issues={submitted ? issues : {}}
        idPrefix="unassigned-key-pricing"
      />
      {error ? (
        <p role="alert" className="mt-3 text-xs leading-5 text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
