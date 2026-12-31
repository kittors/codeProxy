import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { EndUserAPIKey } from "@code-proxy/api-client";
import { Pencil } from "@code-proxy/ui/icons";
import { RateTag } from "@features/access-policy";
import { formatQuotaUsdAmount } from "@features/period-spending";
import { paletteTint } from "@features/portal-desk";
import { useKeyFacts } from "../keys/useKeyFacts";
import type { PortalFigures } from "../portalGrants";
import { KeyMenu } from "./KeyMenu";
import { KeyQuota } from "./KeyQuota";
import "../styles/key-tag.css";
import "../styles/key-table.css";

interface KeyTableProps {
  keys: readonly EndUserAPIKey[];
  accessPolicy: boolean;
  /** 能不能自己改、换、删；不能时没有最后那一列。 */
  manageable: boolean;
  /** 额度是不是自己定；不是时只能改名，也不能重置用量。 */
  limitable: boolean;
  /** 自己的哪几样数字给看；不给看的整列不出现。 */
  figures: PortalFigures;
  busy: boolean;
  onEdit: (key: EndUserAPIKey) => void;
  onRotate: (key: EndUserAPIKey) => void;
  onReset: (key: EndUserAPIKey) => void;
  onDelete: (key: EndUserAPIKey) => void;
}

/**
 * 「我的 Key」的表格样子（管理员在门户设置里选）：Key 多的时候一眼能比较谁花得多。内容和钥匙牌
 * 一样，颜色也按 Key 固定，换个摆法还认得出是哪一把。放不下时每把 Key 自己摞成一块，不横着滚。
 */
export function KeyTable(props: KeyTableProps) {
  const { t } = useTranslation();
  const { keys, figures, manageable } = props;
  const showsToday = figures.today || figures.balance;
  const columns = [
    "minmax(10rem, 1.3fr)",
    ...(showsToday ? ["minmax(4.75rem, auto)"] : []),
    ...(figures.balance ? ["minmax(4.75rem, auto)"] : []),
    "minmax(14rem, 2fr)",
    "minmax(7rem, auto)",
    ...(manageable ? ["auto"] : []),
  ].join(" ");
  return (
    <div className="dk-card dk-kt-frame" data-testid="portal-key-table">
      <div
        role="table"
        aria-label={t("portal_desk.nav.keys")}
        className="dk-kt"
        style={{ "--cols": columns } as CSSProperties}
      >
        <div role="row" className="dk-kt-head">
          <span role="columnheader">{t("portal_desk.keys.col_name")}</span>
          {showsToday ? (
            <span role="columnheader" data-num="">
              {t("portal_desk.keys.today")}
            </span>
          ) : null}
          {figures.balance ? (
            <span role="columnheader" data-num="">
              {t("portal_desk.keys.total")}
            </span>
          ) : null}
          <span role="columnheader">{t("portal_desk.keys.col_quota")}</span>
          <span role="columnheader">{t("portal_desk.keys.col_since")}</span>
          {manageable ? (
            <span role="columnheader">
              <span className="sr-only">{t("api_keys_page.col_actions")}</span>
            </span>
          ) : null}
        </div>
        {keys.map((row) => (
          <KeyRow
            key={row.id}
            {...props}
            row={row}
            showsToday={showsToday}
            deletable={keys.length > 1}
          />
        ))}
      </div>
    </div>
  );
}

function KeyRow({
  row,
  accessPolicy,
  manageable,
  limitable,
  figures,
  showsToday,
  busy,
  deletable,
  onEdit,
  onRotate,
  onReset,
  onDelete,
}: Omit<KeyTableProps, "keys"> & { row: EndUserAPIKey; showsToday: boolean; deletable: boolean }) {
  const { t } = useTranslation();
  const { expiry, created, resettable, noLimit, ownRate, chargedToday, chargedTotal } = useKeyFacts(row, accessPolicy);
  const edit = t(limitable ? "api_keys_page.edit_key_quota" : "portal_desk.keys.rename");
  return (
    <div
      role="row"
      className="dk-kt-row dk-branded"
      style={row.disabled ? undefined : paletteTint(row.id)}
      data-off={row.disabled ? "" : undefined}
      data-key-id={row.id}
      data-testid="portal-key-row"
    >
      <div role="cell" className="dk-kt-name">
        <i aria-hidden="true" />
        <div className="min-w-0">
          <p>
            <strong title={row.name}>{row.name || t("api_keys_page.unnamed")}</strong>
            {ownRate ? <RateTag pricing={ownRate} explicit /> : null}
            {row.disabled ? <span className="dk-kt-off">{t("common.disabled")}</span> : null}
          </p>
          <code>{row.key_masked || row.id}</code>
        </div>
      </div>
      {showsToday ? (
        <div role="cell" className="dk-kt-num">
          <small aria-hidden="true">{t("portal_desk.keys.today")}</small>
          {formatQuotaUsdAmount(row["daily-spending-used"])}
          {chargedToday ? <span>{chargedToday}</span> : null}
        </div>
      ) : null}
      {figures.balance ? (
        <div role="cell" className="dk-kt-num">
          <small aria-hidden="true">{t("portal_desk.keys.total")}</small>
          {formatQuotaUsdAmount(row["lifetime-spending-used"])}
          {chargedTotal ? <span>{chargedTotal}</span> : null}
        </div>
      ) : null}
      <div role="cell" className="dk-kt-quota">
        <KeyQuota
          row={row}
          accessPolicy={accessPolicy}
          figures={figures}
          noLimit={noLimit}
          className="w-full [grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr))]"
        />
      </div>
      <div role="cell" className="dk-kt-since">
        {created ? (
          <span title={created.title}>
            <span data-inline="">{created.date}</span>
            <span data-stacked="">{t("portal_desk.keys.created", { date: created.date })}</span>
          </span>
        ) : null}
        {expiry ? (
          <span title={expiry.title} data-tone={expiry.tone}>
            {expiry.text}
          </span>
        ) : null}
      </div>
      {manageable ? (
        <div role="cell" className="dk-kt-acts">
          <button
            type="button"
            className="dk-icon-btn"
            disabled={busy}
            aria-label={edit}
            title={edit}
            onClick={() => onEdit(row)}
          >
            <Pencil size={16} />
          </button>
          <KeyMenu
            busy={busy}
            limitable={limitable}
            resettable={resettable}
            deletable={deletable}
            onReset={() => onReset(row)}
            onRotate={() => onRotate(row)}
            onDelete={() => onDelete(row)}
          />
        </div>
      ) : null}
    </div>
  );
}
