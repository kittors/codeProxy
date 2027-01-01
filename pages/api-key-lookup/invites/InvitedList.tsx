import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { formatInteger } from "@code-proxy/domain";
import type { InvitedPerson, PortalInvites } from "@code-proxy/api-client";
import { Button, NumberFlow } from "@code-proxy/ui";
import { ChevronLeft, ChevronRight } from "@code-proxy/ui/icons";
import { DeskAvatar, gift, prefersReducedMotion } from "@features/portal-desk";
import { joinedDay, rewardLine } from "./rewardLine";
import { PAGE_SIZE } from "./useInvites";
// 翻页条和请求记录用同一套。
import "@features/portal-desk/styles/ledger.css";

function Sum({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div data-sum={id}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Person({ person, index, now }: { person: InvitedPerson; index: number; now: number }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  return (
    <li style={{ "--i": index } as CSSProperties}>
      <span className="dk-inv-who">
        <DeskAvatar id={person.id} size="lg" />
        <span title={person.email}>{person.email}</span>
      </span>
      <time dateTime={person.joined_at} title={new Date(person.joined_at).toLocaleString(language)}>
        {t("portal_desk.invites.joined", { when: joinedDay(person.joined_at, now, language) })}
      </time>
      <span className="dk-inv-rewards">
        {person.rewards.map((reward) => {
          const line = rewardLine(t, reward);
          return (
            <span
              key={reward.id}
              className="dk-inv-reward"
              data-tone={line.tone}
              data-bar={line.done === undefined ? undefined : ""}
            >
              {line.text}
              {line.done === undefined ? null : (
                <i aria-hidden="true">
                  <b style={{ width: `${line.done * 100}%` }} />
                </i>
              )}
            </span>
          );
        })}
      </span>
    </li>
  );
}

/** 翻页后名单长短变了：高度滑过去，不是一下子跳开。 */
function useSmoothHeight(page: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const last = useRef({ page, height: 0 });
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const height = node.offsetHeight;
    const from = last.current;
    last.current = { page, height };
    if (from.page === page || from.height === 0 || from.height === height || prefersReducedMotion())
      return;
    node.animate([{ height: `${from.height}px` }, { height: `${height}px` }], {
      duration: 420,
      easing: "cubic-bezier(0.32, 0.72, 0, 1)",
    });
  });
  return ref;
}

/**
 * 邀请到的人：上面两三个数，下面一人一行，走到哪一步写在右边。钱的那两个数是 0 时不出现：
 * 规则里没有给邀请人的奖励，或者还没等到，写一个「$0」只会让人失落。
 */
export function InvitedList({
  data,
  page,
  turning,
  turnFailed,
  onTurn,
}: {
  data: PortalInvites;
  page: number;
  turning: number | null;
  turnFailed: boolean;
  onTurn: (page: number) => void;
}) {
  const { t } = useTranslation();
  const { summary, people, total } = data;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const body = useSmoothHeight(page);
  // 往后翻从右边进来，往前翻从左边，旧的那页同时退出去；第一次出现和后台更新都不动。
  const last = useRef(people);
  const [turned, setTurned] = useState<{ page: number; way?: 1 | -1; leaving?: InvitedPerson[] }>({
    page,
  });
  if (turned.page !== page) {
    setTurned({
      page,
      way: page > turned.page ? 1 : -1,
      leaving: prefersReducedMotion() ? undefined : last.current,
    });
  }
  useEffect(() => {
    last.current = people;
  });
  const now = Date.now();
  return (
    <section
      className="dk-card dk-inv-card"
      aria-label={t("portal_desk.invites.list")}
      data-testid="invited-list"
    >
      <dl className="dk-inv-sums">
        <Sum id="people" label={t("portal_desk.invites.people")}>
          <NumberFlow value={summary.people} format={formatInteger} />
          <small>{t("portal_desk.invites.people_unit", { count: summary.people })}</small>
        </Sum>
        {summary.earned_usd > 0 ? (
          <Sum id="earned" label={t("portal_desk.invites.earned")}>
            <NumberFlow value={summary.earned_usd} format={gift} />
          </Sum>
        ) : null}
        {summary.pending_usd > 0 ? (
          <Sum id="pending" label={t("portal_desk.invites.pending")}>
            <NumberFlow value={summary.pending_usd} format={gift} />
          </Sum>
        ) : null}
      </dl>
      <div ref={body} className="dk-inv-body">
        {turned.leaving ? (
          <ul
            key={`gone-${page}`}
            className="dk-inv-people"
            data-leaving={turned.way}
            aria-hidden="true"
            inert
            onAnimationEnd={() => setTurned(({ page: at, way }) => ({ page: at, way }))}
          >
            {turned.leaving.map((person, index) => (
              <Person key={person.id} person={person} index={index} now={now} />
            ))}
          </ul>
        ) : null}
        <ul key={page} className="dk-inv-people" aria-busy={turning !== null} data-way={turned.way}>
          {people.map((person, index) => (
            <Person key={person.id} person={person} index={index} now={now} />
          ))}
        </ul>
      </div>
      {pages > 1 ? (
        <footer className="dk-pager">
          {turnFailed ? (
            <p role="alert" className="dk-inv-failed">
              {t("portal_desk.invites.turn_failed")}
            </p>
          ) : (
            <p>
              {t("portal_desk.pager", {
                from: formatInteger((page - 1) * PAGE_SIZE + 1),
                to: formatInteger(Math.min(total, page * PAGE_SIZE)),
                total: formatInteger(total),
              })}
            </p>
          )}
          <div className="dk-pager-go">
            <Button
              size="sm"
              disabled={page <= 1 || turning !== null}
              onClick={() => onTurn(page - 1)}
            >
              <ChevronLeft size={16} />
              {t("portal_desk.prev_page")}
            </Button>
            <span>
              {t("portal_desk.page_of", { page: formatInteger(page), pages: formatInteger(pages) })}
            </span>
            <Button
              size="sm"
              disabled={page >= pages || turning !== null}
              onClick={() => onTurn(page + 1)}
            >
              {t("portal_desk.next_page")}
              <ChevronRight size={16} />
            </Button>
          </div>
        </footer>
      ) : null}
    </section>
  );
}
