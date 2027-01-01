import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { InviteTerms } from "@code-proxy/api-client";
import { Copy } from "@code-proxy/ui/icons";
import { inviteSentences } from "@features/invite-rules";
import { Swap } from "@features/portal-desk/shell/Swap";
import "@features/portal-desk/styles/tokens.css";
import "@features/portal-desk/styles/ticket.css";
import "./invite-preview.css";

const SAMPLE_CODE = "PX4K-7M2D";
/** 这串码大约有几个字宽，字号按它算（见 ticket.css 里的 --w）。 */
const SAMPLE_WIDTH = { "--w": "7.1" } as CSSProperties;

/** 用户在门户「邀请」那一页看到的：同一张邀请券、同样几句话，跟着规则变。关着的时候没有这一页，券没有颜色。 */
export function InvitePreview({ on, terms }: { on: boolean; terms: InviteTerms }) {
  const { t } = useTranslation();
  const lines = inviteSentences(t, terms, "inviter");
  return (
    <div
      className="dk-tokens rg-invite"
      data-on={on || undefined}
      data-testid="invite-preview"
      inert
    >
      <div className="dk-ticket" data-state={on ? "on" : "off"} style={SAMPLE_WIDTH}>
        <div className="dk-ticket-paper">
          <div className="dk-ticket-body">
            <span className="dk-ticket-label">{t("portal_desk.invites.code")}</span>
            <span className="dk-ticket-code" translate="no">
              {SAMPLE_CODE}
            </span>
          </div>
          <div className="dk-ticket-stub">
            <span className="dk-ticket-dot" aria-hidden="true">
              <Copy size={16} />
            </span>
            {t("portal_desk.invites.copy")}
          </div>
        </div>
      </div>
      <ul className="rg-invite-lines">
        {lines.map((line, index) => (
          <li key={index}>
            <Swap id={line}>{line}</Swap>
          </li>
        ))}
      </ul>
    </div>
  );
}
