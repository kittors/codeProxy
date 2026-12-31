import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  emptyQuotaMatrix,
  portalApi,
  quotaMatrixChanges,
  quotaMatrixToPatch,
  type AccessPolicyCapabilities,
  type EndUser,
  type EndUserAPIKey,
  type EndUserAPIKeyMutationBody,
} from "@code-proxy/api-client";
import {
  KeyPolicyModal,
  formatAccessPolicyError,
  samePricing,
  type KeyPolicyValue,
  type ModelOption,
} from "@features/access-policy";
import { formatQuotaValidationError } from "@features/period-spending";
import { useKeyTemplates } from "../keys/useKeyTemplates";
import type { PortalGrants } from "../portalGrants";
import { KeyNameModal } from "./KeyNameModal";

export type PortalKeyEditorState = { mode: "create" } | { mode: "edit"; key: EndUserAPIKey } | null;

/**
 * 门户里新建 / 编辑自己的 Key：名称、子额度矩阵与 Key 自己的按模型规则（后端支持时）。
 * 子额度每格不能超过账号同一格；账号的额度与路由由管理员在账号或模板上配置。
 * 后端支持时还能给这把 Key 定计费倍率，从原价算起，和账号自己的倍率无关。
 *
 * 管理员不让自己设额度的账号只能填名称；开放了 Key 模板的，可以让 Key 跟随一个模板。
 */
export function PortalKeyEditor({
  state,
  account,
  keys,
  capabilities,
  grants,
  catalog,
  busy,
  onBusyChange,
  onCreated,
  onSaved,
  onClose,
}: {
  state: PortalKeyEditorState;
  account: EndUser | null;
  keys: EndUserAPIKey[];
  capabilities: AccessPolicyCapabilities;
  grants: PortalGrants;
  catalog: readonly ModelOption[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
  onCreated: (response: { api_key: EndUserAPIKey; plaintext_key?: string }) => Promise<void>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [serverError, setServerError] = useState("");
  const editing = state?.mode === "edit" ? state.key : null;
  const policyCaps = capabilities.accessPolicy;
  const { items: templates } = useKeyTemplates(grants.keyTemplates && state !== null);

  const submit = async (value: KeyPolicyValue) => {
    const body: EndUserAPIKeyMutationBody = {};
    if (!editing || value.name !== editing.name) body.name = value.name;
    const followed = editing?.template_id ?? "";
    if (value.templateId !== undefined && value.templateId !== followed) body.template_id = value.templateId;
    if (!grants.keyLimits || value.templateId) {
      // 额度不归自己定，或者来自模板：只交名称和跟随哪个模板。倍率也一样。
    } else if (policyCaps) {
      const limits = editing
        ? quotaMatrixChanges(value.limits, editing["quota-limits"])
        : quotaMatrixToPatch(value.limits);
      if (Object.keys(limits).length > 0) body["quota-limits"] = limits;
      if (!editing || JSON.stringify(value.rules) !== JSON.stringify(editing["model-rules"])) {
        body["model-rules"] = value.rules;
      }
      if (value.pricing && !samePricing(value.pricing, editing?.pricing)) body.pricing = value.pricing;
    } else {
      body["daily-spending-limit"] = value.limits.cost.day;
      body["period-spending-limits"] = {
        "5h": value.limits.cost["5h"],
        day: value.limits.cost.day,
        week: value.limits.cost.week,
        month: value.limits.cost.month,
      };
    }
    onBusyChange(true);
    setServerError("");
    try {
      if (editing) {
        if (Object.keys(body).length > 0) await portalApi.updateKey(editing.id, body);
        onClose();
        await onSaved();
      } else {
        const response = await portalApi.createKey(body);
        onClose();
        await onCreated(response);
      }
    } catch (err) {
      setServerError(formatAccessPolicyError(err, t) ?? formatQuotaValidationError(err, t));
    } finally {
      onBusyChange(false);
    }
  };

  const existingNames = keys.filter((key) => key.id !== editing?.id).map((key) => key.name || "");
  const close = () => {
    if (busy) return;
    setServerError("");
    onClose();
  };
  if (!grants.keyLimits) {
    return state ? (
      <KeyNameModal
        key={editing?.id ?? "new"}
        initial={editing?.name}
        existingNames={existingNames}
        saving={busy}
        serverError={serverError}
        onSubmit={(name) => void submit({ name, limits: emptyQuotaMatrix(), rules: [] })}
        onClose={close}
      />
    ) : null;
  }
  return (
    <KeyPolicyModal
      open={state !== null}
      mode={state?.mode ?? "create"}
      subtitle={editing ? editing.name || t("api_keys_page.unnamed") : undefined}
      initial={
        editing
          ? {
              name: editing.name,
              limits: editing["quota-limits"],
              rules: editing["model-rules"],
              pricing: editing.pricing,
              templateId: editing.template_id,
            }
          : undefined
      }
      templates={templates}
      ownRates={capabilities.ownedKeyRates}
      ceiling={account?.["quota-limits"] ?? emptyQuotaMatrix()}
      allowedModels={account?.["allowed-models"]}
      capabilities={{ accessPolicy: policyCaps, modelFallback: capabilities.modelFallback }}
      catalog={catalog}
      // 有一样没给看，用量里就混着假的 0：整份不画。
      usage={grants.figures.balance && grants.figures.requests ? editing?.["quota-usage"] : undefined}
      existingNames={existingNames}
      saving={busy}
      serverError={serverError}
      onSubmit={(value) => void submit(value)}
      onClose={close}
    />
  );
}
