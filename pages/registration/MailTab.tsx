import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { registrationApi, type MailInput, type MailProvider, type MailSecurity, type MailSettings } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  FormField,
  SectionHeader,
  SegmentedControl,
  Select,
  StatusTag,
  TextInput,
  useToast,
  type StatusTagTone,
} from "@code-proxy/ui";
import { Mail } from "@code-proxy/ui/icons";
import { Reveal } from "@features/portal-desk/shell/Reveal";
import { minuteOf } from "./cells";
import { describeFailure, readMailFailure, type AdminFailure } from "./failures";
import { LetterPreview } from "./LetterPreview";
import { applyPreset, MAIL_PRESETS, PORT_OF, presetOf } from "./mailPresets";
import type { RegistrationState } from "./useRegistration";

const PROVIDERS: readonly Exclude<MailProvider, "">[] = ["smtp", "cloudflare"];
const SECURITY: readonly MailSecurity[] = ["tls", "starttls", "none"];

const draftOf = (mail: MailSettings): MailInput => ({
  provider: mail.provider || "smtp",
  from_address: mail.from_address,
  from_name: mail.from_name,
  smtp_host: mail.smtp_host,
  smtp_port: mail.smtp_port || PORT_OF[mail.smtp_security || "tls"],
  smtp_security: mail.smtp_security || "tls",
  smtp_username: mail.smtp_username,
  smtp_password: mail.smtp_password,
  cloudflare_account_id: mail.cloudflare_account_id,
  cloudflare_api_token: mail.cloudflare_api_token,
});

function stateOf(mail: MailSettings): { key: string; tone: StatusTagTone } {
  if (!mail.configured) return { key: "none", tone: "neutral" };
  if (mail.last_error) return { key: "failing", tone: "bad" };
  return mail.ready ? { key: "ready", tone: "ok" } : { key: "untested", tone: "warn" };
}

/**
 * 发信：自己的 SMTP，或者 Cloudflare 的发信接口。用这份设置成功发出过一封测试邮件才算能用，
 * 改了地址或密码要重新测。改了没保存就点「发测试邮件」会先存再发，不用点两次。
 */
export function MailTab({ state, canWrite }: { state: RegistrationState; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const mail = state.overview?.mail;
  const [draft, setDraft] = useState<MailInput | null>(null);
  const [to, setTo] = useState("");
  const [wrong, setWrong] = useState<AdminFailure | null>(null);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  // 存成什么样就照着显示；没改过的时候才跟，填到一半时别的页签刷新不该把它冲掉。
  const base = mail ? draftOf(mail) : null;
  const signature = JSON.stringify(base);
  const values = draft ?? base;
  const dirty = draft !== null && JSON.stringify(draft) !== signature;
  const followed = useRef(signature);
  useEffect(() => {
    if (followed.current === signature) return;
    followed.current = signature;
    setDraft(null);
  }, [signature]);

  if (!mail || !values) return null;

  const set = (change: Partial<MailInput>) => {
    setDraft({ ...values, ...change });
    setWrong(null);
  };
  const errorOf = (field: string) => (wrong?.field === field ? wrong.message : undefined);
  const smtp = values.provider === "smtp";
  const disabled = !canWrite || busy !== null;
  const status = stateOf(mail);
  const failure = mail.last_error ? readMailFailure(t, mail.last_error) : null;

  const refuse = (error: unknown) => {
    const reason = describeFailure(t, error);
    setWrong(reason);
    return reason;
  };
  /** 存不上返回 false，错在哪写在那个输入框下面。 */
  const store = async (): Promise<boolean> => {
    try {
      state.replace(await registrationApi.updateMail({ ...values, smtp_port: Number(values.smtp_port) || 0 }));
      setDraft(null);
      return true;
    } catch (error) {
      refuse(error);
      return false;
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy("save");
    setWrong(null);
    if (await store()) notify({ type: "success", message: t("registration.mail.saved") });
    setBusy(null);
  };

  const test = async () => {
    if (busy) return;
    const address = to.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setWrong({ field: "to", message: t("registration.error.email"), detail: "" });
      return;
    }
    setBusy("test");
    setWrong(null);
    try {
      if ((dirty || !mail.configured) && !(await store())) return;
      state.replace(await registrationApi.testMail(address, i18n.resolvedLanguage ?? i18n.language));
      notify({ type: "success", message: t("registration.mail.test_sent", { address }) });
    } catch (error) {
      // 发不出去的原因后端记着，重新读一次就显示在上面；别的错（太频繁、地址不对）直接说。
      if (!refuse(error).field) await state.load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-6">
        <section>
          <SectionHeader
            title={t("registration.mail.title")}
            meta={<StatusTag tone={status.tone}>{t(`registration.mail.state_${status.key}`)}</StatusTag>}
            description={
              mail.ready && mail.tested_at
                ? t("registration.mail.tested_at", { time: minuteOf(mail.tested_at) })
                : t("registration.mail.desc")
            }
          />
          <Reveal open={Boolean(failure)}>
            {failure ? (
              <div className="pt-3">
                <Callout tone="danger" role="alert" title={failure.message}>
                  {failure.detail ? <span className="font-mono text-xs break-words">{failure.detail}</span> : null}
                </Callout>
              </div>
            ) : null}
          </Reveal>
        </section>

        <form
          ref={formRef}
          // 并排要看这一栏够不够宽：邮箱地址挤在半行里会被截掉。
          className="@container space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <SegmentedControl
            className="w-full"
            ariaLabel={t("registration.mail.provider")}
            value={values.provider}
            disabled={disabled}
            onChange={(provider) => set({ provider })}
            options={PROVIDERS.map((value) => ({ value, label: t(`registration.mail.provider_${value}`) }))}
          />

          {smtp ? (
            <>
              <FormField label={t("registration.mail.preset")} description={t("registration.mail.preset_desc")}>
                <Select
                  className="w-full"
                  value={presetOf(values.smtp_host)?.id ?? ""}
                  disabled={disabled}
                  placeholder={t("registration.mail.preset_other")}
                  options={[
                    ...MAIL_PRESETS.map((preset) => ({ value: preset.id, label: t(`registration.mail.preset_name.${preset.id}`) })),
                    { value: "", label: t("registration.mail.preset_other") },
                  ]}
                  onChange={(id) => {
                    const preset = MAIL_PRESETS.find((item) => item.id === id);
                    if (preset) set(applyPreset(values, preset));
                    else if (presetOf(values.smtp_host)) set({ smtp_host: "", smtp_username: "", smtp_password: "" });
                  }}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <FormField label={t("registration.mail.host")} error={errorOf("smtp_host")}>
                  <TextInput
                    value={values.smtp_host}
                    disabled={disabled}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="smtp.example.com"
                    onChange={(event) => set({ smtp_host: event.target.value })}
                  />
                </FormField>
                <FormField label={t("registration.mail.port")} error={errorOf("smtp_port")}>
                  <TextInput
                    value={values.smtp_port ? String(values.smtp_port) : ""}
                    disabled={disabled}
                    inputMode="numeric"
                    placeholder={String(PORT_OF[values.smtp_security])}
                    onChange={(event) => set({ smtp_port: Number(event.target.value.replace(/\D/g, "").slice(0, 5)) })}
                  />
                </FormField>
              </div>
              <FormField
                label={t("registration.mail.security")}
                description={t(`registration.mail.security_${values.smtp_security}_desc`)}
                error={errorOf("smtp_security")}
              >
                <SegmentedControl
                  className="w-full"
                  ariaLabel={t("registration.mail.security")}
                  value={values.smtp_security}
                  disabled={disabled}
                  onChange={(security) =>
                    set({
                      smtp_security: security,
                      ...(values.smtp_port === PORT_OF[values.smtp_security] ? { smtp_port: PORT_OF[security] } : {}),
                    })
                  }
                  options={SECURITY.map((value) => ({ value, label: t(`registration.mail.security_${value}`) }))}
                />
              </FormField>
              <div className="grid gap-4 @md:grid-cols-2">
                <FormField label={t("registration.mail.username")} error={errorOf("smtp_username")}>
                  <TextInput
                    value={values.smtp_username}
                    disabled={disabled}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => set({ smtp_username: event.target.value })}
                  />
                </FormField>
                <FormField label={t("registration.mail.password")} description={t("registration.mail.password_desc")} error={errorOf("smtp_password")}>
                  <TextInput
                    type="password"
                    value={values.smtp_password}
                    disabled={disabled}
                    autoComplete="new-password"
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => set({ smtp_password: event.target.value })}
                  />
                </FormField>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs leading-5 text-pretty text-sn-label3">{t("registration.mail.cloudflare_desc")}</p>
              <FormField label={t("registration.mail.account_id")} description={t("registration.mail.account_id_desc")} error={errorOf("cloudflare_account_id")}>
                <TextInput
                  value={values.cloudflare_account_id}
                  disabled={disabled}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                  onChange={(event) => set({ cloudflare_account_id: event.target.value })}
                />
              </FormField>
              <FormField label={t("registration.mail.api_token")} description={t("registration.mail.api_token_desc")} error={errorOf("cloudflare_api_token")}>
                <TextInput
                  type="password"
                  value={values.cloudflare_api_token}
                  disabled={disabled}
                  autoComplete="new-password"
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => set({ cloudflare_api_token: event.target.value })}
                />
              </FormField>
            </>
          )}

          <div className="grid gap-4 @md:grid-cols-2">
            <FormField label={t("registration.mail.from_address")} description={t("registration.mail.from_address_desc")} error={errorOf("from_address")}>
              <TextInput
                type="email"
                value={values.from_address}
                disabled={disabled}
                autoComplete="off"
                spellCheck={false}
                placeholder="noreply@example.com"
                onChange={(event) => set({ from_address: event.target.value })}
              />
            </FormField>
            <FormField label={t("registration.mail.from_name")} description={t("registration.mail.from_name_desc")} error={errorOf("from_name")}>
              <TextInput
                value={values.from_name}
                disabled={disabled}
                maxLength={64}
                placeholder="CliRelay"
                onChange={(event) => set({ from_name: event.target.value })}
              />
            </FormField>
          </div>

          {canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" loading={busy === "save"} disabled={!dirty || busy !== null}>
                {t("common.save")}
              </Button>
              {dirty ? (
                <Button
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() => {
                    setDraft(null);
                    setWrong(null);
                  }}
                >
                  {t("common.reset")}
                </Button>
              ) : null}
              {wrong && !wrong.field && !failure ? (
                <p role="alert" className="text-xs leading-5 text-sn-danger">
                  {wrong.message}
                </p>
              ) : null}
            </div>
          ) : null}
        </form>

        {canWrite ? (
          <form
            className="rounded-2xl bg-sn-subtle p-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void test();
            }}
          >
            <FormField label={t("registration.mail.test")} description={t("registration.mail.test_desc")} error={errorOf("to")}>
              <TextInput
                type="email"
                value={to}
                disabled={busy !== null}
                autoComplete="email"
                spellCheck={false}
                placeholder={t("registration.mail.test_placeholder")}
                onChange={(event) => {
                  setTo(event.target.value);
                  if (wrong?.field === "to") setWrong(null);
                }}
              />
            </FormField>
            <Button type="submit" className="mt-3" loading={busy === "test"} disabled={busy !== null}>
              <Mail size={16} aria-hidden="true" />
              {t(dirty ? "registration.mail.save_and_test" : "registration.mail.send_test")}
            </Button>
          </form>
        ) : null}
      </div>

      <aside className="min-w-0">
        <div className="space-y-2 lg:sticky lg:top-4">
          <LetterPreview name={values.from_name.trim() || "CliRelay"} address={values.from_address.trim()} />
          <p className="text-xs leading-5 text-sn-label3">{t("registration.mail.preview")}</p>
        </div>
      </aside>
    </div>
  );
}
