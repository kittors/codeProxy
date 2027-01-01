import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  apiKeyPermissionProfilesApi,
  billingAdminApi,
  type ApiKeyPermissionProfile,
  type BillingPlan,
  type RegistrationDomainMode,
} from "@code-proxy/api-client";
import { MultiSelect, SectionHeader, SegmentedControl, Select } from "@code-proxy/ui";
import { useCan } from "@app/providers/useCan";
import { Reveal } from "@features/portal-desk/shell/Reveal";
import { SignupPreview } from "@features/portal-desk/tank/SignupPreview";
import { CommitInput, FieldLine, LineNote, SwitchLine, TextLine } from "./SettingLine";
import { useAttempt } from "./useAttempt";
import { publicTenantName, tenantLabel, type RegistrationState } from "./useRegistration";

const MODES: readonly RegistrationDomainMode[] = ["any", "allow", "deny"];

/** 「qq.com, @gmail.com」换行、空格、中文逗号都认。 */
const readDomains = (text: string): string[] =>
  [...new Set(text.split(/[\s,，;；、]+/).map((item) => item.replace(/^@/, "").toLowerCase()).filter(Boolean))];

/**
 * 左边是能不能注册、注册要填什么、注册了有什么，改一项存一项；右边是访客看到的那一页，跟着变。
 * 邀请码的几个开关和规则在「邀请规则」里一起定，这里只说明注册页上有没有那一格。
 */
export function SettingsTab({
  state,
  canWrite,
  billing,
}: {
  state: RegistrationState;
  canWrite: boolean;
  /** 后端有在线支付，才有套餐可选。 */
  billing: boolean;
}) {
  const { t } = useTranslation();
  const can = useCan();
  const id = useId();
  const { overview, settings } = state;
  const { attempt, reject, clear, errorOf } = useAttempt();
  const [profiles, setProfiles] = useState<ApiKeyPermissionProfile[] | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  /** 选了「只许这些」但一个域名都还没填：先在这里等着，填了才一起存。 */
  const [waitingMode, setWaitingMode] = useState<RegistrationDomainMode | null>(null);

  const mayReadProfiles = can("api_key_profiles.read");
  const mayReadPlans = billing && can("billing.read");
  useEffect(() => {
    let cancelled = false;
    // 读不到就不给选；已经选好的照样生效，也不会被改掉。
    if (mayReadProfiles) {
      apiKeyPermissionProfilesApi
        .list()
        .then((items) => !cancelled && setProfiles(items))
        .catch(() => undefined);
    }
    if (mayReadPlans) {
      billingAdminApi
        .listPlans()
        .then((items) => !cancelled && setPlans(items))
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [mayReadPlans, mayReadProfiles]);

  if (!overview || !settings) return null;

  const change = (next: Parameters<RegistrationState["save"]>[0]) => attempt(() => state.save(next));
  const commitNumber = (field: "initial_credit_usd" | "daily_limit") => async (text: string) => {
    const value = text === "" ? 0 : Number(text.replace(/^\$/, ""));
    if (!Number.isFinite(value) || value < 0 || (field === "daily_limit" && !Number.isInteger(value))) {
      reject(field, t(`registration.error.${field}`));
      return false;
    }
    return change({ [field]: value });
  };

  const mode = waitingMode ?? settings.email_domain_mode;
  const chooseMode = (next: RegistrationDomainMode) => {
    if (next === "allow" && settings.email_domains.length === 0) {
      setWaitingMode(next);
      return;
    }
    setWaitingMode(null);
    if (next !== settings.email_domain_mode) void change({ email_domain_mode: next });
  };
  const commitDomains = async (text: string) => {
    const domains = readDomains(text);
    const ok = await change({ email_domain_mode: mode, email_domains: domains });
    if (ok) setWaitingMode(null);
    return ok;
  };

  const profileGone = overview.missing.includes("profile");
  const profileOptions = [
    { value: "", label: t("registration.settings.profile_none") },
    ...(profiles ?? []).map((profile) => ({ value: profile.id, label: profile.name })),
  ];
  const known = profileOptions.some((option) => option.value === settings.permission_profile_id);
  if (!known) {
    profileOptions.push({
      value: settings.permission_profile_id,
      label: profileGone ? t("registration.settings.profile_gone") : settings.permission_profile_id,
    });
  }
  const lacks = settings.enabled ? overview.missing : [];
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-8">
        <section>
          <SwitchLine
            label={t("registration.settings.enabled")}
            description={t("registration.settings.enabled_desc", { tenant: tenantLabel(t, overview) })}
            checked={settings.enabled}
            disabled={!canWrite}
            onChange={(enabled) => void change({ enabled })}
          >
            <Reveal open={lacks.length > 0}>
              <div className="pt-1" role="status">
                <LineNote tone="warn">{t("registration.settings.not_yet")}</LineNote>
                {lacks.includes("mail") ? (
                  <LineNote tone="warn" to="?tab=mail" action={t("registration.settings.go_mail")}>
                    {t("registration.settings.lacks_mail")}
                  </LineNote>
                ) : null}
                {lacks.includes("profile") ? (
                  <LineNote tone="warn">{t("registration.settings.lacks_profile")}</LineNote>
                ) : null}
                {lacks.includes("limits") ? (
                  <LineNote tone="warn">{t("registration.settings.lacks_limits")}</LineNote>
                ) : null}
              </div>
            </Reveal>
          </SwitchLine>
        </section>

        <section>
          <SectionHeader title={t("registration.settings.form_title")} />
          <div className="mt-2">
            <SwitchLine
              label={t("registration.settings.verify")}
              description={t("registration.settings.verify_desc")}
              checked={settings.email_verification}
              disabled={!canWrite}
              onChange={(email_verification) => void change({ email_verification })}
            />
            <FieldLine
              label={t("registration.settings.domains")}
              description={t("registration.settings.domains_desc")}
              error={errorOf("email_domains")}
            >
              <SegmentedControl
                className="w-full"
                ariaLabel={t("registration.settings.domains")}
                value={mode}
                disabled={!canWrite}
                onChange={chooseMode}
                options={MODES.map((value) => ({ value, label: t(`registration.settings.domains_${value}`) }))}
              />
              <Reveal open={mode !== "any"}>
                <div className="pt-2">
                  <label htmlFor={`${id}-domains`} className="sr-only">
                    {t("registration.settings.domains_list")}
                  </label>
                  <CommitInput
                    id={`${id}-domains`}
                    value={settings.email_domains.join(", ")}
                    placeholder={t("registration.settings.domains_placeholder")}
                    disabled={!canWrite}
                    invalid={Boolean(errorOf("email_domains"))}
                    onEdit={clear}
                    onCommit={commitDomains}
                  />
                  {waitingMode ? <LineNote tone="warn">{t("registration.settings.domains_waiting")}</LineNote> : null}
                </div>
              </Reveal>
            </FieldLine>
            <TextLine label={t("registration.settings.invite")} to="?tab=rules" action={t("registration.settings.invite_go")}>
              {t(
                !settings.invite_codes
                  ? "registration.settings.invite_off"
                  : settings.invite_required
                    ? "registration.settings.invite_must"
                    : "registration.settings.invite_optional",
              )}
            </TextLine>
          </div>
        </section>

        <section>
          <SectionHeader title={t("registration.settings.gets_title")} />
          <div className="mt-2">
            {profiles || settings.permission_profile_id ? (
              <FieldLine
                label={t("registration.settings.profile")}
                description={t("registration.settings.profile_desc")}
                htmlFor={`${id}-profile`}
              >
                <Select
                  id={`${id}-profile`}
                  className="w-full"
                  value={settings.permission_profile_id}
                  disabled={!canWrite || !profiles}
                  options={profileOptions}
                  onChange={(permission_profile_id) => void change({ permission_profile_id })}
                />
              </FieldLine>
            ) : null}
            <FieldLine
              label={t("registration.settings.credit")}
              description={t("registration.settings.credit_desc")}
              htmlFor={`${id}-credit`}
              error={errorOf("initial_credit_usd")}
            >
              <CommitInput
                id={`${id}-credit`}
                value={String(settings.initial_credit_usd)}
                prefix="$"
                numeric
                disabled={!canWrite}
                invalid={Boolean(errorOf("initial_credit_usd"))}
                onEdit={clear}
                onCommit={commitNumber("initial_credit_usd")}
              />
              {settings.invite_codes && !overview.reward_applies ? (
                <LineNote tone="warn">{t("registration.settings.no_total")}</LineNote>
              ) : null}
            </FieldLine>
            {plans.length ? (
              <FieldLine
                label={t("registration.settings.plans")}
                description={t("registration.settings.plans_desc")}
                htmlFor={`${id}-plans`}
              >
                <MultiSelect
                  id={`${id}-plans`}
                  className="w-full"
                  value={settings.plan_ids}
                  disabled={!canWrite}
                  emptyLabel={t("registration.settings.plans_none")}
                  options={plans.map((plan) => ({ value: plan.id, label: plan.name }))}
                  onChange={(plan_ids) => void change({ plan_ids })}
                />
              </FieldLine>
            ) : null}
            <FieldLine
              label={t("registration.settings.daily")}
              description={t("registration.settings.daily_desc")}
              htmlFor={`${id}-daily`}
              error={errorOf("daily_limit")}
            >
              <CommitInput
                id={`${id}-daily`}
                value={String(settings.daily_limit)}
                numeric
                disabled={!canWrite}
                invalid={Boolean(errorOf("daily_limit"))}
                onEdit={clear}
                onCommit={commitNumber("daily_limit")}
              />
            </FieldLine>
          </div>
        </section>
      </div>

      <aside className="min-w-0">
        <div className="space-y-2 lg:sticky lg:top-4">
          <SignupPreview
            open={settings.enabled && overview.open}
            emailVerification={settings.email_verification}
            inviteCodes={settings.invite_codes}
            inviteRequired={settings.invite_codes && settings.invite_required}
            creditUsd={overview.reward_applies ? settings.initial_credit_usd : 0}
            tenantName={publicTenantName(overview)}
          />
          <p className="flex min-h-5 flex-wrap justify-between gap-x-4 text-xs leading-5 text-sn-label3">
            <span>{t(settings.enabled && overview.open ? "registration.settings.preview" : "registration.settings.preview_closed")}</span>
            <span role="status">{state.status === "idle" ? null : t(`registration.status_${state.status}`)}</span>
          </p>
        </div>
      </aside>
    </div>
  );
}
