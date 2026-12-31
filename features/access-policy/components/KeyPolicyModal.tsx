import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Boxes, Coins, Gauge, KeyRound, Layers, LayoutGrid, Tag } from "@code-proxy/ui/icons";
import {
  LEGACY_KEY_CELLS,
  emptyQuotaMatrix,
  isPricingEmpty,
  type ModelRule,
  type Pricing,
  type QuotaMatrix,
  type QuotaUsageView,
} from "@code-proxy/api-client";
import { Button, Callout, FormField, Modal, TextInput } from "@code-proxy/ui";
import {
  draftToRules,
  matrixToDraft,
  parseMatrixDraft,
  ruleToDraft,
  type AccessPolicyDraft,
} from "../model/policyDraft";
import { issueSection, validatePolicyDraft } from "../model/policyValidation";
import { draftToPricing, pricingToDraft, validatePricingDraft, type PricingDraft } from "../model/pricingDraft";
import type { ModelOption } from "./ModelPatternInput";
import { ProfilePicker, type PickableProfile } from "./ProfilePicker";
import { ModelRulesEditor } from "./ModelRulesEditor";
import { NavLimitsValue, NavRateValue } from "./NavValues";
import { OwnRateEditor } from "./OwnRateEditor";
import { NavCountBadge, PolicyEditorLayout, type PolicyEditorSection } from "./PolicyEditorLayout";
import { PricingEditor, type PricingBase } from "./PricingEditor";
import { QuotaMatrixEditor } from "./QuotaMatrixEditor";

export interface KeyPolicyValue {
  name: string;
  limits: QuotaMatrix;
  rules: ModelRule[];
  /** Key 自己的倍率；没有给 pricingBase 或 ownRates，或者跟随模板时缺省。 */
  pricing?: Pricing;
  /** 跟随的模板，空串是单独设置；没有给 templates 时始终缺省。跟随时 limits 和 rules 不作数。 */
  templateId?: string;
}

interface KeyForm {
  name: string;
  policy: AccessPolicyDraft;
  pricing: PricingDraft;
  /** ownRates 时：单独定了倍率，而不是跟账号一样。 */
  ownRate: boolean;
  templateId: string;
}

const toForm = (initial?: KeyPolicyValue): KeyForm => ({
  name: initial?.name ?? "",
  policy: {
    limits: matrixToDraft(initial?.limits ?? emptyQuotaMatrix()),
    rules: (initial?.rules ?? []).map(ruleToDraft),
    routes: [],
  },
  pricing: pricingToDraft(initial?.pricing),
  ownRate: !isPricingEmpty(initial?.pricing),
  templateId: initial?.templateId ?? "",
});

/**
 * 新建 / 编辑账号名下的一把 Key：名称、子额度矩阵、Key 自己的按模型规则。
 *
 * 子额度每格都不能超过账号同一格（账号该格不限制时随意），格子下方常驻「≤ 账号上限」；
 * 留空表示这一格不单独限制，只受账号额度约束。路由只在账号 / 模板上配置，Key 上没有。
 * 旧后端只认识美元四周期，其余格子与规则都不显示。
 *
 * 「计费倍率」有两种：给了 pricingBase 是管理端的，留空跟随账号；给了 ownRates 是门户用户给自己的 Key
 * 和模板定的，先选跟账号一样还是单独定（OwnRateEditor）。都没给就没有这一段。
 *
 * 给了 templates（门户用户自己的 Key 权限模板）时，先选跟随哪个模板还是单独设置；跟随时额度、规则和
 * 倍率都来自模板，那几段不出现。purpose 为 template 时编辑的就是这样一个模板：内容一样，只是不属于某把 Key。
 *
 * 页面可以在「策略」组末尾追加别的功能的一段（extraSection，例如循环保护），并在校验通过后、
 * 提交前先保存它（beforeSubmit）：那些段属于别的功能，由页面组装，这里不认识它们。
 */
export function KeyPolicyModal({
  open,
  mode,
  purpose = "key",
  subtitle,
  initial,
  initialSection = "basics",
  templates,
  limitsNote,
  ceiling,
  allowedModels,
  pricingBase,
  ownRates = false,
  capabilities,
  catalog,
  usage,
  existingNames = [],
  saving,
  serverError,
  extraSection,
  beforeSubmit,
  onOpenPortalAccess,
  onSubmit,
  onClose,
}: {
  open: boolean;
  mode: "create" | "edit";
  purpose?: "key" | "template";
  /** 写在标题下面的对象（Key 所属的账号、正在编辑的 Key）。 */
  subtitle?: ReactNode;
  initial?: KeyPolicyValue;
  /** 打开时先翻到哪一段（例如从「计费倍率」点进来）。 */
  initialSection?: string;
  /** 可以跟随的模板；一个都没有时不出现这一项。 */
  templates?: readonly PickableProfile[];
  /** 写在额度和规则上面的一句提醒（例如改了会影响哪些 Key）。 */
  limitsNote?: ReactNode;
  /** 账号的生效额度（模板覆盖后）。 */
  ceiling: QuotaMatrix;
  /** 账号的生效模型白名单：降级模型必须在其中。 */
  allowedModels?: readonly string[];
  /** 这把 Key 没设倍率时跟随谁（管理端才给）。 */
  pricingBase?: PricingBase;
  /** 门户用户能给自己的 Key 和模板定倍率（后端声明 owned-key-rates 才给）。 */
  ownRates?: boolean;
  capabilities: { accessPolicy: boolean; modelFallback: boolean };
  catalog: readonly ModelOption[];
  usage?: QuotaUsageView;
  existingNames?: readonly string[];
  saving: boolean;
  serverError?: string;
  /** 追加在「策略」组末尾的一段；内容与保存都由页面负责。没有（或为 null）就和以前一样。 */
  extraSection?: Omit<PolicyEditorSection, "group"> | null;
  /**
   * 校验通过后、onSubmit 之前调用：先保存 extraSection 里的内容。返回 false 表示不要继续保存
   * （那一段校验没过或写入失败，原因已经写在它里面），弹窗留在原地并切到那一段。
   */
  beforeSubmit?: () => Promise<boolean>;
  /** 打开这把 Key 的门户设置；新建时、后端不支持时不给。 */
  onOpenPortalAccess?: () => void;
  onSubmit: (value: KeyPolicyValue) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<KeyForm>(() => toForm(initial));
  const [section, setSection] = useState("basics");
  const [submitted, setSubmitted] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  // 提交快捷键（⌘/Ctrl + Enter）不看保存按钮是否置灰：页面那一段还在保存时不能再提交一遍。
  const beforeSubmitPending = useRef(false);

  // 每次打开时在渲染期间用传入的初始值重置（effect 会晚一帧，先闪出上一把 Key 的值）；
  // 编辑过程中父组件重新渲染不能冲掉正在填写的内容。
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setForm(toForm(initial));
      setSection(initialSection);
      setSubmitted(false);
    }
  }

  const taken = useMemo(
    () => new Set(existingNames.map((name) => name.trim().toLowerCase())),
    [existingNames],
  );
  const nameIssue = !form.name.trim()
    ? t("validation.required")
    : taken.has(form.name.trim().toLowerCase())
      ? t("validation.duplicate_name")
      : "";
  const issues = useMemo(
    () => ({
      ...validatePolicyDraft(form.policy, {
        editableCells: capabilities.accessPolicy ? undefined : LEGACY_KEY_CELLS,
        ceiling,
        allowedModels,
        rules: capabilities.accessPolicy,
        routes: false,
      }),
      ...(pricingBase ? validatePricingDraft(form.pricing) : {}),
      ...(ownRates && form.ownRate ? validatePricingDraft(form.pricing, { rateRequired: true }) : {}),
    }),
    [allowedModels, capabilities.accessPolicy, ceiling, form.ownRate, form.policy, form.pricing, ownRates, pricingBase],
  );
  const following = Boolean(templates?.some((template) => template.id === form.templateId));
  const visibleIssues = submitted && !following ? issues : {};
  const invalidSections = new Set(Object.keys(visibleIssues).map(issueSection));

  const submit = () => {
    if (beforeSubmitPending.current) return;
    setSubmitted(true);
    if (nameIssue) {
      setSection("basics");
      return;
    }
    const first = following ? undefined : Object.keys(issues).map(issueSection).find(Boolean);
    if (first) {
      setSection(first);
      return;
    }
    const value: KeyPolicyValue = {
      name: form.name.trim(),
      limits: parseMatrixDraft(form.policy.limits).matrix,
      rules: capabilities.accessPolicy ? draftToRules(form.policy.rules) : [],
      ...(pricingBase ? { pricing: draftToPricing(form.pricing) } : {}),
      ...(ownRates && !following ? { pricing: form.ownRate ? draftToPricing(form.pricing) : {} } : {}),
      ...(templates ? { templateId: following ? form.templateId : "" } : {}),
    };
    if (!beforeSubmit) {
      onSubmit(value);
      return;
    }
    beforeSubmitPending.current = true;
    void beforeSubmit()
      // 页面那一段自己会接住错误；万一抛出来，也按「不要继续」处理，不放过去存一半。
      .catch(() => false)
      .then((proceed) => {
        beforeSubmitPending.current = false;
        if (proceed) onSubmit(value);
        else if (extraSection) setSection(extraSection.id);
      });
  };

  const setPolicy = (patch: Partial<AccessPolicyDraft>) =>
    setForm((current) => ({ ...current, policy: { ...current.policy, ...patch } }));

  const isTemplate = purpose === "template";
  const nameLabel = t(isTemplate ? "key_templates.name" : "api_keys_page.form_name_label");
  const limitsTitle = t(isTemplate ? "access_policy.section_limits" : "access_policy.key_limits_title");
  const withNote = (content: ReactNode) =>
    limitsNote ? (
      <div className="space-y-4">
        <Callout tone="info">{limitsNote}</Callout>
        {content}
      </div>
    ) : (
      content
    );
  const sections: PolicyEditorSection[] = [
    {
      id: "basics",
      group: "key",
      label: t("access_policy.key_section_basics"),
      icon: <Tag />,
      invalid: submitted && Boolean(nameIssue),
      title: t("access_policy.key_section_basics"),
      description: t(isTemplate ? "key_templates.name_hint" : "api_keys_page.owned_key_name_hint"),
      content: (
        <div className="space-y-5">
          <FormField label={nameLabel} required error={submitted ? nameIssue : undefined}>
            <TextInput
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder={t(isTemplate ? "key_templates.name_placeholder" : "api_keys_page.form_name_placeholder")}
              aria-label={nameLabel}
              aria-invalid={submitted && nameIssue ? true : undefined}
              maxLength={isTemplate ? 60 : undefined}
            />
          </FormField>
          {templates && templates.length > 0 ? (
            <FormField label={t("key_templates.choose")} description={t("key_templates.choose_hint")}>
              <ProfilePicker
                profiles={templates}
                value={following ? form.templateId : ""}
                onChange={(templateId) => setForm((current) => ({ ...current, templateId }))}
                own={{ name: t("key_templates.own"), hint: t("key_templates.own_hint") }}
                ariaLabel={t("key_templates.choose")}
              />
            </FormField>
          ) : null}
        </div>
      ),
    },
  ];
  if (!following) {
    sections.push({
      id: "limits",
      group: "policy",
      label: t("access_policy.section_limits"),
      icon: <Gauge />,
      badge: <NavLimitsValue limits={form.policy.limits} />,
      invalid: invalidSections.has("limits"),
      title: limitsTitle,
      description: t(isTemplate ? "key_templates.limits_desc" : "access_policy.key_limits_desc"),
      content: withNote(
        <QuotaMatrixEditor
          value={form.policy.limits}
          onChange={(limits) => setPolicy({ limits })}
          editableCells={capabilities.accessPolicy ? undefined : LEGACY_KEY_CELLS}
          ceiling={ceiling}
          usage={usage?.total}
          inFlight={usage?.["in-flight"]}
          issues={visibleIssues}
          idPrefix={`key-${mode}-limits`}
          label={limitsTitle}
        />,
      ),
    });
  }
  if (pricingBase) {
    sections.push({
      id: "pricing",
      group: "policy",
      label: t("billing_rate.section"),
      icon: <Coins />,
      badge: <NavRateValue pricing={form.pricing} base={pricingBase.pricing} />,
      invalid: invalidSections.has("pricing"),
      title: t("billing_rate.section"),
      description: t("billing_rate.key_desc"),
      content: (
        <PricingEditor
          value={form.pricing}
          onChange={(pricing) => setForm((current) => ({ ...current, pricing }))}
          base={pricingBase}
          catalog={catalog}
          issues={visibleIssues}
          idPrefix={`key-${mode}-pricing`}
        />
      ),
    });
  }
  if (ownRates && !following) {
    sections.push({
      id: "pricing",
      group: "policy",
      label: t("billing_rate.section"),
      icon: <Coins />,
      badge: form.ownRate ? <NavRateValue pricing={form.pricing} /> : null,
      invalid: invalidSections.has("pricing"),
      title: t("billing_rate.section"),
      description: t(isTemplate ? "key_rate.template_desc" : "key_rate.desc"),
      content: withNote(
        <OwnRateEditor
          own={form.ownRate}
          // 单独定就一定有个数，从 1 倍（原价）改起。
          onOwnChange={(ownRate) =>
            setForm((current) => ({
              ...current,
              ownRate,
              pricing: ownRate && !current.pricing.rate.trim() ? { ...current.pricing, rate: "1" } : current.pricing,
            }))
          }
          value={form.pricing}
          onChange={(pricing) => setForm((current) => ({ ...current, pricing }))}
          forTemplate={isTemplate}
          catalog={catalog}
          issues={visibleIssues}
          idPrefix={`key-${mode}-own-rate`}
        />,
      ),
    });
  }
  if (capabilities.accessPolicy && !following) {
    sections.push({
      id: "rules",
      group: "policy",
      label: t("access_policy.section_rules"),
      icon: <Boxes />,
      badge: <NavCountBadge count={form.policy.rules.length} />,
      invalid: invalidSections.has("rules"),
      title: t("access_policy.section_rules"),
      description: t(isTemplate ? "key_templates.rules_desc" : "access_policy.key_rules_desc"),
      content: withNote(
        <ModelRulesEditor
          value={form.policy.rules}
          onChange={(rules) => setPolicy({ rules })}
          catalog={catalog}
          issues={visibleIssues}
          usage={usage}
          allowFallback={capabilities.modelFallback}
          idPrefix={`key-${mode}`}
        />,
      ),
    });
  }

  if (extraSection) sections.push({ ...extraSection, group: "policy" });

  const title = isTemplate
    ? t(mode === "create" ? "key_templates.create" : "key_templates.edit")
    : t(mode === "create" ? "api_keys_page.create_key" : "api_keys_page.edit_key_quota");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      hideHeader
      size="xl"
      bodyHeightClassName="h-[min(40rem,calc(100dvh-4rem))]"
      bodyOverflowClassName="overflow-hidden"
      bodyClassName="!p-0"
      onSubmitShortcut={submit}
    >
      <PolicyEditorLayout
        icon={isTemplate ? <Layers /> : <KeyRound />}
        title={title}
        subtitle={subtitle}
        groups={[
          { id: "key", label: t(isTemplate ? "access_policy.group_profile" : "access_policy.group_key") },
          { id: "policy", label: t("access_policy.group_policy") },
        ]}
        sections={sections}
        value={section}
        onChange={setSection}
        ariaLabel={isTemplate ? title : t("access_policy.key_editor_nav")}
        related={
          onOpenPortalAccess
            ? { icon: <LayoutGrid />, label: t("end_users.portal_access_action"), onClick: onOpenPortalAccess }
            : undefined
        }
        sidebarNote={
          isTemplate
            ? t("key_templates.desc")
            : t(mode === "create" ? "api_keys_page.owned_key_create_desc" : "api_keys_page.owned_key_edit_desc")
        }
        footerStart={
          serverError ? (
            <p role="alert" className="text-xs leading-5 text-rose-600 dark:text-rose-400">
              {serverError}
            </p>
          ) : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" loading={saving} onClick={submit}>
              {mode === "create" ? t("api_keys_page.create_btn") : t("api_keys_page.save_btn")}
            </Button>
          </>
        }
      />
    </Modal>
  );
}
