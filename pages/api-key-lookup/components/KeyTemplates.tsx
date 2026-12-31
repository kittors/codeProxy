import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  emptyQuotaMatrix,
  extractApiErrorCode,
  isApiClientError,
  isPricingEmpty,
  isQuotaMatrixEmpty,
  keyTemplatesApi,
  type AccessPolicyCapabilities,
  type EndUser,
  type EndUserAPIKey,
  type KeyTemplate,
} from "@code-proxy/api-client";
import { Button, Callout, ConfirmModal, SkeletonSection, useToast } from "@code-proxy/ui";
import { Pencil, Plus, Trash2 } from "@code-proxy/ui/icons";
import {
  KeyPolicyModal,
  PolicyBadges,
  QuotaUsageCell,
  RateTag,
  formatAccessPolicyError,
  type KeyPolicyValue,
  type ModelOption,
} from "@features/access-policy";
import { formatQuotaValidationError } from "@features/period-spending";
import { paletteTint } from "@features/portal-desk";
import { useKeyTemplates } from "../keys/useKeyTemplates";
import "../styles/key-templates.css";

const MESSAGES: Record<string, string> = {
  duplicate_key_template_name: "key_templates.error_name",
  too_many_key_templates: "key_templates.error_limit",
  key_template_version_conflict: "key_templates.error_conflict",
};

/**
 * 「Key 模板」：几把 Key 用同一套额度、规则和倍率，改一次一起变。
 *
 * 管理员开了这项才有。每个模板写明限了什么、哪几把 Key 在用（色点和上面钥匙牌的颜色对得上），
 * 所以改之前就看得见会影响谁。
 */
export function KeyTemplates({
  account,
  keys,
  capabilities,
  catalog,
  onKeysChanged,
}: {
  account: EndUser;
  keys: EndUserAPIKey[];
  capabilities: Pick<AccessPolicyCapabilities, "modelFallback" | "ownedKeyRates">;
  catalog: readonly ModelOption[];
  /** 改模板会改到跟着它的 Key。 */
  onKeysChanged: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { items, limit, error, reload } = useKeyTemplates(true, keys);
  const [editor, setEditor] = useState<{ template?: KeyTemplate } | null>(null);
  const [removing, setRemoving] = useState<KeyTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const editing = editor?.template;
  const usersOf = (template: KeyTemplate) => keys.filter((key) => key.template_id === template.id);
  const full = limit > 0 && (items?.length ?? 0) >= limit;

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setProblem("");
    try {
      await action();
      setEditor(null);
      setRemoving(null);
      notify({ type: "success", message: done });
      reload();
      onKeysChanged();
    } catch (reason) {
      const known = isApiClientError(reason) ? MESSAGES[extractApiErrorCode(reason.payload)] : undefined;
      if (known === MESSAGES.key_template_version_conflict) reload();
      setProblem(
        known ? t(known) : (formatAccessPolicyError(reason, t) ?? formatQuotaValidationError(reason, t)),
      );
    } finally {
      setBusy(false);
    }
  };
  const save = ({ name, limits, rules, pricing }: KeyPolicyValue) => {
    const input = { name, limits, rules, ...(pricing ? { pricing } : {}) };
    // 冲突后列表已经重读：按最新的版本再存，内容以正在编辑的为准。
    const latest = items?.find((item) => item.id === editing?.id)?.version ?? editing?.version ?? 0;
    void run(
      () =>
        editing
          ? keyTemplatesApi.update(editing.id, latest, input)
          : keyTemplatesApi.create(input),
      t(editing ? "key_templates.saved" : "key_templates.created"),
    );
  };
  const open = (template?: KeyTemplate) => {
    setProblem("");
    setEditor({ template });
  };

  return (
    <section className="dk-tpls" data-testid="portal-key-templates" aria-labelledby="portal-key-templates-title">
      <header>
        <div>
          <h4 id="portal-key-templates-title">{t("key_templates.title")}</h4>
          <p className="dk-dim">{t("key_templates.desc")}</p>
        </div>
        <Button size="sm" variant="secondary" disabled={!items || full} onClick={() => open()}>
          <Plus size={14} />
          {t("key_templates.create")}
        </Button>
      </header>
      {full ? <p className="dk-dim">{t("key_templates.full", { count: limit })}</p> : null}
      {items ? (
        items.length > 0 ? (
          <ul>
            {items.map((template) => {
              const users = usersOf(template);
              return (
                <li key={template.id} className="dk-card">
                  <div className="dk-tpl-head">
                    <div>
                      <strong>{template.name}</strong>
                      {isPricingEmpty(template.pricing) ? null : <RateTag pricing={template.pricing} explicit />}
                    </div>
                    <span>
                      <Button size="sm" variant="ghost" onClick={() => open(template)}>
                        <Pencil size={14} />
                        <span>{t("common.edit")}</span>
                      </Button>
                      <button
                        type="button"
                        className="dk-icon-btn"
                        aria-label={t("key_templates.delete_named", { name: template.name })}
                        onClick={() => {
                          setProblem("");
                          setRemoving(template);
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </span>
                  </div>
                  {isQuotaMatrixEmpty(template["quota-limits"]) ? (
                    <p className="dk-dim">{t("key_templates.no_limits")}</p>
                  ) : (
                    <QuotaUsageCell limits={template["quota-limits"]} max={4} order="period" />
                  )}
                  {template["model-rules"].length > 0 ? <PolicyBadges rules={template["model-rules"]} /> : null}
                  <p className="dk-tpl-users">
                    {users.length > 0
                      ? users.map((key) => (
                          <span key={key.id} className="dk-branded" style={paletteTint(key.id)}>
                            <i aria-hidden="true" />
                            {key.name || t("api_keys_page.unnamed")}
                          </span>
                        ))
                      : t("key_templates.unused")}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="dk-tpls-none">{t("key_templates.empty")}</p>
        )
      ) : error ? (
        <Callout
          tone="danger"
          role="alert"
          actions={
            <Button size="sm" variant="secondary" onClick={reload}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("key_templates.load_failed")}
        </Callout>
      ) : (
        <SkeletonSection rows={2} label={t("common.loading")} />
      )}

      <KeyPolicyModal
        open={editor !== null}
        mode={editing ? "edit" : "create"}
        purpose="template"
        subtitle={editing?.name}
        initial={
          editing
            ? {
                name: editing.name,
                limits: editing["quota-limits"],
                rules: editing["model-rules"],
                pricing: editing.pricing,
              }
            : undefined
        }
        limitsNote={
          editing && usersOf(editing).length > 0
            ? t("key_templates.changes_keys", { count: usersOf(editing).length })
            : undefined
        }
        ceiling={account["quota-limits"] ?? emptyQuotaMatrix()}
        allowedModels={account["allowed-models"]}
        ownRates={capabilities.ownedKeyRates}
        capabilities={{ accessPolicy: true, modelFallback: capabilities.modelFallback }}
        catalog={catalog}
        existingNames={(items ?? []).filter((item) => item.id !== editing?.id).map((item) => item.name)}
        saving={busy}
        serverError={problem}
        onSubmit={save}
        onClose={() => !busy && setEditor(null)}
      />
      <ConfirmModal
        open={removing !== null}
        title={t("key_templates.delete_title")}
        description={t("key_templates.delete_desc")}
        icon={<Trash2 />}
        subject={removing ? <span className="font-medium">{removing.name}</span> : null}
        confirmText={t("common.delete")}
        busy={busy}
        onClose={() => !busy && setRemoving(null)}
        onConfirm={() =>
          removing && void run(() => keyTemplatesApi.remove(removing.id), t("key_templates.deleted"))
        }
      >
        {problem ? (
          <Callout tone="danger" role="alert">
            {problem}
          </Callout>
        ) : null}
      </ConfirmModal>
    </section>
  );
}
