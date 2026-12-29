import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Announcement, AnnouncementRecipients } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  Checkbox,
  ChoiceCards,
  DateTimePicker,
  FormField,
  Modal,
  SegmentedControl,
  Skeleton,
  Textarea,
  TextInput,
  useFormValidation,
} from "@code-proxy/ui";
import { KeyRound, ListChecks, Megaphone, UserRound, UsersRound } from "@code-proxy/ui/icons";
import { NoticePreview } from "@features/portal-desk/service/NoticePreview";
import {
  announcementRules,
  countChars,
  formOf,
  type AnnouncementForm,
  type AnnouncementLimits,
} from "./announcementForm";
import { RecipientFields } from "./RecipientFields";

/** 打开编辑窗时手里拿的是什么：空白的、某一条、或者照着某一条再写一条。 */
export type EditorTarget =
  | { mode: "new" }
  | { mode: "edit" | "again"; announcement: Announcement };

const FORM_ID = "announcement-form";

/**
 * 写公告：写什么、发给谁、什么时候。写的时候下面就是用户会收到的那封信。
 *
 * 已经在显示的那条只能改内容、对象和结束时间；收起过它的人要不要再看一遍，由写的人说了算。
 */
export function AnnouncementEditor({
  target,
  recipients,
  recipientsError,
  onRetryRecipients,
  limits,
  problem,
  busy,
  onSubmit,
  onClose,
}: {
  target: EditorTarget | null;
  recipients: AnnouncementRecipients | null;
  recipientsError: string;
  onRetryRecipients: () => void;
  limits: AnnouncementLimits;
  /** 上一次保存为什么没成。 */
  problem: string;
  busy: boolean;
  onSubmit: (form: AnnouncementForm) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const form = useRef<HTMLFormElement | null>(null);
  const [values, setValues] = useState<AnnouncementForm>(formOf);
  const editing = target?.mode === "edit" ? target.announcement : null;
  const live = editing?.status === "live";
  const validation = useFormValidation(
    values,
    announcementRules(values, recipients, limits, Boolean(live)),
  );
  const { reset } = validation;

  useEffect(() => {
    if (!target) return;
    setValues(target.mode === "new" ? formOf() : formOf(target.announcement, target.mode === "again"));
    reset();
  }, [target, reset]);

  const set = <K extends keyof AnnouncementForm>(key: K, value: AnnouncementForm[K]) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (validation.validate()) onSubmit(values);
    else validation.focusFirstInvalid(form.current);
  };

  const reworded = editing
    ? values.title.trim() !== editing.title || values.body.trim() !== editing.body
    : false;
  const moment = (iso: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(Date.parse(iso));
  const action = editing ? "common.save" : values.later ? "announcements.schedule" : "announcements.publish";
  const previewAt = live
    ? editing.starts_at
    : values.later && values.startsAt
      ? values.startsAt
      : new Date().toISOString();

  return (
    <Modal
      open={target !== null}
      size="lg"
      icon={<Megaphone />}
      title={t(editing ? "announcements.edit_title" : "announcements.write")}
      onClose={onClose}
      onSubmitShortcut={() => form.current?.requestSubmit()}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={busy}>
            {t(action)}
          </Button>
        </>
      }
    >
      <form ref={form} id={FORM_ID} className="space-y-5" noValidate onSubmit={submit}>
        {problem ? (
          <Callout tone="warning" role="alert">
            {problem}
          </Callout>
        ) : null}

        <div className="space-y-3">
          <div className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <FormField label={t("announcements.title")} optional error={validation.error("title")}>
              <TextInput
                value={values.title}
                disabled={busy}
                autoComplete="off"
                placeholder={t("announcements.title_placeholder")}
                {...validation.bind("title")}
                onChange={(event) => set("title", event.target.value)}
              />
            </FormField>
            <label
              className="flex h-9 items-center gap-2 text-sm text-sn-label sm:mt-7"
              title={t("announcements.important_hint")}
            >
              <Checkbox
                checked={values.important}
                disabled={busy}
                onCheckedChange={(on) => set("important", on)}
              />
              {t("announcements.important")}
            </label>
          </div>
          <FormField
            label={t("announcements.body")}
            required
            error={validation.error("body")}
            valueLength={countChars(values.body)}
            maxLength={limits.body}
          >
            <Textarea
              value={values.body}
              rows={3}
              disabled={busy}
              className="field-sizing-content !min-h-20 max-h-64 !resize-none"
              placeholder={t("announcements.body_placeholder")}
              {...validation.bind("body")}
              onChange={(event) => set("body", event.target.value)}
            />
          </FormField>
          <div className="space-y-1.5">
            <p className="text-xs leading-5 text-sn-label3">{t("announcements.preview")}</p>
            <NoticePreview
              notice={{
                title: values.title.trim() || undefined,
                text: values.body.trim() || t("announcements.preview_empty"),
                at: previewAt,
                important: values.important,
              }}
            />
          </div>
        </div>

        <div className="space-y-3">
          <FormField label={t("announcements.to")} reserveMeta={false}>
            <ChoiceCards
              value={values.audience}
              disabled={busy}
              onChange={(audience) => set("audience", audience)}
              options={[
                {
                  value: "everyone",
                  label: t("announcements.audience.everyone"),
                  description: t("announcements.audience_hint.everyone"),
                  icon: <UsersRound />,
                },
                {
                  value: "accounts",
                  label: t("announcements.audience.accounts"),
                  description: t("announcements.audience_hint.accounts"),
                  icon: <UserRound />,
                },
                {
                  value: "keys",
                  label: t("announcements.audience.keys"),
                  description: t("announcements.audience_hint.keys"),
                  icon: <KeyRound />,
                },
                {
                  value: "selected",
                  label: t("announcements.audience.selected"),
                  description: t("announcements.audience_hint.selected"),
                  icon: <ListChecks />,
                },
              ]}
            />
          </FormField>
          {values.audience !== "selected" ? null : recipientsError ? (
            <Callout
              tone="danger"
              role="alert"
              actions={
                <Button size="sm" onClick={onRetryRecipients}>
                  {t("common.retry")}
                </Button>
              }
            >
              {recipientsError}
            </Callout>
          ) : recipients ? (
            <RecipientFields
              recipients={recipients}
              accountIds={values.accountIds}
              keyIds={values.keyIds}
              onAccountsChange={(ids) => set("accountIds", ids)}
              onKeysChange={(ids) => set("keyIds", ids)}
              accountsError={validation.error("accountIds")}
              keysError={validation.error("keyIds")}
              disabled={busy}
            />
          ) : (
            <Skeleton className="block h-16 w-full" rounded="lg" />
          )}
        </div>

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <FormField label={t("announcements.start")} reserveMeta={false}>
              {live ? (
                <p className="flex h-9 items-center text-sm text-sn-label2">
                  {t("announcements.live_since", { time: moment(editing.starts_at) })}
                </p>
              ) : (
                <SegmentedControl
                  className="w-full"
                  ariaLabel={t("announcements.start")}
                  value={values.later ? "later" : "now"}
                  disabled={busy}
                  onChange={(when) => set("later", when === "later")}
                  options={[
                    { value: "now", label: t("announcements.now") },
                    { value: "later", label: t("announcements.later") },
                  ]}
                />
              )}
            </FormField>
            {values.later && !live ? (
              <FormField error={validation.error("startsAt")}>
                <DateTimePicker
                  aria-label={t("announcements.start_at")}
                  value={values.startsAt}
                  disabled={busy}
                  locale={i18n.language}
                  onChange={(value) => {
                    set("startsAt", value);
                    validation.touch("startsAt");
                  }}
                />
              </FormField>
            ) : null}
          </div>
          <div className="space-y-2">
            <FormField label={t("announcements.end")} reserveMeta={false}>
              <SegmentedControl
                className="w-full"
                ariaLabel={t("announcements.end")}
                value={values.ends ? "timed" : "manual"}
                disabled={busy}
                onChange={(how) => set("ends", how === "timed")}
                options={[
                  { value: "manual", label: t("announcements.until_withdrawn") },
                  { value: "timed", label: t("announcements.until_time") },
                ]}
              />
            </FormField>
            {values.ends ? (
              <FormField error={validation.error("endsAt")}>
                <DateTimePicker
                  aria-label={t("announcements.end_at")}
                  value={values.endsAt}
                  disabled={busy}
                  locale={i18n.language}
                  onChange={(value) => {
                    set("endsAt", value);
                    validation.touch("endsAt");
                  }}
                />
              </FormField>
            ) : null}
          </div>
        </div>

        {live && reworded ? (
          <label className="flex items-center gap-2 text-sm text-sn-label2">
            <Checkbox
              checked={values.quiet}
              disabled={busy}
              onCheckedChange={(on) => set("quiet", on)}
            />
            {t("announcements.quiet")}
          </label>
        ) : null}
      </form>
    </Modal>
  );
}
