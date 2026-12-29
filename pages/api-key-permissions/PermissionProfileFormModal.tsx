import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { Boxes, Coins, Gauge, LayoutGrid, ListFilter, Route, ShieldCheck, SlidersHorizontal, Tag } from "@code-proxy/ui/icons";
import {
  LEGACY_PROFILE_CELLS,
  QUOTA_METRICS,
  QUOTA_WINDOWS,
  quotaCellKey,
  type AccessPolicyCapabilities,
  type PortalFeatureSwitch,
  type QuotaCellKey,
} from "@code-proxy/api-client";
import {
  Button,
  FormField,
  Modal,
  TextInput,
  Textarea,
  rules,
  useFormValidation,
  type MultiSelectOption,
} from "@code-proxy/ui";
import {
  ModelRoutesEditor,
  ModelRulesEditor,
  NavCountBadge,
  NavLimitsValue,
  NavRateValue,
  PolicyEditorLayout,
  PolicyTester,
  PricingEditor,
  QuotaMatrixEditor,
  issueSection,
  validatePolicyDraft,
  validatePricingDraft,
  type ModelOption,
  type PolicyEditorSection,
} from "@features/access-policy";
import { AccessScopeFields } from "@features/api-key-restrictions";
import { ProfilePortalSection } from "./ProfilePortalSection";
import type { ProfileDraft } from "./profileDraft";

const RATE_FIELDS = ["concurrencyLimit", "rpmLimit", "tpmLimit"] as const;
const countRules = [rules.integer({ min: 0 })];

/** 没有声明 billing-rates 的后端不让模板设累计消费，收到会整表拒绝。 */
const PROFILE_CELLS: ReadonlySet<QuotaCellKey> = new Set(
  QUOTA_METRICS.flatMap((metric) =>
    QUOTA_WINDOWS.flatMap((window) =>
      metric === "cost" && window === "lifetime" ? [] : [quotaCellKey(metric, window)],
    ),
  ),
);

type SectionId = "basics" | "limits" | "pricing" | "rules" | "routes" | "access" | "rate" | "portal";

/**
 * 新增 / 编辑权限模板：额度矩阵、计费倍率、按模型规则、模型路由、访问范围、速率与系统提示词、门户功能。
 *
 * 模板是成批管理账号权限的入口：保存后同步到所有绑定它的账号（后端在一个事务里完成，
 * 并把超出新额度的 Key 子额度自动压低）。花费的累计格是给每个账号的一份总额度，各算各的，和账号
 * 自己的那份相加。旧后端只显示它能保存的格子，没有倍率、规则、路由与门户功能。
 */
export function PermissionProfileFormModal({
  open,
  draft,
  setDraft,
  saving,
  capabilities,
  portalSwitches,
  catalog,
  boundCount,
  availableChannelGroups,
  availableChannels,
  availableModels,
  onSubmit,
  onClose,
}: {
  open: boolean;
  draft: ProfileDraft;
  setDraft: Dispatch<SetStateAction<ProfileDraft>>;
  saving: boolean;
  capabilities: AccessPolicyCapabilities;
  /** 门户设置里对所有人的开关，「门户功能」对照它显示。 */
  portalSwitches: readonly PortalFeatureSwitch[];
  catalog: readonly ModelOption[];
  /** 当前绑定这个模板的账号数（保存会同步到它们）。 */
  boundCount: number;
  availableChannelGroups: MultiSelectOption[];
  /** 已按所选渠道分组过滤过的渠道。 */
  availableChannels: MultiSelectOption[];
  availableModels: MultiSelectOption[];
  onSubmit: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [section, setSection] = useState<SectionId>("basics");
  const [submitted, setSubmitted] = useState(false);
  const policyCaps = capabilities.accessPolicy;
  const validation = useFormValidation(
    {
      name: draft.name,
      concurrencyLimit: draft.concurrencyLimit,
      rpmLimit: draft.rpmLimit,
      tpmLimit: draft.tpmLimit,
    },
    {
      name: [rules.required()],
      concurrencyLimit: countRules,
      rpmLimit: countRules,
      tpmLimit: countRules,
    },
  );
  const { reset } = validation;

  useEffect(() => {
    if (!open) return;
    reset();
    setSection("basics");
    setSubmitted(false);
  }, [open, reset]);

  const rateCaps = capabilities.billingRates;
  const editableCells = !policyCaps ? LEGACY_PROFILE_CELLS : rateCaps ? undefined : PROFILE_CELLS;
  const issues = useMemo(
    () => ({
      ...validatePolicyDraft(draft.policy, {
        editableCells,
        allowedModels: draft.access.allowedModels,
        rules: policyCaps,
        routes: policyCaps,
      }),
      ...(rateCaps ? validatePricingDraft(draft.pricing) : {}),
    }),
    [draft.access.allowedModels, draft.policy, draft.pricing, editableCells, policyCaps, rateCaps],
  );
  const visibleIssues = submitted ? issues : {};
  const invalidSections = new Set(Object.keys(visibleIssues).map(issueSection));
  const unavailableCells = useMemo(
    () =>
      rateCaps
        ? undefined
        : new Map<QuotaCellKey, string>([["cost.lifetime", t("access_policy.profile_lifetime_unavailable")]]),
    [rateCaps, t],
  );

  const setPolicy = (patch: Partial<ProfileDraft["policy"]>) =>
    setDraft((current) => ({ ...current, policy: { ...current.policy, ...patch } }));

  const submit = () => {
    setSubmitted(true);
    const fieldsOk = validation.validate();
    if (!fieldsOk && "name" in validation.issues) {
      setSection("basics");
      return;
    }
    const first = Object.keys(issues).map(issueSection).find(Boolean);
    if (first) {
      setSection(first);
      return;
    }
    if (!fieldsOk) {
      setSection("rate");
      return;
    }
    onSubmit();
  };

  const sections: PolicyEditorSection[] = [
    {
      id: "basics",
      group: "profile",
      label: t("api_key_permissions_page.basics_section"),
      icon: <Tag />,
      invalid: submitted && "name" in validation.issues,
      title: t("api_key_permissions_page.basics_section"),
      description: t("access_policy.profile_basics_desc"),
      content: (
        <div className="max-w-md">
          <FormField
            label={t("api_key_permissions_page.form_name")}
            required
            description={t("api_key_permissions_page.form_name_hint")}
            error={validation.error("name")}
          >
            <TextInput
              value={draft.name}
              aria-label={t("api_key_permissions_page.form_name")}
              onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
              placeholder={t("api_key_permissions_page.form_name_placeholder")}
              {...validation.bind("name")}
            />
          </FormField>
        </div>
      ),
    },
    {
      id: "limits",
      group: "quota",
      label: t("access_policy.section_limits"),
      icon: <Gauge />,
      badge: <NavLimitsValue limits={draft.policy.limits} />,
      invalid: invalidSections.has("limits"),
      title: t("access_policy.profile_limits_title"),
      description: t("access_policy.profile_limits_desc"),
      content: (
        <div>
          <QuotaMatrixEditor
            value={draft.policy.limits}
            onChange={(limits) => setPolicy({ limits })}
            editableCells={editableCells}
            unavailableCells={unavailableCells}
            issues={visibleIssues}
            idPrefix="profile-limits"
            label={t("access_policy.profile_limits_title")}
          />
          <p className="mt-4 text-2xs leading-5 text-sn-label3">{t("access_policy.limits_input_hint")}</p>
          {rateCaps ? (
            <p className="mt-1 text-2xs leading-5 text-sn-label3">{t("access_policy.profile_lifetime_hint")}</p>
          ) : null}
        </div>
      ),
    },
  ];
  if (rateCaps) {
    sections.push({
      id: "pricing",
      group: "quota",
      label: t("billing_rate.section"),
      icon: <Coins />,
      badge: <NavRateValue pricing={draft.pricing} />,
      invalid: invalidSections.has("pricing"),
      title: t("billing_rate.section"),
      description: t("billing_rate.profile_desc"),
      content: (
        <PricingEditor
          value={draft.pricing}
          onChange={(pricing) => setDraft((prev) => ({ ...prev, pricing }))}
          catalog={catalog}
          issues={visibleIssues}
          idPrefix="profile-pricing"
        />
      ),
    });
  }
  if (policyCaps) {
    sections.push(
      {
        id: "rules",
        group: "model",
        label: t("access_policy.section_rules"),
        icon: <Boxes />,
        badge: <NavCountBadge count={draft.policy.rules.length} />,
        invalid: invalidSections.has("rules"),
        title: t("access_policy.section_rules"),
        description: t("access_policy.rules_desc"),
        content: (
          <ModelRulesEditor
            value={draft.policy.rules}
            onChange={(next) => setPolicy({ rules: next })}
            catalog={catalog}
            issues={visibleIssues}
            allowFallback={capabilities.modelFallback}
            idPrefix="profile"
          />
        ),
      },
      {
        id: "routes",
        group: "model",
        label: t("access_policy.section_routes"),
        icon: <Route />,
        badge: <NavCountBadge count={draft.policy.routes.length} />,
        invalid: invalidSections.has("routes"),
        title: t("access_policy.section_routes"),
        description: t("access_policy.routes_desc"),
        content: (
          <div className="space-y-4">
            <ModelRoutesEditor
              value={draft.policy.routes}
              onChange={(next) => setPolicy({ routes: next })}
              catalog={catalog}
              issues={visibleIssues}
              idPrefix="profile"
            />
            {draft.policy.routes.length > 0 || draft.policy.rules.length > 0 ? (
              <PolicyTester routes={draft.policy.routes} rules={draft.policy.rules} catalog={catalog} />
            ) : null}
          </div>
        ),
      },
    );
  }
  sections.push(
    {
      id: "access",
      group: "access",
      label: t("access_policy.section_access"),
      icon: <ListFilter />,
      title: t("access_policy.section_access"),
      description: t("api_key_permissions_page.access_section_desc"),
      content: (
        <AccessScopeFields
          value={draft.access}
          onChange={(access) => setDraft((prev) => ({ ...prev, access }))}
          availableChannelGroups={availableChannelGroups}
          availableChannels={availableChannels}
          availableModels={availableModels}
        />
      ),
    },
    {
      id: "rate",
      group: "access",
      label: t("access_policy.section_rate_prompt"),
      icon: <SlidersHorizontal />,
      invalid: submitted && RATE_FIELDS.some((field) => field in validation.issues),
      title: t("access_policy.section_rate_prompt"),
      description: t("access_policy.rate_desc"),
      content: (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            {RATE_FIELDS.map((field) => (
              <FormField key={field} label={t(`access_policy.rate.${field}`)} error={validation.error(field)} reserveMeta={false}>
                <TextInput
                  inputMode="numeric"
                  value={draft[field]}
                  placeholder={t("access_policy.unlimited_short")}
                  onChange={(event) => setDraft((prev) => ({ ...prev, [field]: event.target.value }))}
                  {...validation.bind(field)}
                />
              </FormField>
            ))}
          </div>
          <FormField
            label={t("api_key_permissions_page.form_system_prompt")}
            optional
            description={t("api_key_permissions_page.system_prompt_hint")}
          >
            <Textarea
              value={draft.systemPrompt}
              // 标签里带「可选」字样，显式给名称，读屏和测试拿到的都是纯字段名。
              aria-label={t("api_key_permissions_page.form_system_prompt")}
              onChange={(event) => setDraft((prev) => ({ ...prev, systemPrompt: event.target.value }))}
              placeholder={t("api_key_permissions_page.system_prompt_placeholder")}
              rows={4}
            />
          </FormField>
        </div>
      ),
    },
  );

  if (capabilities.portalFeatures) {
    sections.push({
      id: "portal",
      group: "portal",
      label: t("access_policy.section_portal"),
      icon: <LayoutGrid />,
      badge: (
        <NavCountBadge count={draft.portal.own ? Object.keys(draft.portal.exceptions).length : 0} />
      ),
      title: t("access_policy.section_portal"),
      description: t("access_policy.portal_desc"),
      content: (
        <ProfilePortalSection
          value={draft.portal}
          onChange={(portal) => setDraft((prev) => ({ ...prev, portal }))}
          switches={portalSwitches}
        />
      ),
    });
  }

  const title = draft.id ? t("api_key_permissions_page.edit_config") : t("api_key_permissions_page.create_config");

  return (
    <Modal
      open={open}
      title={title}
      hideHeader
      size="xl"
      bodyHeightClassName="h-[min(736px,calc(100dvh-64px))]"
      bodyOverflowClassName="overflow-hidden"
      bodyClassName="!p-0"
      onClose={onClose}
      onSubmitShortcut={submit}
    >
      <PolicyEditorLayout
        icon={<ShieldCheck />}
        title={title}
        subtitle={draft.name.trim() || undefined}
        groups={[
          { id: "profile", label: t("access_policy.group_profile") },
          { id: "quota", label: t("access_policy.group_quota") },
          { id: "model", label: t("access_policy.group_model") },
          { id: "access", label: t("access_policy.group_access") },
          { id: "portal", label: t("access_policy.group_portal") },
        ]}
        sections={sections}
        value={section}
        onChange={(id) => setSection(id as SectionId)}
        ariaLabel={t("access_policy.profile_editor_nav")}
        sidebarNote={
          draft.id && boundCount > 0
            ? t("access_policy.profile_sync_note", { count: boundCount })
            : t("access_policy.profile_new_note")
        }
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" loading={saving} onClick={submit}>
              {draft.id ? t("common.save") : t("api_key_permissions_page.create_template_submit")}
            </Button>
          </>
        }
      />
    </Modal>
  );
}
