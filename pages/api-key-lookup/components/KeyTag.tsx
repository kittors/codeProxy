import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { EndUserAPIKey } from "@code-proxy/api-client";
import { Button } from "@code-proxy/ui";
import { Pencil } from "@code-proxy/ui/icons";
import { RateTag } from "@features/access-policy";
import { formatQuotaUsdAmount } from "@features/period-spending";
import { paletteTint } from "@features/portal-desk";
import { useKeyFacts } from "../keys/useKeyFacts";
import type { PortalFigures } from "../portalGrants";
import { KeyMenu } from "./KeyMenu";
import { KeyQuota } from "./KeyQuota";
import { KeyStrap } from "./KeyStrap";
import { TagGuard, TagGuardBack } from "./TagGuard";
import "../styles/key-tag.css";

/**
 * 一把 Key 一张钥匙牌：彩色挂头上打个孔，穿一圈织带。用户是按「哪台电脑、哪个工具」认它的，所以名字
 * 最醒目，挂头的颜色也按 Key 固定，单独定过倍率的跟在名字后面；往下是花了多少和子额度。停用的整张褪色，盖一个「已停用」的戳。
 */
export function KeyTag({
  row,
  accessPolicy,
  manageable,
  limitable,
  figures,
  busy,
  deletable,
  onEdit,
  onRotate,
  onReset,
  onDelete,
}: {
  row: EndUserAPIKey;
  /** 后端支持访问策略：显示完整额度矩阵和按模型规则。 */
  accessPolicy: boolean;
  /** 能不能自己改、换、删；不能时整组按钮都不出现。 */
  manageable: boolean;
  /** 额度是不是自己定；不是时只能改名，也不能重置用量。 */
  limitable: boolean;
  /** 自己的哪几样数字给看。 */
  figures: PortalFigures;
  busy: boolean;
  /** 至少要留一把 Key。 */
  deletable: boolean;
  onEdit: () => void;
  onRotate: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const { expiry, created, resettable, noLimit, ownRate, chargedToday, chargedTotal } = useKeyFacts(row, accessPolicy);
  const showsToday = figures.today || figures.balance;

  return (
    <li
      className="dk-tag dk-branded"
      style={row.disabled ? undefined : paletteTint(row.id)}
      data-off={row.disabled ? "" : undefined}
      data-key-id={row.id}
      data-testid="portal-key-tag"
    >
      <KeyStrap />
      <span className="dk-tag-back" aria-hidden="true">
        <TagGuardBack uid={uid} />
      </span>
      <div className="dk-tag-card">
        <TagGuard uid={uid} id={row.id} text={row.key_masked || row.id} />
        <span className="dk-tag-hole" aria-hidden="true" />
        <div className="dk-tag-head">
          <div className="min-w-0">
            <div className="dk-tag-title">
              <p role="heading" aria-level={4} className="dk-tag-name" title={row.name}>
                {row.name || t("api_keys_page.unnamed")}
              </p>
              {ownRate ? <RateTag pricing={ownRate} explicit /> : null}
            </div>
            <code>{row.key_masked || row.id}</code>
          </div>
          {manageable ? (
            <div className="dk-tag-acts">
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label={t(limitable ? "api_keys_page.edit_key_quota" : "portal_desk.keys.rename")}
                onClick={onEdit}
              >
                <Pencil size={14} />
                <span>{t(limitable ? "common.edit" : "portal_desk.keys.rename_short")}</span>
              </Button>
              <KeyMenu
                busy={busy}
                limitable={limitable}
                resettable={resettable}
                deletable={deletable}
                onReset={onReset}
                onRotate={onRotate}
                onDelete={onDelete}
              />
            </div>
          ) : null}
        </div>
        {showsToday ? (
          <dl className="dk-tag-spent">
            <div>
              <dt>{t("portal_desk.keys.today")}</dt>
              <dd>{formatQuotaUsdAmount(row["daily-spending-used"])}</dd>
              {chargedToday ? <dd data-charged="">{chargedToday}</dd> : null}
            </div>
            {figures.balance ? (
              <div>
                <dt>{t("portal_desk.keys.total")}</dt>
                <dd>{formatQuotaUsdAmount(row["lifetime-spending-used"])}</dd>
                {chargedTotal ? <dd data-charged="">{chargedTotal}</dd> : null}
              </div>
            ) : null}
          </dl>
        ) : null}
        <div className="dk-tag-quota">
          <KeyQuota row={row} accessPolicy={accessPolicy} figures={figures} noLimit={noLimit} />
        </div>
        <p className="dk-tag-foot">
          {created ? (
            <span title={created.title}>{t("portal_desk.keys.created", { date: created.date })}</span>
          ) : null}
          {expiry ? (
            <span title={expiry.title} data-tone={expiry.tone}>
              {expiry.text}
            </span>
          ) : null}
          {row.disabled ? <span className="dk-tag-stamp">{t("common.disabled")}</span> : null}
        </p>
      </div>
      <span className="dk-tag-shade" aria-hidden="true" />
    </li>
  );
}
