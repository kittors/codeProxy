import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { InviteRulebook, InviteTemplate, InviteTerms } from "@code-proxy/api-client";
import { Button, Callout, FormField, Modal, Select, TextInput } from "@code-proxy/ui";
import { Plus, Trash2 } from "@code-proxy/ui/icons";
import { gift } from "@features/portal-desk/shell/gift";
import { givenUsd, inviteSentences, templateName } from "@features/invite-rules";
import { describeFailure } from "./failures";
import {
  draftParams,
  draftRule,
  fieldName,
  nextDraft,
  numbersOf,
  PARTIES,
  readDrafts,
  rewardName,
  textOf,
  triggerName,
  type RuleDraft,
  type RuleNumber,
} from "./ruleForm";

const FORM_ID = "registration-rule-form";
const MAX_PEOPLE = 1_000_000;
const MAX_USD = 100_000;

export interface RuleTarget {
  /** 改这一套，还是照着它另存一套。 */
  mode: "edit" | "copy";
  template: InviteTemplate;
}

interface Draft {
  name: string;
  rules: RuleDraft[];
  people: string;
  usd: string;
}

const EMPTY: Draft = { name: "", rules: [], people: "", usd: "" };
const capText = (value: number) => (value > 0 ? String(value) : "");
const capOf = (text: string) => (text.trim() === "" ? 0 : Number(text.trim().replace(/^\$/, "")));

/**
 * 高级编辑：一条规则就是「给谁、什么时候、得到什么」，都从后端的清单里选，旁边要填的数也照清单画。
 * 这里攒着一起存，不像外面改一个存一个：规则写到一半就生效，这会儿注册的人会拿到半份奖励。
 */
export function RuleModal({
  target,
  book,
  onClose,
  onSave,
}: {
  target: RuleTarget | null;
  book: InviteRulebook | null;
  onClose: () => void;
  onSave: (target: RuleTarget, name: string, terms: InviteTerms) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const keys = useRef(0);
  /** 关着的时候留着最后一次的样子，退场时不会先变空。 */
  const shown = useRef<RuleTarget | null>(null);
  if (target) shown.current = target;
  const current = shown.current;

  useEffect(() => {
    if (!target) return;
    const { template, mode } = target;
    const name = templateName(t, template);
    setDraft({
      name: mode === "copy" ? t("registration.rules.copy_name", { name }) : template.name,
      rules: template.terms.rules.map((rule) => draftRule(rule, (keys.current += 1))),
      people: capText(template.terms.max_people),
      usd: capText(template.terms.max_usd),
    });
    setWrong({});
    setFailure("");
    // 只在打开时照着它填一次，填到一半时换语言、列表刷新都不该冲掉。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (!book || !current) return null;

  const edit = (change: Partial<Draft>) => {
    setDraft((now) => ({ ...now, ...change }));
    setWrong({});
    setFailure("");
  };
  const editRule = (key: number, change: Partial<RuleDraft>) =>
    edit({ rules: draft.rules.map((rule) => (rule.key === key ? { ...rule, ...change } : rule)) });
  const add = () =>
    edit({ rules: [...draft.rules, nextDraft(book, draft.rules, (keys.current += 1))] });

  /** 内置的名字跟着语言走，不在这里改；自己建的才有名字可改。 */
  const named = current.mode === "copy" || !current.template.builtin;
  const capped = draft.rules.some((rule) => rule.to === "inviter");
  const { rules, errors } = readDrafts(t, book, draft.rules);
  const people = capOf(draft.people);
  const usd = capOf(draft.usd);
  const terms: InviteTerms = {
    rules,
    max_people: Number.isFinite(people) ? people : 0,
    max_usd: Number.isFinite(usd) ? usd : 0,
  };

  const submit = async () => {
    const problems = { ...errors };
    if (named && !draft.name.trim()) problems.name = t("registration.error.name");
    if (!(Number.isInteger(people) && people >= 0 && people <= MAX_PEOPLE))
      problems.max_people = t("registration.error.max_people");
    if (!(usd >= 0 && usd <= MAX_USD)) problems.max_usd = t("registration.error.max_usd");
    setWrong(problems);
    if (saving || Object.keys(problems).length) return;
    setSaving(true);
    setFailure("");
    try {
      await onSave(current, draft.name.trim(), terms);
      onClose();
    } catch (error) {
      const reason = describeFailure(t, error);
      if (reason.field) setWrong({ [reason.field]: reason.message });
      else setFailure(reason.message);
    } finally {
      setSaving(false);
    }
  };

  /** 和哪一格都对不上的（规则太多、存得太多），写在最上面。 */
  const general = failure || wrong.rules || wrong.templates;
  const optionsOf = (
    kinds: InviteRulebook["triggers"],
    nameOf: typeof triggerName,
    chosen: string,
  ) => [
    ...kinds.map((kind) => ({
      value: kind.id,
      label: kind.ready
        ? nameOf(t, kind.id)
        : t(
            kind.needs === "payments"
              ? "registration.rules.option_payments"
              : "registration.rules.option_other",
            { name: nameOf(t, kind.id) },
          ),
    })),
    // 清单里没有的也要看得到，不然下拉框是空的。
    ...(chosen && !kinds.some((kind) => kind.id === chosen)
      ? [{ value: chosen, label: nameOf(t, chosen) }]
      : []),
  ];

  return (
    <Modal
      open={target !== null}
      size="lg"
      title={t(
        current.mode === "copy" ? "registration.rules.copy_title" : "registration.rules.edit_title",
        { name: templateName(t, current.template) },
      )}
      description={t("registration.rules.edit_desc")}
      onClose={onClose}
      onSubmitShortcut={() => void submit()}
      // 放在底栏里：规则再多，滚到哪都看得到改成了什么样。
      footerClassName="sm:items-end"
      footerStart={
        <div className="leading-5" data-testid="rule-preview">
          <p>{t("registration.rules.preview")}</p>
          {inviteSentences(t, terms, "inviter").map((line, index) => (
            <p key={index} className="text-sm text-sn-label">
              {line}
            </p>
          ))}
          <p className="mt-1">
            {t("registration.rules.cost")}{" "}
            <span className="font-medium text-sn-label tabular-nums">{gift(givenUsd(terms))}</span>
          </p>
        </div>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={saving}>
            {t(current.mode === "copy" ? "registration.rules.save_and_use" : "common.save")}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {general ? (
          <Callout tone="danger" role="alert">
            {general}
          </Callout>
        ) : null}
        {named ? (
          <FormField label={t("registration.rules.name")} error={wrong.name}>
            <TextInput
              value={draft.name}
              maxLength={60}
              disabled={saving}
              onChange={(event) => edit({ name: event.target.value })}
            />
          </FormField>
        ) : null}

        {draft.rules.length ? (
          <ul className="space-y-2">
            {draft.rules.map((rule, index) => {
              const numbers = numbersOf(book, draftParams(rule), index);
              const fields = (part: RuleNumber["part"]) =>
                numbers
                  .filter((number) => number.part === part)
                  .map((number) => (
                    <FormField
                      key={number.path}
                      label={fieldName(t, number)}
                      error={wrong[number.path]}
                    >
                      <TextInput
                        value={textOf(rule, number)}
                        inputMode="decimal"
                        disabled={saving}
                        startAdornment={
                          number.field.kind === "usd" ? (
                            <span className="text-sm text-sn-label3">$</span>
                          ) : undefined
                        }
                        onChange={(event) =>
                          editRule(rule.key, {
                            texts: { ...rule.texts, [number.slot]: event.target.value },
                          })
                        }
                      />
                    </FormField>
                  ));
              return (
                <li key={rule.key} className="relative rounded-xl bg-sn-subtle p-4">
                  <div className="grid gap-x-3 gap-y-3 pr-9 sm:grid-cols-3">
                    <FormField label={t("registration.rules.who")}>
                      <Select
                        value={rule.to}
                        disabled={saving}
                        options={PARTIES.map((value) => ({
                          value,
                          label: t(`registration.rules.${value}`),
                        }))}
                        onChange={(to) => editRule(rule.key, { to: to as RuleDraft["to"] })}
                      />
                    </FormField>
                    <div className="min-w-0 space-y-3">
                      <FormField
                        label={t("registration.rules.when")}
                        error={wrong[`rules[${index}].when`]}
                      >
                        <Select
                          value={rule.when}
                          disabled={saving}
                          options={optionsOf(book.triggers, triggerName, rule.when)}
                          onChange={(when) => editRule(rule.key, { when })}
                        />
                      </FormField>
                      {fields("when_params")}
                    </div>
                    <div className="min-w-0 space-y-3">
                      <FormField
                        label={t("registration.rules.what")}
                        error={wrong[`rules[${index}].give`]}
                      >
                        <Select
                          value={rule.give}
                          disabled={saving}
                          options={optionsOf(book.rewards, rewardName, rule.give)}
                          onChange={(give) => editRule(rule.key, { give })}
                        />
                      </FormField>
                      {fields("give_params")}
                    </div>
                  </div>
                  <div className="absolute top-2 right-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      aria-label={t("registration.rules.remove", { index: index + 1 })}
                      onClick={() =>
                        edit({ rules: draft.rules.filter((item) => item.key !== rule.key) })
                      }
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl bg-sn-subtle px-4 py-3 text-sm leading-5 text-sn-label2">
            {t("registration.rules.empty")}
          </p>
        )}
        <Button variant="ghost" size="sm" className="-ml-3" disabled={saving} onClick={add}>
          <Plus size={16} aria-hidden="true" />
          {t("registration.rules.add")}
        </Button>

        {/* 上限管的是邀请人，一条都不给邀请人时没有意义。 */}
        {capped ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("registration.rules.cap_people")} error={wrong.max_people}>
              <TextInput
                value={draft.people}
                inputMode="numeric"
                placeholder={t("registration.rules.cap_none")}
                disabled={saving}
                onChange={(event) => edit({ people: event.target.value })}
              />
            </FormField>
            <FormField label={t("registration.rules.cap_usd")} error={wrong.max_usd}>
              <TextInput
                value={draft.usd}
                inputMode="decimal"
                placeholder={t("registration.rules.cap_none")}
                disabled={saving}
                startAdornment={<span className="text-sm text-sn-label3">$</span>}
                onChange={(event) => edit({ usd: event.target.value })}
              />
            </FormField>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
