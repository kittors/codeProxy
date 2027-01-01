import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { InviteRulebook, InviteTemplate } from "@code-proxy/api-client";
import { Button, cn, DropdownMenu, HUE_SOLID, HUE_TILE, Tag, type Hue } from "@code-proxy/ui";
import {
  Check,
  ClipboardList,
  Ellipsis,
  Flame,
  Pencil,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "@code-proxy/ui/icons";
import { inviteSentences, templateName } from "@features/invite-rules";
import { missingNeeds } from "./ruleForm";

/** 内置的几套各有一个图标，一眼分得开；自己建的共用一个。 */
const LOOK: Record<string, { icon: ReactNode; hue: Hue }> = {
  spend_first: { icon: <Flame size={16} />, hue: "orange" },
  both: { icon: <Users size={16} />, hue: "blue" },
  newcomer: { icon: <UserPlus size={16} />, hue: "emerald" },
  paid: { icon: <Wallet size={16} />, hue: "violet" },
  record: { icon: <ClipboardList size={16} />, hue: "sky" },
};
const OWN = { icon: <SlidersHorizontal size={16} />, hue: "pink" } as const;
const RECOMMENDED = "spend_first";

/** 几套规则各一张卡片：名字，加上和门户里同一个说法的那几句。点一下就换上，方向键也能换。 */
export function RuleCards({
  book,
  selected,
  disabled,
  onChoose,
  onEdit,
  onRemove,
}: {
  book: InviteRulebook;
  selected: string;
  disabled: boolean;
  onChoose: (id: string) => void;
  onEdit: (template: InviteTemplate) => void;
  onRemove: (template: InviteTemplate) => void;
}) {
  const { t } = useTranslation();
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const { templates } = book;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    const backward = event.key === "ArrowUp" || event.key === "ArrowLeft";
    if (
      (!forward && !backward) ||
      disabled ||
      !(event.target instanceof HTMLElement) ||
      event.target.role !== "radio"
    )
      return;
    event.preventDefault();
    const index = templates.findIndex((item) => item.id === selected);
    const next = templates[(index + (forward ? 1 : -1) + templates.length) % templates.length];
    if (!next) return;
    onChoose(next.id);
    buttons.current[next.id]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("registration.rules.title")}
      className="grid gap-2 sm:grid-cols-2"
      onKeyDown={onKeyDown}
    >
      {templates.map((template) => {
        const active = template.id === selected;
        const name = templateName(t, template);
        const look = LOOK[template.id] ?? OWN;
        const needs = missingNeeds(book, template.terms.rules);
        const own = !template.builtin && !disabled;
        return (
          <div key={template.id} className="relative grid">
            <button
              ref={(node) => {
                buttons.current[template.id] = node;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              disabled={disabled}
              onClick={() => onChoose(template.id)}
              className={cn(
                "flex min-w-0 items-start gap-3 rounded-xl border bg-sn-raised p-4 text-left transition-[background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none",
                active
                  ? "border-sn-accent shadow-[0_0_0_1px_var(--sn-accent)]"
                  : "border-sn-line enabled:hover:bg-sn-hover",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-150 motion-reduce:transition-none",
                  active ? "bg-sn-accent text-sn-on-primary" : "bg-sn-subtle text-sn-label2",
                  active ? HUE_SOLID[look.hue] : HUE_TILE[look.hue],
                )}
              >
                {look.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1",
                    own ? "pr-14" : "pr-6",
                  )}
                >
                  <span className="min-w-0 text-sm leading-5 font-medium break-words text-sn-label">
                    {name}
                  </span>
                  {template.id === RECOMMENDED ? (
                    <Tag tone="ok">{t("registration.rules.recommended")}</Tag>
                  ) : null}
                  {needs.map((need) => (
                    <Tag key={need} tone="warn">
                      {t(
                        need === "payments"
                          ? "registration.rules.needs_payments"
                          : "registration.rules.needs_other",
                      )}
                    </Tag>
                  ))}
                  {template.modified ? <Tag>{t("registration.rules.changed")}</Tag> : null}
                </span>
                {inviteSentences(t, template.terms, "operator").map((line) => (
                  <span
                    key={line}
                    className="mt-1 block text-xs leading-5 text-pretty text-sn-label3"
                  >
                    {line}
                  </span>
                ))}
              </span>
            </button>
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-4 right-4 grid size-5 place-items-center rounded-full bg-sn-accent text-sn-on-primary transition-[opacity,scale] duration-150 motion-reduce:transition-none",
                active ? "opacity-100" : "scale-75 opacity-0",
              )}
            >
              <Check size={12} />
            </span>
            {own ? (
              <div className="absolute top-3 right-10">
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t("registration.rules.more", { name })}
                      tooltip={false}
                    >
                      <Ellipsis size={16} aria-hidden="true" />
                    </Button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content align="end">
                      <DropdownMenu.Item onSelect={() => onEdit(template)}>
                        <Pencil size={16} aria-hidden="true" />
                        {t("registration.rules.rename")}
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        tone={active ? "default" : "danger"}
                        disabled={active}
                        onSelect={() => onRemove(template)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        {t(active ? "registration.rules.delete_blocked" : "common.delete")}
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
