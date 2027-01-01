import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { registrationApi, type InviteCode } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  copyTextToClipboard,
  DateTimePicker,
  FormField,
  Modal,
  SegmentedControl,
  TextInput,
  useToast,
} from "@code-proxy/ui";
import { Copy, Link2 } from "@code-proxy/ui/icons";
import { gift } from "@features/portal-desk/shell/gift";
import { minuteOf } from "./cells";
import { describeFailure } from "./failures";
import { inviteUrl } from "./links";
import "./invite-ticket.css";

const FORM_ID = "registration-invite-form";
const DAY_MS = 86_400_000;
const LIFETIMES = ["never", "7", "30", "90", "custom"] as const;
type Lifetime = (typeof LIFETIMES)[number];

interface Draft {
  kind: "random" | "own";
  code: string;
  count: string;
  reward: string;
  maxUses: string;
  lifetime: Lifetime;
  expiresAt: string;
  note: string;
}

const EMPTY: Draft = {
  kind: "random",
  code: "",
  count: "1",
  reward: "",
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

const draftOf = (invite: InviteCode): Draft => ({
  ...EMPTY,
  kind: "own",
  code: invite.code,
  reward: invite.reward_usd ? String(invite.reward_usd) : "",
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
 */
export function InviteModal({
  target,
  rewardApplies,
  tenantSlug,
  onClose,
  onSaved,
}: {
  target: InviteCode | "new" | null;
  rewardApplies: boolean;
  tenantSlug: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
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

  useEffect(() => {
    if (!target) return;
    setDraft(target === "new" ? EMPTY : draftOf(target));
    setWrong({});
    setFailure("");
    setMade(null);
  }, [target]);

  const edit = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setWrong({});
    setFailure("");
  };

  const check = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    const count = number(draft.count);
    const reward = number(draft.reward);
    const uses = number(draft.maxUses);
    const letters = draft.code.replace(/[\s_-]/g, "");
    if (!editing && draft.kind === "own" && !/^[a-z0-9]{4,32}$/i.test(letters)) errors.code = t("registration.error.code");
    if (!editing && draft.kind === "random" && !(Number.isInteger(count) && count >= 1 && count <= 500)) {
      errors.count = t("registration.error.count");
    }
    if (!(reward >= 0 && reward <= 100_000)) errors.reward_usd = t("registration.error.reward_usd");
    if (!(Number.isInteger(uses) && uses >= 0 && uses <= 1_000_000)) errors.max_uses = t("registration.error.max_uses");
    if (!expiryOf(draft).valid) errors.expires_at = t("registration.error.expires_required");
    return errors;
  };

  const submit = async () => {
    const errors = check();
    setWrong(errors);
    if (saving || Object.keys(errors).length) return;
    setSaving(true);
    setFailure("");
    const at = expiryOf(draft).at;
    const terms = { note: draft.note.trim(), reward_usd: number(draft.reward), max_uses: number(draft.maxUses) };
    try {
      if (editing) {
        // 到期时间没动就不带：已经过期的码，改个备注不该被拦下。
        const moved = (at ? toLocalInput(at.toISOString()) : "") !== (editing.expires_at ? toLocalInput(editing.expires_at) : "");
        await registrationApi.updateInvite(editing.id, {
          ...terms,
          ...(moved ? (at ? { expires_at: at.toISOString() } : { no_expiry: true }) : {}),
        });
        notify({ type: "success", message: t("registration.invites.saved", { code: editing.code }) });
        onSaved();
        onClose();
      } else {
        const own = draft.kind === "own";
        const items = await registrationApi.createInvites({
          ...terms,
          code: own ? draft.code.trim() : "",
          count: own ? 1 : number(draft.count),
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

  const own = draft.kind === "own";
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
            <Button type="submit" form={FORM_ID} variant="primary" loading={saving}>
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
                void copy(made.map((item) => inviteUrl(item.code, tenantSlug)).join("\n"), t("registration.invites.links_copied", { count: made.length }))
              }
            >
              <Link2 size={16} aria-hidden="true" />
              {t("registration.invites.copy_links", { count: made.length })}
            </Button>
          </div>
          <p className="text-xs leading-5 text-sn-label3">{t("registration.invites.made_hint")}</p>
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
          {editing ? null : (
            <>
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
              {own ? (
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
            </>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={t("registration.invites.reward")}
              description={t(
                !rewardApplies
                  ? "registration.invites.reward_useless"
                  : editing
                    ? "registration.invites.reward_desc_edit"
                    : "registration.invites.reward_desc",
              )}
              error={wrong.reward_usd}
            >
              <TextInput
                value={draft.reward}
                inputMode="decimal"
                placeholder="0"
                disabled={saving || (!rewardApplies && !draft.reward)}
                startAdornment={<span className="text-sm text-sn-label3">$</span>}
                onChange={(event) => edit({ reward: event.target.value })}
              />
            </FormField>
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
          {editing ? (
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
          <FormField label={t("registration.invites.note")} description={t("registration.invites.note_desc")} optional error={wrong.note}>
            <TextInput value={draft.note} maxLength={200} disabled={saving} onChange={(event) => edit({ note: event.target.value })} />
          </FormField>
        </form>
      )}
    </Modal>
  );
}

/** 刚建好的那一张：码写大，送多少、能用几次写在票根上。 */
function Ticket({ invite }: { invite: InviteCode }) {
  const { t } = useTranslation();
  return (
    <div className="rg-ticket">
      <p className="rg-ticket-code">{invite.code}</p>
      <div className="rg-ticket-stub">
        <p className="rg-ticket-worth">{invite.reward_usd > 0 ? `+${gift(invite.reward_usd)}` : t("registration.invites.no_reward")}</p>
        <p>{invite.max_uses ? t("registration.invites.ticket_uses", { count: invite.max_uses }) : t("registration.invites.ticket_unlimited")}</p>
      </div>
    </div>
  );
}
