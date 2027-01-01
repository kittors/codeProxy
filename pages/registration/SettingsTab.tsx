import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  apiKeyPermissionProfilesApi,
  billingAdminApi,
  type ApiKeyPermissionProfile,
  type BillingPlan,
  type RegistrationDomainMode,
} from "@code-proxy/api-client";
import { Button, copyTextToClipboard, MultiSelect, SectionHeader, SegmentedControl, Select, useToast } from "@code-proxy/ui";
import { Copy, ExternalLink } from "@code-proxy/ui/icons";
import { useCan } from "@app/providers/useCan";
import { Reveal } from "@features/portal-desk/shell/Reveal";
import { SignupPreview } from "@features/portal-desk/tank/SignupPreview";
import { describeFailure } from "./failures";
import { signupUrl } from "./links";
import { CommitInput, FieldLine, LineNote, SwitchLine } from "./SettingLine";
import type { RegistrationState } from "./useRegistration";

const MODES: readonly RegistrationDomainMode[] = ["any", "allow", "deny"];

/** 「qq.com, @gmail.com」换行、空格、中文逗号都认。 */
const readDomains = (text: string): string[] =>
  [...new Set(text.split(/[\s,，;；、]+/).map((item) => item.replace(/^@/, "").toLowerCase()).filter(Boolean))];

/** 开放注册以后，发给别人的就是这个地址。 */
function SignupAddress({ tenantSlug }: { tenantSlug: string }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const url = signupUrl(tenantSlug);
  const copy = async () => {
    const ok = await copyTextToClipboard(url);
    notify(
      ok
        ? { type: "success", message: t("registration.address.copied") }
        : { type: "error", message: t("registration.copy_failed", { text: url }) },
    );
  };
  return (
    <div className="mt-2 flex items-center gap-1">
      <span className="min-w-0 truncate font-mono text-xs leading-5 text-sn-label2" title={url}>
        {url.replace(/^https?:\/\//, "")}
      </span>
      <Button variant="ghost" size="sm" aria-label={t("registration.address.copy")} title={t("registration.address.copy")} onClick={() => void copy()}>
        <Copy size={16} aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("registration.address.open")}
        title={t("registration.address.open")}
        onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
      >
        <ExternalLink size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}

/**
 * 左边是能不能注册、注册要填什么、注册了有什么，改一项存一项；右边是访客看到的那一页，跟着变。
 * 上一级没开时下一级收起来：没开邀请码，就没有「必须填」这回事。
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
  const { notify } = useToast();
  const can = useCan();
  const id = useId();
  const { overview, settings, home } = state;
  const [profiles, setProfiles] = useState<ApiKeyPermissionProfile[] | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [wrong, setWrong] = useState<{ field: string; message: string } | null>(null);
  /** 选了「只许这些」但一个域名都还没填：先在这里等着，填了才一起存。 */
  const [waitingMode, setWaitingMode] = useState<RegistrationDomainMode | null>(null);
  /** 系统租户把首页拿回来以后就没什么可选了，但刚拨过的那一行先留着，不在手底下消失。 */
  const [homeTouched, setHomeTouched] = useState(false);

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

  const change = async (next: Parameters<RegistrationState["save"]>[0]): Promise<boolean> => {
    setWrong(null);
    try {
      await state.save(next);
      return true;
    } catch (error) {
      const failure = describeFailure(t, error);
      if (failure.field) setWrong({ field: failure.field, message: failure.message });
      else notify({ type: "error", message: t("registration.save_failed", { message: failure.message }) });
      return false;
    }
  };
  const errorOf = (field: string) => (wrong?.field === field ? wrong.message : undefined);
  const commitNumber = (field: "initial_credit_usd" | "daily_limit") => async (text: string) => {
    const value = text === "" ? 0 : Number(text.replace(/^\$/, ""));
    if (!Number.isFinite(value) || value < 0 || (field === "daily_limit" && !Number.isInteger(value))) {
      setWrong({ field, message: t(`registration.error.${field}`) });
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
  const invites = overview.stats.active_invites;
  // 首页归谁由平台管理员定。系统租户本来就在首页，没有「不在」可选。
  const homeFixed = home && !overview.tenant_slug;
  const homeChoice = can("platform.tenants.update") && (homeTouched || !homeFixed);

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-8">
        <section>
          <SwitchLine
            label={t("registration.settings.enabled")}
            description={t(home && !homeChoice ? "registration.settings.enabled_desc" : "registration.settings.enabled_desc_link")}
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
            <Reveal open={settings.enabled && overview.open}>
              <SignupAddress tenantSlug={overview.tenant_slug} />
            </Reveal>
          </SwitchLine>
          <Reveal open={settings.enabled && homeChoice}>
            <SwitchLine
              label={t("registration.settings.home")}
              description={t("registration.settings.home_desc")}
              checked={home}
              disabled={!canWrite || homeFixed}
              onChange={(next) => {
                setHomeTouched(true);
                void change({ home: next });
              }}
            >
              <Reveal open={Boolean(overview.home_tenant) && !home}>
                <LineNote tone="muted">{t("registration.settings.home_taken", { name: overview.home_tenant })}</LineNote>
              </Reveal>
            </SwitchLine>
          </Reveal>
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
                    onCommit={commitDomains}
                  />
                  {waitingMode ? <LineNote tone="warn">{t("registration.settings.domains_waiting")}</LineNote> : null}
                </div>
              </Reveal>
            </FieldLine>
            <SwitchLine
              label={t("registration.settings.invites")}
              description={t("registration.settings.invites_desc")}
              checked={settings.invite_codes}
              disabled={!canWrite}
              onChange={(invite_codes) => void change({ invite_codes })}
            >
              <Reveal open={settings.invite_codes}>
                <LineNote
                  tone={invites === 0 && settings.invite_required ? "warn" : "muted"}
                  to="?tab=invites"
                  action={invites ? t("registration.settings.invites_ready", { count: invites }) : t("registration.settings.invites_create")}
                >
                  {invites ? null : t(settings.invite_required ? "registration.settings.invites_none_required" : "registration.settings.invites_none")}
                </LineNote>
              </Reveal>
            </SwitchLine>
            <Reveal open={settings.invite_codes}>
              <SwitchLine
                label={t("registration.settings.invite_required")}
                description={t("registration.settings.invite_required_desc")}
                checked={settings.invite_required}
                disabled={!canWrite}
                onChange={(invite_required) => void change({ invite_required })}
              />
            </Reveal>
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
