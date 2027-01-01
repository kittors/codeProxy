import { useImperativeHandle, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import type { PortalInvites } from "@code-proxy/api-client";
import { Button, EmptyState } from "@code-proxy/ui";
import { inviteSentences, inviteeTerms } from "@features/invite-rules";
import { InvitedList } from "./InvitedList";
import { InviteLink } from "./InviteLink";
import { InviteTicket } from "./InviteTicket";
import { useInvites } from "./useInvites";
import "./invites.css";

export interface InvitesHandle {
  /** 不出声地重读一遍，返回读成没有。 */
  refresh: () => Promise<boolean>;
}

/** 券旁边的话：邀请一个人会怎样。停用、不限额时说的是实话，不说空头的「你得 $5」。 */
function Terms({ data }: { data: PortalInvites }) {
  const { t } = useTranslation();
  if (!data.enabled) {
    return (
      <div className="dk-inv-terms">
        <p>{t("portal_desk.invites.off_title")}</p>
        <small>{t("portal_desk.invites.off_hint")}</small>
      </div>
    );
  }
  const gains = data.terms.rules.some((rule) => rule.to === "inviter");
  // 自己的账号不限额时，给邀请人的那几条落不到他身上，只讲给朋友的。
  const lines = inviteSentences(
    t,
    gains && !data.reward_applies ? inviteeTerms(data.terms) : data.terms,
    "inviter",
  );
  return (
    <div className="dk-inv-terms" data-many={lines.length > 3 ? "" : undefined}>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {gains ? (
        <small>
          {t(data.reward_applies ? "portal_desk.invites.auto" : "portal_desk.invites.no_cap")}
        </small>
      ) : null}
    </div>
  );
}

/**
 * 邀请：每个用户都有自己的码，把码或链接发给朋友就行，奖励自己到账，没有别的步骤。
 * 一直挂着、只在当前标签时显示，和充值、脱敏一样：离开再回来，翻到的那一页还在。
 */
export function InvitesTab({
  active,
  pending,
  ref,
}: {
  active: boolean;
  /** 正在换账号：新账号开没开邀请还不知道，先别去问。 */
  pending: boolean;
  ref?: Ref<InvitesHandle>;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  if (active && !opened) setOpened(true);
  const { data, page, turning, turnFailed, failure, refresh, retry, go } = useInvites(
    active && !pending,
  );
  useImperativeHandle(ref, () => ({ refresh }), [refresh]);
  if (!opened) return null;

  if (failure === "closed") {
    return (
      <div hidden={!active}>
        <EmptyState
          fill
          scene="off"
          title={t("portal_desk.invites.closed")}
          description={t("portal_desk.invites.closed_hint")}
        />
      </div>
    );
  }
  if (failure === "failed") {
    return (
      <div hidden={!active}>
        <EmptyState
          fill
          scene="error"
          title={t("portal_desk.invites.failed")}
          description={t("portal_desk.invites.failed_hint")}
          action={
            <Button size="sm" onClick={retry}>
              {t("common.retry")}
            </Button>
          }
        />
      </div>
    );
  }
  return (
    <div hidden={!active}>
      <section
        className="dk-inv"
        aria-label={t("portal_desk.invites.title")}
        aria-busy={data === null}
        data-testid="portal-invites"
      >
        <header className="dk-head dk-inv-head">
          <h3 className="dk-title">{t("portal_desk.invites.title")}</h3>
          {data?.enabled === false ? null : <p>{t("portal_desk.invites.hint")}</p>}
        </header>
        <div className="dk-inv-hero">
          <InviteTicket code={data ? data.code : null} enabled={data?.enabled ?? true} />
          {data ? (
            <div className="dk-inv-side">
              <Terms data={data} />
              {data.enabled ? <InviteLink tenant={data.tenant_slug} code={data.code} /> : null}
            </div>
          ) : (
            <div className="dk-inv-side" data-wait="" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          )}
        </div>
        {data && data.summary.people > 0 ? (
          <InvitedList
            data={data}
            page={page}
            turning={turning}
            turnFailed={turnFailed}
            onTurn={go}
          />
        ) : data?.enabled ? (
          <div className="dk-inv-none">
            <EmptyState
              scene="people"
              title={t("portal_desk.invites.empty")}
              description={t("portal_desk.invites.empty_hint")}
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}
