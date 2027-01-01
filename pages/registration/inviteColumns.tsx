import type { TFunction } from "i18next";
import { Link } from "react-router-dom";
import type { InviteCode, InviteKind, InviteStatus } from "@code-proxy/api-client";
import {
  CopyButton,
  GridRowActions,
  gridRowActionsColumn,
  GridTwoLineCell,
  StatusTag,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { Ban, CircleCheck, Link2, Pencil, Trash2 } from "@code-proxy/ui/icons";
import { gift } from "@features/portal-desk/shell/gift";
import { givenUsd, inviteeTerms, inviteSentences } from "@features/invite-rules";
import { minuteOf, TIME_WIDTH, usd } from "./cells";

const TONE: Record<InviteStatus, StatusTagTone> = {
  active: "ok",
  disabled: "neutral",
  expired: "warn",
  used_up: "neutral",
};

interface Actions {
  canWrite: boolean;
  busy: boolean;
  onCopyLink: (code: string) => void;
  onEdit: (invite: InviteCode) => void;
  onToggle: (invite: InviteCode) => void;
  onRemove: (invite: InviteCode) => void;
}

type Column = DataGridColumn<InviteCode>;

/**
 * 后台发的码写送多少、什么时候到期；用户自己的码都按同一套规则、不限次也不过期，这几列都一样，
 * 换成写是谁的。
 */
export function inviteColumns(t: TFunction, kind: InviteKind, actions: Actions): Column[] {
  const code: Column = {
    id: "code",
    header: t("registration.invites.code"),
    pin: "start",
    width: 176,
    grow: 1,
    skeleton: "two-line",
    overflowTooltip: (item) => (item.note ? `${item.code} / ${item.note}` : item.code),
    cell: (item) => (
      <span className="flex min-w-0 items-center gap-1">
        <GridTwoLineCell
          className="min-w-0"
          primary={
            <span className="truncate font-mono font-medium text-sn-label">{item.code}</span>
          }
          secondary={
            item.note ? (
              <span className="truncate text-xs text-sn-label3">{item.note}</span>
            ) : undefined
          }
        />
        <CopyButton
          value={item.code}
          label={t("registration.invites.copy_code", { code: item.code })}
        />
      </span>
    ),
  };
  const owner: Column = {
    id: "owner",
    header: t("registration.invites.owner"),
    width: 220,
    minWidth: 160,
    grow: 1,
    skeleton: "two-line",
    overflowTooltip: (item) => item.owner?.username,
    cell: ({ owner: user }) => (
      <GridTwoLineCell
        primary={
          <span className="truncate text-sn-label">
            {user?.username || t("registration.invites.owner_deleted")}
          </span>
        }
        secondary={
          user && user.username && user.status !== "active" ? (
            <span className="truncate text-xs text-sn-label3">
              {t(
                user.status === "deleted"
                  ? "registration.invites.owner_deleted"
                  : "registration.invites.owner_disabled",
              )}
            </span>
          ) : undefined
        }
      />
    ),
  };
  const status: Column = {
    id: "status",
    header: t("registration.invites.status"),
    width: 108,
    skeleton: "pill",
    cell: (item) => (
      <StatusTag tone={TONE[item.status]}>
        {t(`registration.invites.status_${item.status}`)}
      </StatusTag>
    ),
  };
  const reward: Column = {
    id: "reward",
    header: t("registration.invites.reward"),
    align: "end",
    width: 128,
    minWidth: 112,
    skeleton: "number",
    // 格子里只写数；什么时候给、分几次给，悬停时用和注册页一样的话说。
    overflowTooltip: (item) => inviteSentences(t, item.terms, "invitee").join(" "),
    cell: (item) => <Worth t={t} terms={inviteeTerms(item.terms)} />,
  };
  const uses = (header: string, width: number, text: (item: InviteCode) => string): Column => ({
    id: "uses",
    header,
    headerHint: t("registration.invites.uses_hint"),
    align: "end",
    width,
    minWidth: 112,
    skeleton: "number",
    overflowTooltip: false,
    cell: (item) =>
      item.used_count > 0 ? (
        <Link
          to={`?tab=records&invite=${item.id}`}
          className="sn-link whitespace-nowrap tabular-nums"
          aria-label={t("registration.invites.see_users", {
            code: item.code,
            count: item.used_count,
          })}
        >
          {text(item)}
        </Link>
      ) : (
        <span className="whitespace-nowrap text-sn-label2 tabular-nums">{text(item)}</span>
      ),
  });
  const expires: Column = {
    id: "expires",
    header: t("registration.invites.expires"),
    width: TIME_WIDTH,
    cell: (item) =>
      item.expires_at ? (
        <span className="whitespace-nowrap text-sn-label2 tabular-nums">
          {minuteOf(item.expires_at)}
        </span>
      ) : (
        <span className="text-sn-label3">{t("registration.invites.never")}</span>
      ),
  };
  const created: Column = {
    id: "created",
    header: t("registration.invites.created"),
    width: TIME_WIDTH,
    skeleton: "two-line",
    cell: (item) => (
      <GridTwoLineCell
        primary={
          <span className="whitespace-nowrap text-sn-label2 tabular-nums">
            {minuteOf(item.created_at)}
          </span>
        }
        secondary={
          item.created_by ? (
            <span className="truncate text-xs text-sn-label3">{item.created_by}</span>
          ) : undefined
        }
      />
    ),
  };
  const { canWrite, busy } = actions;
  const issued = kind === "issued";
  const row: Column = {
    id: "actions",
    header: t("common.actions"),
    ...gridRowActionsColumn(canWrite ? (issued ? 4 : 3) : 1),
    cell: (item) => (
      <GridRowActions
        maxInline={4}
        actions={[
          {
            key: "link",
            label: t("registration.invites.copy_link"),
            icon: <Link2 size={16} />,
            onClick: () => actions.onCopyLink(item.code),
          },
          {
            key: "edit",
            label: t(issued ? "common.edit" : "registration.invites.edit_note"),
            icon: <Pencil size={16} />,
            visible: canWrite,
            onClick: () => actions.onEdit(item),
          },
          {
            key: "toggle",
            label: t(item.enabled ? "registration.invites.disable" : "registration.invites.enable"),
            icon: item.enabled ? <Ban size={16} /> : <CircleCheck size={16} />,
            visible: canWrite,
            disabled: busy,
            onClick: () => actions.onToggle(item),
          },
          {
            // 用户的码跟着人走，删了他就没有码了；后端也不收。
            key: "delete",
            label: t("common.delete"),
            icon: <Trash2 size={16} />,
            destructive: true,
            visible: canWrite && issued,
            disabled: busy,
            onClick: () => actions.onRemove(item),
          },
        ]}
      />
    ),
  };
  return issued
    ? [
        code,
        status,
        reward,
        uses(t("registration.invites.uses"), 128, (item) =>
          item.max_uses
            ? `${item.used_count} / ${item.max_uses}`
            : t("registration.invites.uses_unlimited", { used: item.used_count }),
        ),
        expires,
        created,
        row,
      ]
    : [
        code,
        owner,
        status,
        uses(t("registration.invites.invited"), 112, (item) => String(item.used_count)),
        created,
        row,
      ];
}

/** 一共给新用户多少；不是注册时一次给全的，下面写先到账多少。 */
function Worth({ t, terms }: { t: TFunction; terms: InviteCode["terms"] }) {
  if (!terms.rules.length)
    return <span className="text-sn-label3">{t("registration.invites.no_reward")}</span>;
  const total = givenUsd(terms);
  // 不是美元额度的奖励没有数可写，悬停看是什么。
  if (total === 0)
    return <span className="text-sn-label">{t("registration.invites.other_reward")}</span>;
  const atOnce = givenUsd({
    ...terms,
    rules: terms.rules.filter((rule) => rule.when === "signup"),
  });
  return (
    <GridTwoLineCell
      align="end"
      primary={
        <span className="font-mono font-medium text-sn-label tabular-nums">{usd(total)}</span>
      }
      secondary={
        atOnce < total ? (
          <span className="truncate text-xs text-sn-label3 tabular-nums">
            {t("registration.invites.at_once", { usd: gift(atOnce) })}
          </span>
        ) : undefined
      }
    />
  );
}
