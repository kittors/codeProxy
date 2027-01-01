import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { InviteRulebook, InviteTemplate, InviteTerms } from "@code-proxy/api-client";
import { Button } from "@code-proxy/ui";
import { Reveal } from "@features/portal-desk/shell/Reveal";
import {
  fieldName,
  missingNeeds,
  numbersOf,
  rangeText,
  readNumber,
  triggerName,
  withNumber,
} from "./ruleForm";
import { CommitInput, LineNote } from "./SettingLine";

/**
 * 选中那一套用得到的几个数，一条规则一行，离开输入框就存。要填什么照后端的清单画。
 * 加规则、删规则、设上限在「高级编辑」里，平时用不到，只留一个文字按钮。
 */
export function RuleNumbers({
  book,
  template,
  disabled,
  risky,
  rewardApplies,
  errorOf,
  reject,
  clear,
  onSave,
  onEdit,
  onCopy,
  onReset,
}: {
  book: InviteRulebook;
  template: InviteTemplate;
  disabled: boolean;
  /** 没开邮箱验证：随便写个邮箱就能注册。 */
  risky: boolean;
  rewardApplies: boolean;
  errorOf: (field: string) => string | undefined;
  reject: (field: string, message: string) => void;
  clear: () => void;
  onSave: (terms: InviteTerms) => Promise<boolean>;
  onEdit: () => void;
  onCopy: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const needs = missingNeeds(book, template.terms.rules);
  const farm =
    risky && template.terms.rules.some((rule) => rule.to === "inviter" && rule.when === "signup");
  const nowhere = !rewardApplies && template.terms.rules.some((rule) => rule.to === "invitee");

  return (
    <div className="isolate rounded-xl bg-sn-subtle px-4 py-3">
      {/* 每一套各占一层：换的时候旧的收、新的展，下面的按钮平着走。 */}
      {book.templates.map((item) => (
        <Reveal key={item.id} open={item.id === template.id}>
          <Rows
            book={book}
            template={item}
            disabled={disabled}
            errorOf={errorOf}
            reject={reject}
            clear={clear}
            onSave={onSave}
          />
        </Reveal>
      ))}
      <Reveal open={needs.includes("payments")}>
        <LineNote tone="warn" to="/access/billing" action={t("registration.rules.go_payments")}>
          {t("registration.rules.wait_payments")}
        </LineNote>
      </Reveal>
      <Reveal open={needs.some((need) => need !== "payments")}>
        <LineNote tone="warn">{t("registration.rules.wait_other")}</LineNote>
      </Reveal>
      <Reveal open={farm}>
        <LineNote tone="warn" to="?tab=settings" action={t("registration.rules.farm_go")}>
          {t("registration.rules.farm")}
        </LineNote>
      </Reveal>
      <Reveal open={nowhere}>
        <LineNote tone="warn" to="?tab=settings" action={t("registration.rules.nowhere_go")}>
          {t("registration.rules.nowhere")}
        </LineNote>
      </Reveal>
      {disabled ? null : (
        <div className="-mx-3 mt-2 flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            {t("registration.rules.edit")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onCopy}>
            {t("registration.rules.copy")}
          </Button>
          {template.builtin && template.modified ? (
            <Button variant="ghost" size="sm" onClick={onReset}>
              {t("registration.rules.reset")}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Rows({
  book,
  template,
  disabled,
  errorOf,
  reject,
  clear,
  onSave,
}: {
  book: InviteRulebook;
  template: InviteTemplate;
  disabled: boolean;
  errorOf: (field: string) => string | undefined;
  reject: (field: string, message: string) => void;
  clear: () => void;
  onSave: (terms: InviteTerms) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const id = useId();
  const { rules } = template.terms;
  if (rules.length === 0)
    return (
      <p className="py-2 text-sm leading-5 text-sn-label2">{t("registration.rules.nothing")}</p>
    );
  return (
    <ul className="divide-y divide-sn-line">
      {rules.map((rule, index) => {
        const numbers = numbersOf(book, rule, index);
        const wrong = numbers.map((number) => errorOf(number.path)).find(Boolean);
        const when = triggerName(t, rule.when);
        return (
          // 规则没有编号，位置就是它的身份；这里只改数，不增不减。
          <li key={index} className="py-3 first:pt-1">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-sm leading-5 font-medium text-sn-label">
                  {t(`registration.rules.for_${rule.to}`)}
                </p>
                <p className="mt-0.5 text-xs leading-5 text-sn-label3">{when}</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {numbers.map((number) => (
                  <div key={number.path} className="w-32">
                    <label
                      htmlFor={`${id}-${number.path}`}
                      className="block text-xs leading-4 text-sn-label3"
                    >
                      <span className="sr-only">{`${t(`registration.rules.for_${rule.to}`)} ${when} `}</span>
                      {fieldName(t, number)}
                    </label>
                    <div className="mt-1">
                      <CommitInput
                        id={`${id}-${number.path}`}
                        value={String(rule[number.part][number.field.name] ?? number.field.default)}
                        prefix={number.field.kind === "usd" ? "$" : undefined}
                        numeric
                        disabled={disabled}
                        invalid={Boolean(errorOf(number.path))}
                        onEdit={clear}
                        onCommit={async (text) => {
                          const value = readNumber(number.field, text);
                          if (value === null) {
                            reject(number.path, rangeText(t, number.field));
                            return false;
                          }
                          return onSave(withNumber(template.terms, index, number, value));
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {wrong ? (
              <p role="alert" className="mt-2 text-right text-xs leading-5 text-sn-danger">
                {wrong}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
