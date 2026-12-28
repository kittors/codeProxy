import { useMemo, type CSSProperties } from "react";
import { Plus } from "@code-proxy/ui/icons";
import type { EndUser, EndUserAPIKey } from "@code-proxy/api-client";
import { Button, Skeleton } from "@code-proxy/ui";
import { PolicyBadges, QuotaUsageCell } from "@features/access-policy";
import { RefreshButton } from "@features/portal-desk";
import { resolveApiBaseUrl } from "../apiBaseUrl";
import { liftRoom } from "../keys/deckMotion";
import { DeckRail } from "../keys/DeckRail";
import { FoldButton } from "../keys/FoldButton";
import { useFoldedKeys } from "../keys/useFoldedKeys";
import { CopyLine } from "./CopyLine";
import { KeyTag } from "./KeyTag";
import { PortalRecentSignIns } from "./PortalRecentSignIns";
import "../styles/key-deck.css";

export function ManageKeysTabContent({
  t,
  keys,
  account,
  accessPolicy = false,
  manageable = true,
  busy = false,
  loading = false,
  onRefresh,
  onCreate,
  onRotate,
  onDelete,
  onEdit,
  onResetPeriodSpending,
}: {
  t: (key: string, options?: Record<string, unknown>) => string;
  keys: EndUserAPIKey[];
  /** 当前登录的账号：先写它的额度（Key 的子额度不能超过它）。 */
  account?: EndUser | null;
  /** 后端支持访问策略时显示完整矩阵、按模型规则。 */
  accessPolicy?: boolean;
  /** 管理员让不让这个账号自己增删改 Key；不让时只能看和复制。 */
  manageable?: boolean;
  busy?: boolean;
  loading?: boolean;
  onRefresh: () => void;
  onCreate: () => void;
  onRotate: (key: EndUserAPIKey) => void;
  onDelete: (key: EndUserAPIKey) => void;
  onEdit: (key: EndUserAPIKey) => void;
  onResetPeriodSpending: (key: EndUserAPIKey) => void;
}) {
  // 旧后端没有访问策略，账号上也就没有这两组规则。
  const hasPolicy =
    accessPolicy && Boolean(account && (account["model-rules"].length > 0 || account["model-routes"].length > 0));
  const ids = useMemo(() => keys.map((row) => row.id), [keys]);
  const { list, deck, folded, wanted, toggle } = useFoldedKeys(ids);
  return (
    <>
      <section data-testid="portal-keys">
        <header className="dk-head">
          <h3 className="dk-title">{t("portal_desk.nav.keys")}</h3>
          <div className="dk-head-end">
            <RefreshButton busy={loading || busy} onClick={onRefresh} />
            {keys.length > 1 ? <FoldButton folded={folded} onClick={toggle} /> : null}
            {manageable ? (
              <Button size="sm" variant="primary" onClick={onCreate} disabled={busy}>
                <Plus size={14} />
                {t("apikey_lookup.create_key")}
              </Button>
            ) : null}
          </div>
        </header>
        {manageable ? null : <p className="dk-dim">{t("portal_desk.keys.managed")}</p>}
        {accessPolicy && account ? (
          <div className="dk-card dk-share">
            <p>{t("portal_desk.keys.shared")}</p>
            <QuotaUsageCell
              limits={account["quota-limits"]}
              usage={account["quota-usage"]?.total}
              inFlight={account["quota-usage"]?.["in-flight"]}
              max={4}
              order="period"
              className="min-w-0 flex-1 gap-x-6 sm:[grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))]"
            />
            {hasPolicy ? (
              <PolicyBadges
                rules={account["model-rules"]}
                routes={account["model-routes"]}
                usage={account["quota-usage"]}
              />
            ) : null}
          </div>
        ) : null}
        {loading && keys.length === 0 ? (
          <div className={wanted ? "dk-tags-wait" : "dk-tags"} role="status" aria-label={t("common.loading")}>
            {wanted ? <Skeleton className="block h-12 rounded-2xl" /> : null}
            <Skeleton className={`block rounded-2xl ${wanted ? "h-12" : "h-44"}`} />
            <Skeleton className="block h-44 rounded-2xl" />
          </div>
        ) : (
          <ul
            ref={list}
            className="dk-tags"
            aria-busy={loading}
            data-folded={folded ? "" : undefined}
            style={folded ? ({ "--room": `${liftRoom(keys.length)}rem` } as CSSProperties) : undefined}
          >
            {keys.map((row) => (
              <KeyTag
                key={row.id}
                row={row}
                accessPolicy={accessPolicy}
                manageable={manageable}
                busy={busy}
                deletable={keys.length > 1}
                onEdit={() => onEdit(row)}
                onRotate={() => onRotate(row)}
                onReset={() => onResetPeriodSpending(row)}
                onDelete={() => onDelete(row)}
              />
            ))}
            {/* 两列排不满时最后一格空着：虚线圈出一张空卡，点它就是新建。 */}
            {!folded && manageable && (keys.length % 2 === 1 || keys.length === 0) ? (
              <li className="dk-tag" data-blank="">
                <button type="button" disabled={busy} onClick={onCreate}>
                  <span className="dk-tag-plus" aria-hidden="true">
                    <Plus size={20} />
                  </span>
                  <strong>{t(keys.length === 0 ? "portal_desk.keys.first" : "portal_desk.keys.another")}</strong>
                  <span>{t("portal_desk.keys.another_hint")}</span>
                </button>
              </li>
            ) : null}
          </ul>
        )}
        {folded ? <DeckRail deck={deck} keys={keys} /> : null}
        <div className="dk-keys-address">
          <p>{t("portal_desk.keys.address_hint")}</p>
          <CopyLine label={t("portal_desk.start.address")} value={resolveApiBaseUrl()} />
        </div>
      </section>
      <PortalRecentSignIns />
    </>
  );
}
