import { useMemo, type CSSProperties } from "react";
import { Plus } from "@code-proxy/ui/icons";
import {
  isQuotaMatrixEmpty,
  type AccessPolicyCapabilities,
  type EndUser,
  type EndUserAPIKey,
} from "@code-proxy/api-client";
import { Button, Skeleton } from "@code-proxy/ui";
import { PolicyBadges, QuotaUsageCell, type ModelOption } from "@features/access-policy";
import { RefreshButton, usePortalLook } from "@features/portal-desk";
import { resolveApiBaseUrl } from "../apiBaseUrl";
import { fanRoom } from "../keys/deckMotion";
import { DeckLoop } from "../keys/DeckLoop";
import { DeckRail } from "../keys/DeckRail";
import { FoldButton } from "../keys/FoldButton";
import { useFoldedKeys } from "../keys/useFoldedKeys";
import { NO_PORTAL_GRANTS, type PortalGrants } from "../portalGrants";
import { CopyLine } from "./CopyLine";
import { KeyTable } from "./KeyTable";
import { KeyTag } from "./KeyTag";
import { KeyTemplates } from "./KeyTemplates";
import { PortalRecentSignIns } from "./PortalRecentSignIns";
import "../styles/key-deck.css";

/** 叠着时上下要给散开的牌子空出多少，见 key-deck.css。 */
const roomFor = (count: number) => ({ "--room": fanRoom(count).toFixed(4) }) as CSSProperties;

export function ManageKeysTabContent({
  t,
  keys,
  account,
  capabilities,
  catalog = [],
  grants = NO_PORTAL_GRANTS,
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
  capabilities?: Pick<AccessPolicyCapabilities, "accessPolicy" | "modelFallback" | "ownedKeyRates">;
  catalog?: readonly ModelOption[];
  /** 能不能自己增删改 Key、设额度、建模板，自己的哪几样数字给看。 */
  grants?: PortalGrants;
  busy?: boolean;
  loading?: boolean;
  onRefresh: () => void;
  onCreate: () => void;
  onRotate: (key: EndUserAPIKey) => void;
  onDelete: (key: EndUserAPIKey) => void;
  onEdit: (key: EndUserAPIKey) => void;
  onResetPeriodSpending: (key: EndUserAPIKey) => void;
}) {
  const { manageKeys: manageable, figures } = grants;
  const accessPolicy = capabilities?.accessPolicy === true;
  // 旧后端没有访问策略，账号上也就没有这两组规则。
  const hasPolicy =
    accessPolicy && Boolean(account && (account["model-rules"].length > 0 || account["model-routes"].length > 0));
  // 有额度没给看、剩下的又是空的，就不摆这一条：空的会写成「不限制」。
  const unknownQuota = Boolean(
    account && !(figures.balance && figures.requests) && isQuotaMatrixEmpty(account["quota-limits"]),
  );
  // 管理员选的摆法：钥匙牌，或者一张表。一把都没有时都是那张「新建第一把」的空牌。
  const table = usePortalLook().keys_view === "table";
  const ids = useMemo(() => (table ? [] : keys.map((row) => row.id)), [keys, table]);
  const { list, deck, folded, wanted, toggle } = useFoldedKeys(ids);
  // 收起、展开只换摆法，牌子里的内容不用重画；Key 有几百把时，重画一遍要停顿一下才动得起来。
  const tags = useMemo(
    () =>
      (table ? [] : keys).map((row) => (
        <KeyTag
          key={row.id}
          row={row}
          accessPolicy={accessPolicy}
          manageable={manageable}
          limitable={grants.keyLimits}
          figures={figures}
          busy={busy}
          deletable={keys.length > 1}
          onEdit={() => onEdit(row)}
          onRotate={() => onRotate(row)}
          onReset={() => onResetPeriodSpending(row)}
          onDelete={() => onDelete(row)}
        />
      )),
    [accessPolicy, busy, figures, grants.keyLimits, keys, manageable, onDelete, onEdit, onResetPeriodSpending, onRotate, table],
  );
  return (
    <>
      <section data-testid="portal-keys">
        <header className="dk-head">
          <h3 className="dk-title">{t("portal_desk.nav.keys")}</h3>
          <div className="dk-head-end">
            <RefreshButton busy={loading || busy} onClick={onRefresh} />
            {keys.length > 1 && !table ? <FoldButton folded={folded} onClick={toggle} /> : null}
            {manageable ? (
              <Button size="sm" variant="primary" onClick={onCreate} disabled={busy}>
                <Plus size={14} />
                {t("apikey_lookup.create_key")}
              </Button>
            ) : null}
          </div>
        </header>
        {manageable ? null : <p className="dk-dim">{t("portal_desk.keys.managed")}</p>}
        {accessPolicy && account && (hasPolicy || !unknownQuota) ? (
          <div className="dk-card dk-share">
            <p>{t("portal_desk.keys.shared")}</p>
            {unknownQuota ? null : (
              <QuotaUsageCell
                limits={account["quota-limits"]}
                usage={account["quota-usage"]?.total}
                inFlight={account["quota-usage"]?.["in-flight"]}
                max={4}
                order="period"
                className="min-w-0 flex-1 gap-x-6 sm:[grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))]"
              />
            )}
            {hasPolicy ? (
              <PolicyBadges
                rules={account["model-rules"]}
                routes={account["model-routes"]}
                usage={account["quota-usage"]}
              />
            ) : null}
          </div>
        ) : null}
        {table && keys.length > 0 ? (
          <KeyTable
            keys={keys}
            accessPolicy={accessPolicy}
            manageable={manageable}
            limitable={grants.keyLimits}
            figures={figures}
            busy={busy}
            onEdit={onEdit}
            onRotate={onRotate}
            onReset={onResetPeriodSpending}
            onDelete={onDelete}
          />
        ) : table && loading ? (
          <div role="status" aria-label={t("common.loading")}>
            <Skeleton className="block h-60 rounded-[var(--dk-r-card)]" />
          </div>
        ) : loading && keys.length === 0 ? (
          <div
            className="dk-tags"
            role="status"
            aria-label={t("common.loading")}
            data-folded={wanted ? "" : undefined}
            style={wanted ? roomFor(3) : undefined}
          >
            {Array.from({ length: wanted ? 3 : 2 }, (_, index) => (
              <Skeleton key={index} className="block" />
            ))}
          </div>
        ) : (
          <ul
            ref={list}
            className="dk-tags"
            aria-busy={loading}
            data-folded={folded ? "" : undefined}
            style={folded ? roomFor(keys.length) : undefined}
          >
            {tags}
            {folded ? <DeckLoop deck={deck} keys={keys} /> : null}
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
        {account && capabilities && grants.keyTemplates ? (
          <KeyTemplates
            key={account.id}
            account={account}
            keys={keys}
            capabilities={capabilities}
            catalog={catalog}
            onKeysChanged={onRefresh}
          />
        ) : null}
        <div className="dk-keys-address">
          <p>{t("portal_desk.keys.address_hint")}</p>
          <CopyLine label={t("portal_desk.start.address")} value={resolveApiBaseUrl()} />
        </div>
      </section>
      <PortalRecentSignIns />
    </>
  );
}
