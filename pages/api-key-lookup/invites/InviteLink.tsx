import { useTranslation } from "react-i18next";
import { Button } from "@code-proxy/ui";
import { Check, Copy, Share2 } from "@code-proxy/ui/icons";
import { useIsPhone } from "@features/portal-desk";
import { tenantPortalUrl } from "@features/portal-links";
import { CopyWord } from "./CopyWord";
import { useCopied } from "./useCopied";

/** 邀请链接：朋友点开就是注册，码已经填好。手机上再给一颗系统分享，直接发到聊天里。 */
export function InviteLink({ tenant, code }: { tenant: string; code: string }) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const url = tenantPortalUrl(tenant, code);
  const { copied, copy } = useCopied(url);
  const label = t("portal_desk.invites.link");
  // 系统分享要 HTTPS，很多部署是 IP 直连；没有就只留复制。
  const canShare = isPhone && typeof navigator.share === "function";
  return (
    <div className="dk-inv-send">
      {canShare ? (
        <Button
          variant="primary"
          onClick={() => {
            // 用户在系统面板里点了取消也会走到 catch，不算出错。
            navigator
              .share({ text: t("portal_desk.invites.share_text", { code }), url })
              .catch(() => undefined);
          }}
        >
          <Share2 size={16} />
          {t("portal_desk.invites.share")}
        </Button>
      ) : null}
      <button
        type="button"
        className="dk-value dk-inv-link"
        data-done={copied ? "" : undefined}
        aria-label={t("portal_desk.start.copy", { label, value: url })}
        title={url}
        onClick={copy}
      >
        <span className="dk-value-label">{label}</span>
        <code translate="no">{url.replace(/^https?:\/\//, "")}</code>
        <span className="dk-value-act">
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          <CopyWord copied={copied} idle={t("common.copy")} />
        </span>
      </button>
    </div>
  );
}
