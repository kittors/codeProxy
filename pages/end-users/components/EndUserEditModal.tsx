import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Boxes,
  Coins,
  Gauge,
  LayoutGrid,
  ListFilter,
  Route,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  UserRound,
} from "@code-proxy/ui/icons";
import {
  LEGACY_ACCOUNT_CELLS,
  QUOTA_METRICS,
  type AccessPolicyCapabilities,
  type ApiKeyPermissionProfile,
  type EndUser,
  type EndUserUpdateBody,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  ChoiceCards,
  EmptyState,
  FormField,
  Modal,
  Tag,
  TextInput,
  Textarea,
  buttonClassName,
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
  ProfilePicker,
  QuotaMatrixEditor,
  formatQuotaAmount,
  issueSection,
  parseQuotaInput,
  validatePolicyDraft,
  validatePricingDraft,
  type ModelOption,
  type PolicyEditorSection,
} from "@features/access-policy";
import { AccessScopeFields } from "@features/api-key-restrictions";
import { displayNameRules, optionalPasswordRules } from "@features/identity-rules";
import {
  accountOwnedCells,
  accountToForm,
  buildAccountUpdate,
  foldProfileAllowance,
  grantedByProfile,
  ownBesideProfile,
  pickManagedPolicy,
  pickOwnAllowance,
  profileToManagedPolicy,
  withOwnAllowance,
  type AccountEditForm,
  type ManagedPolicy,
  type OwnAllowance,
  type PolicySource,
} from "../accountEditForm";
import { endUserLabel } from "../endUserForm";

const RATE_FIELDS = ["concurrencyLimit", "rpmLimit", "tpmLimit"] as const;
const countRules = [rules.integer({ min: 0 })];

/** 每个分区归属的导航组；资料单独一组，其余按「额度 / 模型 / 访问」分。 */
const SECTION_GROUP = {
  profile: "account",
  source: "account",
  limits: "quota",
  pricing: "quota",
  rules: "model",
  routes: "model",
  access: "access",
  rate: "access",
} as const;

type SectionId = keyof typeof SECTION_GROUP;

/**
 * 编辑门户账号：资料、额度来源、额度矩阵、计费倍率、按模型规则、模型路由、访问范围、速率与提示词。
 *
 * 模板是成批管理的主入口：选「使用权限模板」时其余各段只读、显示模板的值，改模板即同步全部
 * 绑定账号；只有总额度（「累计」一列）和倍率账号自己也有一份（总额度与模板给的相加，倍率盖过模板的），绑定
 * 时也能单独改。选「单独设置」时全部可改；从模板切过来时以模板当前的值为起点。误点一次模板再切回去，
 * 之前手填的值会恢复，不会丢。
 * 旧后端（没有声明 access-policy）只显示它能保存的格子，没有规则、路由与访问范围。
 */
export function EndUserEditModal({
  open,
  user,
  profiles,
  boundCounts,
  capabilities,
  catalog,
  availableChannelGroups,
  availableChannels,
  channelRouteGroupsByName,
  availableModels,
  onAccessScopeChange,
  saving,
  serverError,
  onOpenPortalAccess,
  onSubmit,
  onClose,
}: {
  open: boolean;
  user: EndUser | null;
  profiles: ApiKeyPermissionProfile[];
  boundCounts: ReadonlyMap<string, number>;
  capabilities: AccessPolicyCapabilities;
  catalog: readonly ModelOption[];
  availableChannelGroups: MultiSelectOption[];
  availableChannels: MultiSelectOption[];
  channelRouteGroupsByName: Record<string, string[]>;
  availableModels: MultiSelectOption[];
  /** 渠道范围变化时刷新可选模型（只列出这些渠道能提供的模型）。 */
  onAccessScopeChange: (channels: string[], groups: string[]) => void;
  saving: boolean;
  serverError?: string;
  /** 打开这个用户的门户设置；后端不支持就不给。 */
  onOpenPortalAccess?: () => void;
  onSubmit: (body: EndUserUpdateBody) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<AccountEditForm | null>(null);
  const [initial, setInitial] = useState<AccountEditForm | null>(null);
  const [stash, setStash] = useState<ManagedPolicy | null>(null);
  /** 本来绑着模板的账号：账号自己那份在两种来源下各是什么（单独设置时并进了模板给的）。 */
  const [own, setOwn] = useState<Partial<Record<PolicySource, OwnAllowance>>>({});
  const [section, setSection] = useState<SectionId>("profile");
  const [submitted, setSubmitted] = useState(false);
  const [session, setSession] = useState<{ open: boolean; userId?: string }>({ open: false });
  const policyCaps = capabilities.accessPolicy;
  const rateCaps = capabilities.billingRates;

  // 打开（或换了一个账号）时在渲染期间重置表单，而不是等 effect：effect 晚一帧，打开的第一帧
  // 会闪出空白或上一个账号的值。列表刷新带来的新对象（同一个 id）不能冲掉正在编辑的内容。
  if (session.open !== open || (open && session.userId !== user?.id)) {
    setSession({ open, userId: user?.id });
    if (open && user) {
      const next = accountToForm(user, capabilities);
      setForm(next);
      setInitial(next);
      setStash(null);
      setOwn({});
      setSection("profile");
      setSubmitted(false);
    }
  }

  const scopeChannels = form?.access.useExactChannels ? form.access.allowedChannels : [];
  const scopeGroups = form?.access.allowedChannelGroups ?? [];
  const scopeKey = `${scopeChannels.join(",")}|${scopeGroups.join(",")}`;
  useEffect(() => {
    if (!open || !policyCaps) return;
    onAccessScopeChange(scopeChannels, scopeGroups);
    // 按渠道范围的取值触发，避免数组身份变化引起重复请求。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, policyCaps, scopeKey]);

  const validation = useFormValidation(
    {
      displayName: form?.displayName ?? "",
      username: form?.username ?? "",
      password: form?.password ?? "",
      concurrencyLimit: form?.concurrencyLimit ?? "",
      rpmLimit: form?.rpmLimit ?? "",
      tpmLimit: form?.tpmLimit ?? "",
    },
    {
      displayName: displayNameRules,
      // 门户用户名后端只做小写化与重名自动加后缀，没有字符集限制，所以只要求非空。
      username: [rules.required()],
      password: optionalPasswordRules,
      concurrencyLimit: countRules,
      rpmLimit: countRules,
      tpmLimit: countRules,
    },
  );
  const { reset } = validation;
  useEffect(() => {
    if (open) reset();
  }, [open, user?.id, reset]);

  const bound = form?.source === "template";
  const ownCells = useMemo(() => accountOwnedCells(capabilities), [capabilities]);
  const selectedProfile = bound
    ? (profiles.find((profile) => profile.id === form?.permissionProfileId) ?? null)
    : null;

  const filteredChannels = useMemo(() => {
    const groups = form?.access.allowedChannelGroups ?? [];
    if (!form?.access.useExactChannels || groups.length === 0) return availableChannels;
    const allowed = new Set(groups.map((group) => group.toLowerCase()));
    return availableChannels.filter((option) =>
      (channelRouteGroupsByName[option.value] ?? []).some((group) => allowed.has(group)),
    );
  }, [availableChannels, channelRouteGroupsByName, form?.access.allowedChannelGroups, form?.access.useExactChannels]);

  const policyIssues = useMemo(
    () =>
      form
        ? {
            ...validatePolicyDraft(form.policy, {
              editableCells: bound ? ownCells : policyCaps ? undefined : LEGACY_ACCOUNT_CELLS,
              allowedModels: bound ? undefined : form.access.allowedModels,
              rules: policyCaps && !bound,
              routes: policyCaps && !bound,
            }),
            ...(rateCaps ? validatePricingDraft(form.pricing) : {}),
          }
        : {},
    [bound, form, ownCells, policyCaps, rateCaps],
  );

  if (!form || !user) {
    return (
      <Modal open={open} onClose={onClose} title={t("end_users.edit")} hideHeader size="xl">
        {null}
      </Modal>
    );
  }

  const update = (patch: Partial<AccountEditForm>) => setForm((current) => (current ? { ...current, ...patch } : current));
  const setPolicy = (patch: Partial<AccountEditForm["policy"]>) =>
    setForm((current) => (current ? { ...current, policy: { ...current.policy, ...patch } } : current));

  // 本来就绑着模板的账号才要在两种来源之间换算；本来单独设置的，账号自己那份两边都一样。
  const convertsOwn = initial?.source === "template";

  const applyProfile = (profileId: string) => {
    const profile = profiles.find((item) => item.id === profileId);
    if (!profile) return;
    // 第一次从「单独设置」切到模板时记下手填的值，切回去时恢复。
    if (form.source === "custom" && !stash) setStash(pickManagedPolicy(form));
    let current = form;
    let kept = form.source === "custom" ? ownBesideProfile(form, user, capabilities) : pickOwnAllowance(form).lifetime;
    if (convertsOwn && form.source === "custom" && own.template) {
      setOwn({ ...own, custom: pickOwnAllowance(form) });
      current = withOwnAllowance(form, own.template);
      kept = own.template.lifetime;
    }
    setForm({
      ...current,
      source: "template",
      permissionProfileId: profileId,
      ...profileToManagedPolicy(profile, kept),
    });
  };

  const changeSource = (source: PolicySource) => {
    if (source === form.source) return;
    if (source === "template") {
      const target = form.permissionProfileId || profiles[0]?.id;
      if (target) applyProfile(target);
      else update({ source: "template" });
      return;
    }
    // 切回单独设置：有之前手填的值就恢复，否则以模板当前的值为起点继续改。累计消费与倍率在绑定
    // 模板期间也能改，以当前值为准，不被暂存的旧值覆盖。
    let next = pickOwnAllowance(form);
    if (convertsOwn) {
      const untouched = JSON.stringify(own.template) === JSON.stringify(next);
      setOwn({ template: next });
      next = untouched && own.custom ? own.custom : foldProfileAllowance(next, user, capabilities);
    } else if (stash) {
      // 次数与 Token 在模板下填的只是另给的那份，单独设置时恢复之前填的总数。
      const { requests, tokens } = stash.policy.limits;
      next = { ...next, lifetime: { ...next.lifetime, requests: requests.lifetime, tokens: tokens.lifetime } };
    }
    setForm(withOwnAllowance({ ...form, ...stash, source: "custom" }, next));
    setStash(null);
  };

  const profileMissing = bound && !selectedProfile;
  const identityInvalid = ["displayName", "username", "password"].some(
    (field) => field in validation.issues,
  );
  const rateInvalid = RATE_FIELDS.some((field) => field in validation.issues);
  const visiblePolicyIssues = submitted ? policyIssues : {};
  const invalidSections = new Set<string | null>(Object.keys(visiblePolicyIssues).map(issueSection));

  const submit = () => {
    setSubmitted(true);
    const identityOk = validation.validate();
    const order: Array<[SectionId, boolean]> = [
      ["profile", !identityOk && identityInvalid],
      ["source", profileMissing],
      ["limits", Object.keys(policyIssues).some((path) => issueSection(path) === "limits")],
      ["pricing", Object.keys(policyIssues).some((path) => issueSection(path) === "pricing")],
      ["rules", Object.keys(policyIssues).some((path) => issueSection(path) === "rules")],
      ["routes", Object.keys(policyIssues).some((path) => issueSection(path) === "routes")],
      ["rate", rateInvalid],
    ];
    const firstInvalid = order.find(([, invalid]) => invalid);
    if (firstInvalid) {
      setSection(firstInvalid[0]);
      return;
    }
    onSubmit(buildAccountUpdate(user, form, profiles, capabilities));
  };

  // 模板另给的总额度：只在绑定模板时有，和账号自己填的那份相加才是能用的。
  const granted = grantedByProfile(selectedProfile, capabilities);

  const readOnlyNote = selectedProfile ? (
    <Callout tone="info" icon={<ShieldCheck />} className="mb-4">
      {t("access_policy.managed_by_profile", { profile: selectedProfile.name })}
    </Callout>
  ) : null;

  const sections: PolicyEditorSection[] = [
    {
      id: "profile",
      group: SECTION_GROUP.profile,
      label: t("end_users.profile_section"),
      icon: <UserRound />,
      invalid: submitted && identityInvalid,
      title: t("end_users.profile_section"),
      content: (
        <div className="space-y-4">
          <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
            <FormField label={t("end_users.display_name")} required error={validation.error("displayName")}>
              <TextInput
                value={form.displayName}
                onChange={(event) => update({ displayName: event.target.value })}
                {...validation.bind("displayName")}
              />
            </FormField>
            <FormField label={t("end_users.username")} required error={validation.error("username")}>
              <TextInput
                value={form.username}
                onChange={(event) => update({ username: event.target.value })}
                autoComplete="off"
                spellCheck={false}
                {...validation.bind("username")}
              />
            </FormField>
          </div>
          <FormField
            label={t("end_users.new_password_label")}
            optional
            description={t("end_users.new_password_hint")}
            error={validation.error("password")}
          >
            <TextInput
              type="password"
              value={form.password}
              onChange={(event) => update({ password: event.target.value })}
              autoComplete="new-password"
              {...validation.bind("password")}
            />
          </FormField>
        </div>
      ),
    },
    {
      id: "source",
      group: SECTION_GROUP.source,
      label: t("access_policy.section_source"),
      icon: <ShieldCheck />,
      invalid: submitted && profileMissing,
      title: t("access_policy.section_source"),
      description: t("access_policy.source_desc"),
      content: (
        <div className="space-y-4">
          <ChoiceCards<PolicySource>
            value={form.source}
            onChange={changeSource}
            ariaLabel={t("access_policy.section_source")}
            options={[
              {
                value: "template",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {t("access_policy.source_template")}
                    <Tag
                      size="compact"
                      className="colorful:bg-emerald-50 colorful:text-emerald-700 colorful:dark:bg-emerald-500/15 colorful:dark:text-emerald-300"
                    >
                      {t("access_policy.recommended")}
                    </Tag>
                  </span>
                ),
                description: t("access_policy.source_template_desc"),
                icon: <ShieldCheck />,
              },
              {
                value: "custom",
                label: t("access_policy.source_custom"),
                description: t("access_policy.source_custom_desc"),
                icon: <SlidersHorizontal />,
              },
            ]}
          />
          {form.source === "template" ? (
            profiles.length > 0 ? (
              <>
                <ProfilePicker
                  profiles={profiles}
                  value={form.permissionProfileId}
                  onChange={applyProfile}
                  boundCounts={boundCounts}
                  ariaLabel={t("access_policy.pick_profile")}
                />
                {submitted && profileMissing ? (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                    {t("access_policy.profile_required")}
                  </p>
                ) : null}
              </>
            ) : (
              <EmptyState
                compact
                scene="route"
                title={t("access_policy.no_profiles_title")}
                description={t("access_policy.no_profiles_desc")}
                action={
                  <Link
                    to="/access/api-key-permissions"
                    className={buttonClassName({ size: "sm", variant: "secondary" })}
                  >
                    {t("access_policy.go_to_profiles")}
                  </Link>
                }
              />
            )
          ) : (
            <Callout tone="neutral" icon={<SlidersHorizontal />}>
              {initial?.source === "template"
                ? t("access_policy.custom_from_profile_hint")
                : t("access_policy.custom_hint")}
            </Callout>
          )}
        </div>
      ),
    },
    {
      id: "limits",
      group: SECTION_GROUP.limits,
      label: t("access_policy.section_limits"),
      icon: <Gauge />,
      badge: <NavLimitsValue limits={form.policy.limits} granted={granted} />,
      invalid: invalidSections.has("limits"),
      title: t("access_policy.account_limits_title"),
      description: t("access_policy.account_limits_desc"),
      content: (
        <div>
          {readOnlyNote}
          <QuotaMatrixEditor
            value={form.policy.limits}
            onChange={(limits) => setPolicy({ limits })}
            editableCells={bound ? ownCells : policyCaps ? undefined : LEGACY_ACCOUNT_CELLS}
            granted={granted}
            usage={user["quota-usage"]?.total}
            inFlight={user["quota-usage"]?.["in-flight"]}
            issues={visiblePolicyIssues}
            idPrefix="account-limits"
            label={t("access_policy.account_limits_title")}
          />
          {QUOTA_METRICS.map((metric) => {
            const given = granted.get(`${metric}.lifetime`);
            if (!given) return null;
            const extra = parseQuotaInput(metric, form.policy.limits[metric].lifetime).value ?? 0;
            return (
              <p key={metric} className="mt-2 text-xs leading-5 text-sn-label2 first-of-type:mt-4">
                {t("access_policy.granted_total", {
                  metric: t(`access_policy.metric_short.${metric}`),
                  granted: formatQuotaAmount(metric, given),
                  extra: formatQuotaAmount(metric, extra),
                  total: formatQuotaAmount(metric, given + extra),
                })}
              </p>
            );
          })}
          <p className="mt-4 text-2xs leading-5 text-sn-label3">{t("access_policy.limits_input_hint")}</p>
          {user["quota-usage"]?.["five-hour-resets-at"] ? (
            <p className="mt-1 text-2xs leading-5 text-sn-label3">
              {t("access_policy.five_hour_resets_at", {
                time: new Date(user["quota-usage"]["five-hour-resets-at"]).toLocaleString(),
              })}
            </p>
          ) : null}
        </div>
      ),
    },
  ];

  if (rateCaps) {
    sections.push({
      id: "pricing",
      group: SECTION_GROUP.pricing,
      label: t("billing_rate.section"),
      icon: <Coins />,
      badge: <NavRateValue pricing={form.pricing} base={selectedProfile?.pricing} />,
      invalid: invalidSections.has("pricing"),
      title: t("billing_rate.section"),
      description: t(bound ? "billing_rate.account_bound_desc" : "billing_rate.account_desc"),
      content: (
        <PricingEditor
          value={form.pricing}
          onChange={(pricing) => update({ pricing })}
          base={
            selectedProfile
              ? {
                  label: t("billing_rate.source_profile", { name: selectedProfile.name }),
                  pricing: selectedProfile.pricing,
                }
              : undefined
          }
          catalog={catalog}
          issues={visiblePolicyIssues}
          idPrefix="account-pricing"
        />
      ),
    });
  }

  if (policyCaps) {
    sections.push(
      {
        id: "rules",
        group: SECTION_GROUP.rules,
        label: t("access_policy.section_rules"),
        icon: <Boxes />,
        badge: <NavCountBadge count={form.policy.rules.length} />,
        invalid: invalidSections.has("rules"),
        title: t("access_policy.section_rules"),
        description: t("access_policy.rules_desc"),
        content: (
          <div>
            {readOnlyNote}
            <ModelRulesEditor
              value={form.policy.rules}
              onChange={bound ? undefined : (next) => setPolicy({ rules: next })}
              readOnly={bound}
              catalog={catalog}
              issues={visiblePolicyIssues}
              usage={user["quota-usage"]}
              allowFallback={capabilities.modelFallback}
              idPrefix="account"
            />
          </div>
        ),
      },
      {
        id: "routes",
        group: SECTION_GROUP.routes,
        label: t("access_policy.section_routes"),
        icon: <Route />,
        badge: <NavCountBadge count={form.policy.routes.length} />,
        invalid: invalidSections.has("routes"),
        title: t("access_policy.section_routes"),
        description: t("access_policy.routes_desc"),
        content: (
          <div className="space-y-4">
            {readOnlyNote}
            <ModelRoutesEditor
              value={form.policy.routes}
              onChange={bound ? undefined : (next) => setPolicy({ routes: next })}
              readOnly={bound}
              catalog={catalog}
              issues={visiblePolicyIssues}
              idPrefix="account"
            />
            {form.policy.routes.length > 0 || form.policy.rules.length > 0 ? (
              <PolicyTester routes={form.policy.routes} rules={form.policy.rules} catalog={catalog} />
            ) : null}
          </div>
        ),
      },
      {
        id: "access",
        group: SECTION_GROUP.access,
        label: t("access_policy.section_access"),
        icon: <ListFilter />,
        title: t("access_policy.section_access"),
        description: t("access_policy.access_desc"),
        content: (
          <div>
            {readOnlyNote}
            <AccessScopeFields
              value={form.access}
              onChange={bound ? undefined : (access) => update({ access })}
              readOnly={bound}
              availableChannelGroups={availableChannelGroups}
              availableChannels={filteredChannels}
              availableModels={availableModels}
            />
          </div>
        ),
      },
    );
  }

  sections.push({
    id: "rate",
    group: SECTION_GROUP.rate,
    label: policyCaps ? t("access_policy.section_rate_prompt") : t("access_policy.section_rate"),
    icon: <SlidersHorizontal />,
    invalid: submitted && rateInvalid,
    title: policyCaps ? t("access_policy.section_rate_prompt") : t("access_policy.section_rate"),
    description: t("access_policy.rate_desc"),
    content: (
      <div className="space-y-5">
        {readOnlyNote}
        <div className="grid gap-4 sm:grid-cols-3">
          {RATE_FIELDS.map((field) => (
            <FormField
              key={field}
              label={t(`access_policy.rate.${field}`)}
              error={validation.error(field)}
              reserveMeta={false}
            >
              <TextInput
                inputMode="numeric"
                value={form[field]}
                placeholder={t("access_policy.unlimited_short")}
                disabled={bound}
                onChange={(event) => update({ [field]: event.target.value } as Partial<AccountEditForm>)}
                {...validation.bind(field)}
              />
            </FormField>
          ))}
        </div>
        {policyCaps ? (
          <FormField
            label={t("api_key_permissions_page.form_system_prompt")}
            optional
            description={t("api_key_permissions_page.system_prompt_hint")}
          >
            <Textarea
              value={form.systemPrompt}
              aria-label={t("api_key_permissions_page.form_system_prompt")}
              placeholder={t("api_key_permissions_page.system_prompt_placeholder")}
              disabled={bound}
              rows={4}
              onChange={(event) => update({ systemPrompt: event.target.value })}
            />
          </FormField>
        ) : null}
      </div>
    ),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("end_users.edit")}
      hideHeader
      size="xl"
      bodyHeightClassName="h-[min(46rem,calc(100dvh-4rem))]"
      bodyOverflowClassName="overflow-hidden"
      bodyClassName="!p-0"
      onSubmitShortcut={submit}
    >
      <PolicyEditorLayout
        icon={<UserCog />}
        title={t("end_users.edit")}
        subtitle={endUserLabel(user)}
        groups={[
          { id: "account", label: t("access_policy.group_account") },
          { id: "quota", label: t("access_policy.group_quota") },
          { id: "model", label: t("access_policy.group_model") },
          { id: "access", label: t("access_policy.group_access") },
        ]}
        sections={sections}
        value={section}
        onChange={(id) => setSection(id as SectionId)}
        ariaLabel={t("access_policy.account_editor_nav")}
        related={
          onOpenPortalAccess
            ? { icon: <LayoutGrid />, label: t("end_users.portal_access_action"), onClick: onOpenPortalAccess }
            : undefined
        }
        sidebarNote={
          selectedProfile
            ? t("access_policy.footer_profile", { profile: selectedProfile.name })
            : t("access_policy.footer_custom")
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
            <Button onClick={onClose} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" loading={saving} onClick={submit}>
              {t("common.save")}
            </Button>
          </>
        }
      />
    </Modal>
  );
}
