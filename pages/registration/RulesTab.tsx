import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { InviteTemplate } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  confirmDialog,
  NumberFlow,
  SectionHeader,
  Skeleton,
} from "@code-proxy/ui";
import { Reveal } from "@features/portal-desk/shell/Reveal";
import { gift } from "@features/portal-desk/shell/gift";
import { givenUsd, NO_TERMS, templateName } from "@features/invite-rules";
import { InvitePreview } from "./InvitePreview";
import { RuleCards } from "./RuleCards";
import { RuleModal, type RuleTarget } from "./RuleModal";
import { RuleNumbers } from "./RuleNumbers";
import { LineNote, SwitchLine } from "./SettingLine";
import { useAttempt } from "./useAttempt";
import type { RegistrationState } from "./useRegistration";

/**
 * 邀请码开不开、用户能不能邀请别人、邀请来人给什么。上一级没开时下一级收起来。
 *
 * 点一张卡片就换上那一套，改一个数就存；要加减规则才进「高级编辑」。右边是用户在门户看到的那几句，
 * 和左边同一份规则，改完不用去门户核对。
 */
export function RulesTab({ state, canWrite }: { state: RegistrationState; canWrite: boolean }) {
  const { t } = useTranslation();
  const { attempt, reject, clear, errorOf } = useAttempt();
  const [editing, setEditing] = useState<RuleTarget | null>(null);
  const { overview, settings, book, template } = state;
  if (!overview || !settings) return null;

  const change = (next: Parameters<RegistrationState["save"]>[0]) =>
    attempt(() => state.save(next));
  const issued = overview.stats.active_invites;
  const invitesOn = settings.invite_codes && settings.user_invites;
  const terms = template?.terms ?? NO_TERMS;

  // 弹窗里改完，页面上填到一半的那个报错就不对了。
  const open = (target: RuleTarget) => {
    clear();
    setEditing(target);
  };
  const remove = async (target: InviteTemplate) => {
    const confirmed = await confirmDialog({
      title: t("registration.rules.delete_title", { name: templateName(t, target) }),
      description: t("registration.rules.delete_desc"),
      confirmText: t("common.delete"),
      variant: "danger",
    });
    if (confirmed) await attempt(() => state.removeTemplate(target.id));
  };

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(18rem,3fr)]">
      <div className="isolate min-w-0">
        <section>
          <SwitchLine
            label={t("registration.rules.codes")}
            description={t("registration.rules.codes_desc")}
            checked={settings.invite_codes}
            disabled={!canWrite}
            onChange={(invite_codes) => void change({ invite_codes })}
          />
          <Reveal open={settings.invite_codes}>
            <div className="ml-5">
              <SwitchLine
                label={t("registration.rules.users")}
                description={t("registration.rules.users_desc")}
                checked={settings.user_invites}
                disabled={!canWrite}
                onChange={(user_invites) => void change({ user_invites })}
              />
              <SwitchLine
                label={t("registration.rules.required")}
                description={t("registration.rules.required_desc")}
                checked={settings.invite_required}
                disabled={!canWrite}
                onChange={(invite_required) => void change({ invite_required })}
              >
                <Reveal open={settings.invite_required && issued === 0}>
                  <LineNote
                    tone="warn"
                    to="?tab=invites"
                    action={t("registration.rules.supply_create")}
                  >
                    {t(
                      settings.user_invites
                        ? "registration.rules.supply_users_only"
                        : "registration.rules.supply_none",
                    )}
                  </LineNote>
                </Reveal>
              </SwitchLine>
            </div>
          </Reveal>
        </section>

        <Reveal open={invitesOn}>
          <section className="pt-8">
            <SectionHeader
              title={t("registration.rules.title")}
              description={t("registration.rules.desc")}
            />
            <div className="mt-4">
              {book && template ? (
                <div className="space-y-3">
                  <RuleCards
                    book={book}
                    selected={template.id}
                    disabled={!canWrite}
                    onChoose={(invite_template) => {
                      if (invite_template !== template.id) void change({ invite_template });
                    }}
                    onEdit={(target) => open({ mode: "edit", template: target })}
                    onRemove={(target) => void remove(target)}
                  />
                  <RuleNumbers
                    book={book}
                    template={template}
                    disabled={!canWrite}
                    risky={!settings.email_verification}
                    rewardApplies={overview.reward_applies}
                    errorOf={errorOf}
                    reject={reject}
                    clear={clear}
                    onSave={(next) =>
                      attempt(() => state.saveTemplate(template.id, template.name, next))
                    }
                    onEdit={() => open({ mode: "edit", template })}
                    onCopy={() => open({ mode: "copy", template })}
                    onReset={() => void attempt(() => state.removeTemplate(template.id))}
                  />
                </div>
              ) : state.bookError ? (
                <Callout
                  tone="danger"
                  role="alert"
                  actions={
                    <Button size="sm" onClick={() => void state.loadBook()}>
                      {t("common.retry")}
                    </Button>
                  }
                >
                  {state.bookError}
                </Callout>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="block h-24 w-full" rounded="lg" />
                  ))}
                </div>
              )}
            </div>
          </section>
        </Reveal>
      </div>

      <aside className="min-w-0">
        {/* 上面的空写在里面：左边一收一放，它贴不贴顶都在同一个位置。 */}
        <div className="space-y-2 lg:sticky lg:top-0 lg:pt-4">
          <InvitePreview on={invitesOn} terms={terms} />
          <p className="flex min-h-5 flex-wrap justify-between gap-x-4 text-xs leading-5 text-sn-label3">
            <span>
              {t(invitesOn ? "registration.rules.preview" : "registration.rules.preview_off")}
            </span>
            <span role="status">
              {state.status === "idle" ? null : t(`registration.status_${state.status}`)}
            </span>
          </p>
          <Reveal open={invitesOn}>
            <p className="flex items-baseline justify-between gap-4 pt-2 text-sm text-sn-label2">
              {t("registration.rules.cost")}
              <NumberFlow
                value={givenUsd(terms)}
                format={gift}
                className="text-xl font-semibold text-sn-label tabular-nums"
              />
            </p>
          </Reveal>
        </div>
      </aside>

      <RuleModal
        target={editing}
        book={book}
        onClose={() => setEditing(null)}
        onSave={(target, name, next) =>
          target.mode === "copy"
            ? state.addTemplate(name, next)
            : state.saveTemplate(target.template.id, name, next)
        }
      />
    </div>
  );
}
