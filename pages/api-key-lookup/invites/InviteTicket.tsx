import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy } from "@code-proxy/ui/icons";
import "@features/portal-desk/styles/ticket.css";
import { CopyWord } from "./CopyWord";
import { useCopied } from "./useCopied";

/** 一串大写字母和数字排出来大约多少个字宽。M、W 比别的宽出一截，拿平均数算会把最后一位挤出去。 */
const widthOf = (code: string): number =>
  [...code].reduce(
    (sum, letter) => sum + (/[MW]/i.test(letter) ? 1 : /[IJ1-]/i.test(letter) ? 0.62 : 0.78),
    0,
  );

/**
 * 邀请券：左边是码，右边（手机上是下边）是能撕的票根。整张都能点，点一下复制，票根沿着齿孔撕开一道口，
 * 写着「已复制」，过一会儿合回去。
 *
 * code 是 null 时是还没读到的样子：同一张券，灰着、没有字，读到了颜色自己漫上来，位置一点不动。
 * 被停用的码一直是灰的，不能点。
 */
export function InviteTicket({ code, enabled }: { code: string | null; enabled: boolean }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopied(code ?? "");
  const state = code === null ? "wait" : enabled ? "on" : "off";
  const face = (
    <>
      <span className="dk-ticket-body">
        <span className="dk-ticket-label">{t("portal_desk.invites.code")}</span>
        <span className="dk-ticket-code" translate="no">
          {code}
        </span>
      </span>
      <span className="dk-ticket-stub">
        {state === "off" ? (
          t("portal_desk.invites.off_stub")
        ) : (
          <>
            <span className="dk-ticket-dot" aria-hidden="true">
              {copied ? <Check size={20} /> : <Copy size={20} />}
            </span>
            <CopyWord copied={copied} idle={t("portal_desk.invites.copy")} />
          </>
        )}
      </span>
    </>
  );
  return (
    <div
      className="dk-ticket"
      data-state={state}
      data-done={copied ? "" : undefined}
      data-testid="invite-ticket"
      style={{ "--w": widthOf(code ?? "").toFixed(2) } as CSSProperties}
    >
      {state === "off" ? (
        <div className="dk-ticket-paper">{face}</div>
      ) : (
        <button
          type="button"
          className="dk-ticket-paper"
          disabled={state === "wait"}
          aria-label={
            code === null ? t("common.loading") : t("portal_desk.invites.copy_code", { code })
          }
          onClick={copy}
        >
          {face}
        </button>
      )}
    </div>
  );
}
