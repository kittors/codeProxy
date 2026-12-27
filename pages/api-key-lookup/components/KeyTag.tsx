import { useTranslation } from "react-i18next";
import {
  hasPeriodSpendingLimits,
  isQuotaMatrixEmpty,
  normalizePeriodSpendingLimits,
  type EndUserAPIKey,
} from "@code-proxy/api-client";
import { Button, DropdownMenu } from "@code-proxy/ui";
import { KeyRound, MoreHorizontal, Pencil, RotateCcw, Trash2 } from "@code-proxy/ui/icons";
import { PolicyBadges, QuotaUsageCell, resettableWindows } from "@features/access-policy";
import { PeriodSpendingCell, formatQuotaUsdAmount } from "@features/period-spending";
import { paletteTint } from "@features/portal-desk";

const DAY_MS = 24 * 60 * 60_000;

/** 到期说明：没设有效期的不写。 */
function useExpiry(iso: string | null | undefined) {
  const { t } = useTranslation();
  const at = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(at)) return null;
  const left = at - Date.now();
  return {
    tone: left <= 0 ? "bad" : left <= 3 * DAY_MS ? "warn" : undefined,
    title: new Date(at).toLocaleString(),
    text:
      left <= 0
        ? t("billing.expiry_expired")
        : t("billing.expiry_remaining_days", { days: Math.max(1, Math.ceil(left / DAY_MS)) }),
  };
}

/**
 * 一把 Key 就是一张钥匙牌：彩色挂头上打了孔，穿在钥匙环上。用户是按「哪台电脑、哪个工具」认它的，
 * 所以名字最醒目，挂头的颜色也按 Key 固定；往下是花了多少和子额度。停用的牌子褪色，盖一个戳。
 */
export function KeyTag({
  row,
  accessPolicy,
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
  busy: boolean;
  /** 至少要留一把 Key。 */
  deletable: boolean;
  onEdit: () => void;
  onRotate: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const expiry = useExpiry(row.expires_at);
  const created = row.created_at ? new Date(row.created_at) : null;
  const resettable = accessPolicy
    ? resettableWindows(row["quota-limits"], row["model-rules"]).length > 0
    : hasPeriodSpendingLimits(
        normalizePeriodSpendingLimits(row["period-spending-limits"], row["daily-spending-limit"]),
      );
  const noLimit = accessPolicy
    ? isQuotaMatrixEmpty(row["quota-limits"])
    : !hasPeriodSpendingLimits(
        normalizePeriodSpendingLimits(row["period-spending-limits"], row["daily-spending-limit"]),
      );
  const hasRules = accessPolicy && row["model-rules"].length > 0;

  return (
    <li
      className="dk-tag dk-branded"
      style={row.disabled ? undefined : paletteTint(row.id)}
      data-off={row.disabled ? "" : undefined}
      data-testid="portal-key-tag"
    >
      {/* 同一只环画两遍：整圈垫在牌子后面，左半圈压在牌面上，看着就是从孔里穿过去的。 */}
      <svg className="dk-tag-ring" data-layer="back" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="17" />
        <circle cx="20" cy="20" r="17" />
      </svg>
      <svg className="dk-tag-ring" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 37a17 17 0 0 1 0-34" />
        <path d="M20 37a17 17 0 0 1 0-34" />
      </svg>
      <div className="dk-tag-card">
        <span className="dk-tag-hole" aria-hidden="true" />
        <div className="dk-tag-head">
          <div className="min-w-0">
            <p role="heading" aria-level={4} className="dk-tag-name" title={row.name}>
              {row.name || t("api_keys_page.unnamed")}
            </p>
            <code>{row.key_masked || row.id}</code>
          </div>
          <div className="dk-tag-acts">
            <Button size="sm" variant="ghost" disabled={busy} aria-label={t("api_keys_page.edit_key_quota")} onClick={onEdit}>
              <Pencil size={14} />
              <span>{t("common.edit")}</span>
            </Button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button type="button" className="dk-icon-btn" aria-label={t("common.more_actions")} disabled={busy}>
                  <MoreHorizontal size={16} />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={6} className="min-w-44">
                  <DropdownMenu.Item disabled={!resettable} onSelect={onReset}>
                    <RotateCcw size={16} />
                    {t(resettable ? "api_keys_page.reset_period_spending" : "api_keys_page.reset_period_spending_disabled")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={onRotate}>
                    <KeyRound size={16} />
                    {t("end_users.rotate_key")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator />
                  <DropdownMenu.Item disabled={!deletable} tone="danger" onSelect={onDelete}>
                    <Trash2 size={16} />
                    {t(deletable ? "common.delete" : "apikey_lookup.keep_one_key")}
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>
        <dl className="dk-tag-spent">
          <div>
            <dt>{t("portal_desk.keys.today")}</dt>
            <dd>{formatQuotaUsdAmount(row["daily-spending-used"])}</dd>
          </div>
          <div>
            <dt>{t("portal_desk.keys.total")}</dt>
            <dd>{formatQuotaUsdAmount(row["lifetime-spending-used"])}</dd>
          </div>
        </dl>
        <div className="dk-tag-quota">
          {noLimit ? (
            <p>{t("portal_desk.keys.no_limit")}</p>
          ) : accessPolicy ? (
            <QuotaUsageCell
              limits={row["quota-limits"]}
              usage={row["quota-usage"]?.total}
              inFlight={row["quota-usage"]?.["in-flight"]}
              max={4}
              order="period"
            />
          ) : (
            <PeriodSpendingCell t={t} items={row["period-spending"]} />
          )}
          {hasRules ? <PolicyBadges rules={row["model-rules"]} usage={row["quota-usage"]} /> : null}
        </div>
        <p className="dk-tag-foot">
          {created && !Number.isNaN(created.getTime()) ? (
            <span title={created.toLocaleString()}>
              {t("portal_desk.keys.created", {
                date: new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "medium" }).format(created),
              })}
            </span>
          ) : null}
          {expiry ? (
            <span title={expiry.title} data-tone={expiry.tone}>
              {expiry.text}
            </span>
          ) : null}
        </p>
        {row.disabled ? <span className="dk-tag-stamp">{t("common.disabled")}</span> : null}
      </div>
    </li>
  );
}
