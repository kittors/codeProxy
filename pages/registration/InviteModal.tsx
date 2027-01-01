import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { registrationApi, type InviteCode, type InviteTerms } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  copyTextToClipboard,
  DateTimePicker,
  FormField,
  Modal,
  SegmentedControl,
  Select,
  TextInput,
  useToast,
} from "@code-proxy/ui";
import { Copy, Link2 } from "@code-proxy/ui/icons";
import { gift } from "@features/portal-desk/shell/gift";
import { givenUsd, inviteeTerms, inviteSentences, NO_TERMS, templateName } from "@features/invite-rules";
import { tenantPortalUrl } from "@features/portal-links";
import { minuteOf } from "./cells";
import { describeFailure } from "./failures";
import { draftParams, draftRule, fieldName, missingNeeds, numbersOf, readDrafts, textOf, triggerName, type RuleDraft } from "./ruleForm";
import { LineNote } from "./SettingLine";
import type { RegistrationState } from "./useRegistration";
import "./invite-ticket.css";

const FORM_ID = "registration-invite-form";
const DAY_MS = 86_400_000;
const LIFETIMES = ["never", "7", "30", "90", "custom"] as const;
type Lifetime = (typeof LIFETIMES)[number];

interface Draft {
  kind: "random" | "own";
  code: string;
  count: string;
  /** 照哪一套送；改现成的码时空着，表示保持它现在的。 */
  template: string;
  /** 只有给新用户的那几条，数可以当场改，改了只影响这一批码。 */
  rules: RuleDraft[];
  maxUses: string;
  lifetime: Lifetime;
  expiresAt: string;
  note: string;
}

const EMPTY: Draft = {
  kind: "random",
  code: "",
  count: "1",
  template: "",
  rules: [],
  maxUses: "1",
  lifetime: "never",
  expiresAt: "",
  note: "",
};

const pad = (value: number) => String(value).padStart(2, "0");
const toLocalInput = (iso: string): string => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const rulesOf = (terms: InviteTerms): RuleDraft[] => inviteeTerms(terms).rules.map((rule, index) => draftRule(rule, index));

const draftOf = (invite: InviteCode): Draft => ({
  ...EMPTY,
  kind: "own",
  code: invite.code,
  rules: rulesOf(invite.terms),
  maxUses: invite.max_uses ? String(invite.max_uses) : "",
  lifetime: invite.expires_at ? "custom" : "never",
  expiresAt: invite.expires_at ? toLocalInput(invite.expires_at) : "",
  note: invite.note,
});

const number = (text: string): number => (text.trim() === "" ? 0 : Number(text.trim().replace(/^\$/, "")));

function expiryOf(draft: Draft): { at: Date | null; valid: boolean } {
  if (draft.lifetime === "never") return { at: null, valid: true };
  if (draft.lifetime !== "custom") return { at: new Date(Date.now() + Number(draft.lifetime) * DAY_MS), valid: true };
  const at = new Date(draft.expiresAt);
  return { at, valid: Boolean(draft.expiresAt) && !Number.isNaN(at.getTime()) };
}

/**
 * 新建和修改邀请码。新建完不关窗，直接把码和链接摆出来给人复制：建它就是为了发出去。
 * 随机码默认只能用一次，适合一人发一个；自己起的码默认不限次，适合公开贴出来。
 *
 * 送什么从邀请规则里挑一套，只取给新用户的那几条：后台发的码没有邀请人。用户自己的码照现在用的那一套走，
 * 这里只能写备注。
 */
export function InviteModal({
  target,
  state,
  onClose,
  onSaved,
}: {
  target: InviteCode | "new" | null;
  state: RegistrationState;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const [made, setMade] = useState<InviteCode[] | null>(null);
  /** 关着的时候留着最后一次的样子，退场时不会先变空。 */
  const shown = useRef<InviteCode | "new">("new");
  if (target) shown.current = target;
  const editing = shown.current === "new" ? null : shown.current;
  const personal = Boolean(editing?.owner);
  const { overview, book, bookError, template: selected } = state;
  const rewardApplies = overview?.reward_applies ?? true;
  const tenantSlug = overview?.tenant_slug ?? "";
  /** 送什么要照规则清单画，没读到之前不能填，更不能存：会存成什么都不送。 */
  const ready = personal || book !== null;

  useEffect(() => {
    if (!target || !ready) return;
    // 没有总额度可加时，送额度的建不出来，先选一套不送的。
    const first = rewardApplies ? selected : (book?.templates.find((item) => !inviteeTerms(item.terms).rules.length) ?? selected);
    setDraft(target === "new" ? { ...EMPTY, template: first?.id ?? "", rules: rulesOf(first?.terms ?? NO_TERMS) } : draftOf(target));
    setWrong({});
    setFailure("");
    setMade(null);
    // 只在打开时填一次，填到一半时列表和设置刷新不该把它冲掉。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, ready]);

  const edit = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setWrong({});
    setFailure("");
  };

  const read = book ? readDrafts(t, book, draft.rules) : { rules: [], errors: {} };
  const terms: InviteTerms = { ...NO_TERMS, rules: read.rules };

  const sameTerms = (invite: InviteCode) =>
    book !== null && JSON.stringify(read.rules) === JSON.stringify(readDrafts(t, book, rulesOf(invite.terms)).rules);

  const check = (): Record<string, string> => {
    const errors: Record<string, string> = personal ? {} : { ...read.errors };
    const count = number(draft.count);
    const uses = number(draft.maxUses);
    const letters = draft.code.replace(/[\s_-]/g, "");
    if (!editing && draft.kind === "own" && !/^[a-z0-9]{4,32}$/i.test(letters)) errors.code = t("registration.error.code");
    if (!editing && draft.kind === "random" && !(Number.isInteger(count) && count >= 1 && count <= 500)) {
      errors.count = t("registration.error.count");
    }
    if (!(Number.isInteger(uses) && uses >= 0 && uses <= 1_000_000)) errors.max_uses = t("registration.error.max_uses");
    if (!expiryOf(draft).valid) errors.expires_at = t("registration.error.expires_required");
    return errors;
  };

  const submit = async () => {
    const errors = check();
    setWrong(errors);
    if (!ready || saving || Object.keys(errors).length) return;
    setSaving(true);
    setFailure("");
    const at = expiryOf(draft).at;
    const note = draft.note.trim();
    try {
      if (editing && personal) {
        await registrationApi.updateInvite(editing.id, { note });
        notify({ type: "success", message: t("registration.invites.saved", { code: editing.code }) });
        onSaved();
        onClose();
      } else if (editing) {
        // 到期时间、送什么没动就不带：已经过期的码、后来没有总额度可加的码，改个备注不该被拦下。
        const moved = (at ? toLocalInput(at.toISOString()) : "") !== (editing.expires_at ? toLocalInput(editing.expires_at) : "");
        await registrationApi.updateInvite(editing.id, {
          note,
          max_uses: number(draft.maxUses),
          ...(sameTerms(editing) ? {} : { terms }),
          ...(moved ? (at ? { expires_at: at.toISOString() } : { no_expiry: true }) : {}),
        });
        notify({ type: "success", message: t("registration.invites.saved", { code: editing.code }) });
        onSaved();
        onClose();
      } else {
        const own = draft.kind === "own";
        const items = await registrationApi.createInvites({
          code: own ? draft.code.trim() : "",
          count: own ? 1 : number(draft.count),
          note,
          terms,
          max_uses: number(draft.maxUses),
          expires_at: at ? at.toISOString() : null,
        });
        setMade(items);
        onSaved();
      }
    } catch (error) {
      const reason = describeFailure(t, error);
      if (reason.field) setWrong({ [reason.field]: reason.message });
      else setFailure(reason.message);
    } finally {
      setSaving(false);
    }
  };

  const copy = async (text: string, done: string) => {
    const ok = await copyTextToClipboard(text);
    notify(ok ? { type: "success", message: done } : { type: "error", message: t("registration.copy_failed_short") });
  };

  /** 新用户看到的几句连成一段；中文句号后面不空格。 */
  const tellInvitee = (terms: InviteTerms) => inviteSentences(t, terms, "invitee").join(i18n.language.startsWith("zh") ? "" : " ");
  const own = draft.kind === "own";
  const needs = book ? missingNeeds(book, draft.rules) : [];
  const numbers = book ? draft.rules.flatMap((rule, index) => numbersOf(book, draftParams(rule), index).map((item) => ({ rule, item }))) : [];
  const until = draft.lifetime !== "never" && draft.lifetime !== "custom" ? expiryOf(draft).at : null;

  return (
    <Modal
      open={target !== null}
      size="md"
      title={made ? t("registration.invites.made_title", { count: made.length }) : editing ? t("registration.invites.edit_title", { code: editing.code }) : t("registration.invites.create")}
      onClose={onClose}
      onSubmitShortcut={made ? undefined : () => void submit()}
      footer={
        made ? (
          <Button variant="primary" onClick={onClose}>
            {t("common.done")}
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form={FORM_ID} variant="primary" loading={saving} disabled={!ready}>
              {t(editing ? "common.save" : "common.create")}
            </Button>
          </>
        )
      }
    >
      {made ? (
        <div className="space-y-4">
          {made.length === 1 ? (
            <Ticket invite={made[0]} />
          ) : (
            <pre className="max-h-64 overflow-auto rounded-xl bg-sn-subtle px-4 py-3 font-mono text-sm leading-6 text-sn-label select-all" tabIndex={0}>
              {made.map((item) => item.code).join("\n")}
            </pre>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              variant="secondary"
              onClick={() => void copy(made.map((item) => item.code).join("\n"), t("registration.invites.codes_copied", { count: made.length }))}
            >
              <Copy size={16} aria-hidden="true" />
              {t("registration.invites.copy_codes", { count: made.length })}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                void copy(made.map((item) => tenantPortalUrl(tenantSlug, item.code)).join("\n"), t("registration.invites.links_copied", { count: made.length }))
              }
            >
              <Link2 size={16} aria-hidden="true" />
              {t("registration.invites.copy_links", { count: made.length })}
            </Button>
          </div>
          <div className="text-xs leading-5 text-sn-label3">
            <p>{t("registration.invites.they_see", { text: tellInvitee(made[0]?.terms ?? NO_TERMS) })}</p>
            <p>{t("registration.invites.made_hint")}</p>
          </div>
        </div>
      ) : (
        <form
          id={FORM_ID}
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {failure ? (
            <Callout tone="danger" role="alert">
              {failure}
            </Callout>
          ) : null}
          {!ready && bookError ? (
            <Callout
              tone="danger"
              role="alert"
              actions={
                <Button size="sm" onClick={() => void state.loadBook()}>
                  {t("common.retry")}
                </Button>
              }
            >
              {bookError}
            </Callout>
          ) : null}
          {editing ? null : (
            <SegmentedControl
              className="w-full"
              ariaLabel={t("registration.invites.kind")}
              value={draft.kind}
              disabled={saving}
              onChange={(kind) =>
                edit({ kind, maxUses: draft.maxUses === (draft.kind === "random" ? "1" : "") ? (kind === "random" ? "1" : "") : draft.maxUses })
              }
              options={(["random", "own"] as const).map((value) => ({ value, label: t(`registration.invites.kind_${value}`) }))}
            />
          )}
          {personal ? null : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {editing ? null : own ? (
                  <FormField label={t("registration.invites.code")} description={t("registration.invites.code_desc")} error={wrong.code}>
                    <TextInput
                      value={draft.code}
                      maxLength={48}
                      disabled={saving}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="WELCOME2027"
                      className="font-mono uppercase placeholder:normal-case"
                      onChange={(event) => edit({ code: event.target.value })}
                    />
                  </FormField>
                ) : (
                  <FormField label={t("registration.invites.count")} error={wrong.count}>
                    <TextInput value={draft.count} inputMode="numeric" disabled={saving} onChange={(event) => edit({ count: event.target.value })} />
                  </FormField>
                )}
                <FormField
                  label={t("registration.invites.max_uses")}
                  description={editing?.used_count ? t("registration.invites.max_uses_used", { count: editing.used_count }) : t("registration.invites.max_uses_desc")}
                  error={wrong.max_uses}
                >
                  <TextInput
                    value={draft.maxUses}
                    inputMode="numeric"
                    placeholder={t("registration.invites.unlimited")}
                    disabled={saving}
                    onChange={(event) => edit({ maxUses: event.target.value })}
                  />
                </FormField>
              </div>
              {book ? (
                <div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label={t("registration.invites.gives")} error={wrong.terms}>
                      <Select
                        value={draft.template}
                        disabled={saving}
                        options={[
                          ...(editing ? [{ value: "", label: t("registration.invites.gives_keep") }] : []),
                          ...book.templates.map((item) => ({ value: item.id, label: templateName(t, item) })),
                        ]}
                        onChange={(template) =>
                          edit({ template, rules: rulesOf(book.templates.find((item) => item.id === template)?.terms ?? editing?.terms ?? NO_TERMS) })
                        }
                      />
                    </FormField>
                    {numbers.map(({ rule, item }) => (
                      <FormField
                        key={item.path}
                        label={
                          // 只有一条时不用说是哪一条。
                          draft.rules.length > 1
                            ? t("registration.invites.gives_field", { when: triggerName(t, rule.when), field: fieldName(t, item) })
                            : fieldName(t, item)
                        }
                        error={wrong[item.path]}
                      >
                        <TextInput
                          value={textOf(rule, item)}
                          inputMode="decimal"
                          disabled={saving}
                          startAdornment={item.field.kind === "usd" ? <span className="text-sm text-sn-label3">$</span> : undefined}
                          onChange={(event) =>
                            edit({
                              rules: draft.rules.map((other) =>
                                other.key === rule.key ? { ...rule, texts: { ...rule.texts, [item.slot]: event.target.value } } : other,
                              ),
                            })
                          }
                        />
                      </FormField>
                    ))}
                  </div>
                  <p className="mt-2 text-xs leading-5 text-sn-label3" data-testid="invite-gives">
                    {t("registration.invites.they_see", { text: tellInvitee(terms) })}
                    {numbers.length ? <span className="block">{t("registration.invites.gives_only")}</span> : null}
                  </p>
                  {needs.length ? (
                    <LineNote tone="warn">{t(needs.includes("payments") ? "registration.rules.wait_payments" : "registration.rules.wait_other")}</LineNote>
                  ) : null}
                  {rewardApplies ? null : <LineNote tone="warn">{t("registration.invites.reward_useless")}</LineNote>}
                </div>
              ) : null}
            </>
          )}
          {personal ? null : editing ? (
            <FormField label={t("registration.invites.expires")} description={t("registration.invites.expires_desc")} error={wrong.expires_at}>
              <DateTimePicker
                value={draft.expiresAt}
                disabled={saving}
                onChange={(expiresAt) => edit({ expiresAt, lifetime: expiresAt ? "custom" : "never" })}
              />
            </FormField>
          ) : (
            <FormField
              label={t("registration.invites.expires")}
              description={until ? t("registration.invites.until", { time: minuteOf(until) }) : undefined}
              error={wrong.expires_at}
            >
              <div className="space-y-2">
                <SegmentedControl
                  className="w-full"
                  ariaLabel={t("registration.invites.expires")}
                  value={draft.lifetime}
                  disabled={saving}
                  onChange={(lifetime) => edit({ lifetime })}
                  options={LIFETIMES.map((value) => ({
                    value,
                    label:
                      value === "never" || value === "custom"
                        ? t(`registration.invites.expires_${value}`)
                        : t("registration.invites.expires_days", { count: Number(value) }),
                  }))}
                />
                {draft.lifetime === "custom" ? (
                  <DateTimePicker
                    value={draft.expiresAt}
                    disabled={saving}
                    aria-label={t("registration.invites.expires")}
                    onChange={(expiresAt) => edit({ expiresAt })}
                  />
                ) : null}
              </div>
            </FormField>
          )}
          <FormField label={t("registration.invites.note")} description={t(personal ? "registration.invites.note_desc_personal" : "registration.invites.note_desc")} optional error={wrong.note}>
            <TextInput value={draft.note} maxLength={200} disabled={saving} onChange={(event) => edit({ note: event.target.value })} />
          </FormField>
        </form>
      )}
    </Modal>
  );
}

/** 刚建好的那一张：码写大，一共送多少、能用几次写在票根上；分几次给的，下面那行说明白。 */
function Ticket({ invite }: { invite: InviteCode }) {
  const { t } = useTranslation();
  const worth = givenUsd(inviteeTerms(invite.terms));
  return (
    <div className="rg-ticket">
      <p className="rg-ticket-code">{invite.code}</p>
      <div className="rg-ticket-stub">
        <p className="rg-ticket-worth">{worth > 0 ? `+${gift(worth)}` : t("registration.invites.pass_only")}</p>
        <p>{invite.max_uses ? t("registration.invites.ticket_uses", { count: invite.max_uses }) : t("registration.invites.ticket_unlimited")}</p>
      </div>
    </div>
  );
}
