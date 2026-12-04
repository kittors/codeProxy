import { memo, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Eye, Gauge, Power, RefreshCw } from "@code-proxy/ui/icons";
import { Loader } from "satin-ui/react";
import type { AuthFileItem } from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { Button, EntityCard, HoverTooltip, ProviderTag, ToggleSwitch, iconHueClass } from "@code-proxy/ui";
import {
  formatCompactNumber,
  isRuntimeOnlyAuthFile,
  maskSensitiveIdentity,
  normalizeAuthIndexValue,
  resolveAuthFileDisplayName,
  resolveAuthFilePlanType,
  resolveAuthFileSupplementalTags,
  resolveFileType,
  shouldShowAuthFileDisplayTag,
  shouldShowAuthFilePlanBadge,
  type AuthFileCycleBudgetStats,
} from "@code-proxy/domain";
import type { QuotaItem, QuotaState } from "@features/quota-preview/quota-helpers";
import type { QuotaProvider } from "@features/quota-preview/quota-fetch";
import type { QuotaCardSlot } from "../hooks/quotaCardSlots";
import { shouldShowQuotaPlaceholder } from "../hooks/quotaProbeState";
import { AuthFileBotFlagBadge } from "./AuthFileBotFlagBadge";
import { AuthFileCardQuota } from "./AuthFileCardQuota";
import { AuthFileMoreActionsMenu } from "./AuthFileMoreActionsMenu";
import { AuthFilePlanBadge } from "./AuthFilePlanBadge";
import { AuthFileWarmupButton } from "./AuthFileWarmupButton";
import { formatResetCreditExpiry } from "../helpers/authFilesTabUtils";

const EMPTY_QUOTA_STATE: QuotaState = {
  status: "idle",
  items: [],
};

export interface AuthFileCardCallbacks {
  resolveQuotaProvider: (file: AuthFileItem) => QuotaProvider | null;
  resolveQuotaCardSlots: (provider: QuotaProvider, items: QuotaItem[]) => QuotaCardSlot[];
  refreshQuota: (file: AuthFileItem, provider: QuotaProvider) => Promise<void>;
  requestResetCredit: (file: AuthFileItem) => void;
  clearAuthFileStatus: (file: AuthFileItem) => Promise<void>;
  setFileEnabled: (file: AuthFileItem, enabled: boolean) => Promise<void>;
  toggleFileSelection: (name: string, checked: boolean) => void;
  resolveStickyDisplayPlanType: (
    file: AuthFileItem,
    quotaState?: QuotaState | null,
    cycleStats?: AuthFileCycleBudgetStats | null,
  ) => string | null;
  renderRestrictionBadges: (file: AuthFileItem) => ReactNode | null;
  renderClaudeOAuthHealthBadges: (file: AuthFileItem) => ReactNode | null;
  renderSubscriptionBadge: (file: AuthFileItem) => ReactNode | null;
  renderQuotaBar: (
    label: string,
    item: QuotaItem | null,
    compact?: boolean,
    hint?: string,
  ) => ReactNode;
  renderQuotaErrorBadge: (errorText: string, state?: QuotaState) => ReactNode;
  /** 平台共享：共享状态、账号副本、与共享账号重复等徽标；后端不支持共享时返回 null。 */
  renderSharingBadges?: (file: AuthFileItem) => ReactNode | null;
  openTagsEditor: (file: AuthFileItem) => void;
  onReauthorizeFile?: (file: AuthFileItem) => void;
  /** 平台共享：能管理共享时才有，账号菜单与批量工具栏里出现「共享给租户…」。 */
  onShareFiles?: (names: string[]) => void;
  openDetail: (file: AuthFileItem) => Promise<void>;
  downloadAuthFile: (file: AuthFileItem) => Promise<void>;
}

export interface AuthFileCardProps extends AuthFileCardCallbacks {
  file: AuthFileItem;
  denseCards: boolean;
  masked: boolean;
  fileSelected: boolean;
  quotaState?: QuotaState;
  cycleCalls?: number;
  cycleTotalTokens: number | null;
  cycleBudget: AuthFileCycleBudgetStats | null;
  statsSuccess: number;
  statsFailure: number;
  statusUpdating: boolean;
  resetCreditBusy: boolean;
  clearStatusBusy: boolean;
  probingActive: boolean;
}

export const AuthFileCard = memo(function AuthFileCard({
  file,
  denseCards,
  masked,
  fileSelected,
  quotaState,
  cycleCalls,
  cycleTotalTokens,
  cycleBudget,
  statsSuccess,
  statsFailure,
  statusUpdating,
  resetCreditBusy,
  clearStatusBusy,
  probingActive,
  resolveQuotaProvider,
  resolveQuotaCardSlots,
  refreshQuota,
  requestResetCredit,
  clearAuthFileStatus,
  setFileEnabled,
  toggleFileSelection,
  resolveStickyDisplayPlanType,
  renderRestrictionBadges,
  renderClaudeOAuthHealthBadges,
  renderSubscriptionBadge,
  renderQuotaBar,
  renderQuotaErrorBadge,
  renderSharingBadges,
  openTagsEditor,
  onReauthorizeFile,
  onShareFiles,
  openDetail,
  downloadAuthFile,
}: AuthFileCardProps) {
  const { t, i18n } = useTranslation();

  const runtimeOnly = isRuntimeOnlyAuthFile(file);
  const fileDisabled = Boolean(file.disabled);
  const typeKey = resolveFileType(file);
  const rawTitle = resolveAuthFileDisplayName(file) || String(file.name || "");
  const displayTitle = masked ? maskSensitiveIdentity(rawTitle) : rawTitle;
  const provider = resolveQuotaProvider(file);
  const state = quotaState ?? EMPTY_QUOTA_STATE;
  const authIndex = normalizeAuthIndexValue(file.auth_index ?? file.authIndex);
  const basePlanType = resolveAuthFilePlanType(file, state);
  const planType = resolveStickyDisplayPlanType(file, state, cycleBudget);
  const displayTags = resolveAuthFileSupplementalTags(file, state);
  const showTypeBadge = shouldShowAuthFileDisplayTag(file, typeKey);
  const showPlanBadge = shouldShowAuthFilePlanBadge(file, basePlanType);
  const subscriptionBadge = renderSubscriptionBadge(file);
  const sharingBadges = renderSharingBadges?.(file) ?? null;
  const restrictionBadges = renderRestrictionBadges(file);
  const claudeOAuthHealthBadges = renderClaudeOAuthHealthBadges(file);
  const quotaErrorBadge =
    provider && (state.status === "error" || state.error)
      ? renderQuotaErrorBadge(state.error ?? t("common.error"), state)
      : null;
  const cardErrorBadges: Array<{ key: string; node: ReactNode }> = [];
  if (restrictionBadges) {
    cardErrorBadges.push({
      key: "restriction",
      node: restrictionBadges,
    });
  }
  if (claudeOAuthHealthBadges) {
    cardErrorBadges.push({
      key: "claude-oauth",
      node: claudeOAuthHealthBadges,
    });
  }
  if (quotaErrorBadge) {
    cardErrorBadges.push({
      key: "quota-error",
      node: quotaErrorBadge,
    });
  }

  const usageTotalCalls = statsSuccess + statsFailure;
  const successRate =
    usageTotalCalls > 0 ? (statsSuccess / usageTotalCalls) * 100 : null;
  const successRateClass =
    successRate === null
      ? "text-sn-label3"
      : successRate >= 90
        ? "text-sn-label colorful:text-emerald-700 colorful:dark:text-emerald-200"
        : successRate >= 50
          ? "text-amber-700 dark:text-amber-200"
          : "text-rose-700 dark:text-rose-200";

  const items = Array.isArray(state.items) ? (state.items as QuotaItem[]) : [];
  const slots = provider ? resolveQuotaCardSlots(provider, items) : [];

  const quotaRefreshing = provider ? quotaState?.status === "loading" : false;
  // The page's own probe is silent by design, so the card has to
  // decide for itself whether an empty quota area is a result or
  // a wait.
  const quotaProbing = provider
    ? shouldShowQuotaPlaceholder(state, probingActive)
    : false;
  const resetCreditCount =
    provider === "codex" && typeof state.resetCreditCount === "number"
      ? state.resetCreditCount
      : 0;
  const resetCreditExpirations =
    provider === "codex" && Array.isArray(state.resetCreditExpirations)
      ? state.resetCreditExpirations
      : [];
  const resetCreditBadgeTitle =
    resetCreditCount <= 0
      ? t("auth_files.reset_credit_no_credits")
      : resetCreditExpirations.length > 0
        ? t("auth_files.reset_credit_expirations", {
            times: resetCreditExpirations.map(formatResetCreditExpiry).join("\n"),
          })
        : t("auth_files.reset_credits_query");
  const clearStatusDisabled = !authIndex || clearStatusBusy;
  const resetCreditDisabled =
    provider !== "codex" ||
    quotaRefreshing ||
    resetCreditBusy ||
    resetCreditCount <= 0;
  const resetCreditTitle =
    resetCreditCount > 0
      ? t("auth_files.reset_credit_consume")
      : t("auth_files.reset_credit_no_credits");
  const actionSize = denseCards ? "xs" : "sm";
  const actionIconSize = denseCards ? 14 : 16;
  // Chips render only with known data, so no unknown fallbacks here.
  const cycleCallsLabel = t("auth_files.cycle_calls_count", {
    value: (cycleCalls ?? 0).toLocaleString(i18n.language),
  });
  const cycleTokensKnown =
    typeof cycleTotalTokens === "number" && Number.isFinite(cycleTotalTokens);
  const cycleTokensCompact = cycleTokensKnown
    ? formatCompactNumber(cycleTotalTokens, { locale: i18n.language })
    : "";
  const cycleTokensLabel = (
    <Trans
      i18nKey="auth_files.cycle_tokens_count"
      values={{ value: cycleTokensCompact }}
    />
  );
  const cycleTokensTooltip = (
    <Trans
      i18nKey="auth_files.cycle_tokens_count"
      values={{
        value: Math.round(cycleTotalTokens ?? 0).toLocaleString(i18n.language),
      }}
    />
  );
  const successRateLabel = `${(successRate ?? 0).toFixed(1)}%`;
  const visibleTags = denseCards ? displayTags.slice(0, 1) : displayTags;
  const hiddenTagCount = denseCards ? Math.max(0, displayTags.length - 1) : 0;

  return (
    <EntityCard
      title={displayTitle}
      dense={denseCards}
      selected={fileSelected}
      muted={runtimeOnly}
      dimmed={fileDisabled}
      onToggleSelected={
        runtimeOnly ? undefined : (next) => toggleFileSelection(file.name, next)
      }
      selectionLabel={t("auth_files.select_file", {
        name: displayTitle || file.name,
      })}
      headerControls={
        <>
          {runtimeOnly ? (
            <span className="text-xs leading-none text-slate-400 dark:text-white/40">
              --
            </span>
          ) : denseCards ? (
            <HoverTooltip content={t("auth_files.enable_disable")}>
              <button
                type="button"
                className={[
                  "sn-btn !h-6 !w-6 !p-0 !rounded-md !shadow-none",
                  fileDisabled
                    ? "!bg-sn-label/[0.05] !text-sn-label3 hover:!bg-sn-label/[0.08] dark:!bg-white/[0.07]"
                    : "!bg-sn-accent-soft !text-sn-accent-ink colorful:!bg-emerald-50 colorful:!text-emerald-600 colorful:hover:!bg-emerald-100 colorful:dark:!bg-emerald-500/15 colorful:dark:!text-emerald-300",
                  statusUpdating ? "cursor-wait opacity-70" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-label={t("auth_files.enable_disable")}
                aria-pressed={!fileDisabled}
                disabled={statusUpdating}
                onClick={() => void setFileEnabled(file, fileDisabled)}
              >
                <Power size={13} />
              </button>
            </HoverTooltip>
          ) : (
            <div
              className={[
                "flex h-6 items-center justify-center transition-opacity",
                "opacity-100 pointer-events-auto md:opacity-0 md:pointer-events-none md:group-hover/card:opacity-100 md:group-focus-within/card:opacity-100 md:group-hover/card:pointer-events-auto md:group-focus-within/card:pointer-events-auto",
              ].join(" ")}
            >
              <ToggleSwitch
                ariaLabel={t("auth_files.enable_disable")}
                checked={!fileDisabled}
                onCheckedChange={(enabled) => void setFileEnabled(file, enabled)}
                disabled={statusUpdating}
              />
            </div>
          )}
        </>
      }
      header={
        <>
          <div className="min-w-0 flex flex-wrap items-center gap-1">
            {showPlanBadge && planType ? (
              <AuthFilePlanBadge provider={typeKey} planType={planType} className="h-5" />
            ) : null}
            <AuthFileBotFlagBadge
              flagged={state.botFlagged}
              source={state.botFlagSource}
              dense={denseCards}
            />
            {showTypeBadge ? (
              denseCards ? (
                // 密排卡片只放 logo，底色仍是品牌淡底，和宽卡片上的供应商标签同色。
                <HoverTooltip content={typeKey} className="shrink-0">
                  <ProviderTag vendor={typeKey} className="h-5">
                    <VendorIcon modelId={typeKey} size={12} />
                  </ProviderTag>
                </HoverTooltip>
              ) : (
                <ProviderTag vendor={typeKey} withLogo className="h-5">
                  {typeKey}
                </ProviderTag>
              )
            ) : null}
            {provider === "codex" ? (
              <HoverTooltip content={resetCreditBadgeTitle} className="shrink-0">
                <button
                  type="button"
                  className={[
                    "sn-btn !h-auto shrink-0 gap-1 !rounded-md !bg-sn-label/[0.05] !text-2xs font-semibold !text-sn-label2 !shadow-none hover:!bg-sn-accent-soft hover:!text-sn-accent-ink disabled:cursor-wait disabled:opacity-70 dark:!bg-white/[0.07] colorful:hover:!bg-blue-50 colorful:hover:!text-blue-700 colorful:dark:hover:!bg-blue-500/15 colorful:dark:hover:!text-blue-200",
                    denseCards ? "!h-5 !px-1.5" : "!px-2 !py-0.5",
                  ].join(" ")}
                  disabled={quotaRefreshing}
                  onClick={() => void refreshQuota(file, provider)}
                  aria-label={t("auth_files.reset_credits_query")}
                >
                  <RefreshCw
                    size={10}
                    className={`text-sn-label3 ${iconHueClass(RefreshCw)} ${quotaRefreshing ? "animate-spin" : ""}`}
                  />
                  <span className="tabular-nums">
                    {denseCards
                      ? resetCreditCount
                      : t("auth_files.reset_credits_badge", { count: resetCreditCount })}
                  </span>
                </button>
              </HoverTooltip>
            ) : null}
            {typeof cycleCalls === "number" ? (
              <HoverTooltip content={cycleCallsLabel} className="shrink-0">
                <span
                  className={[
                    "inline-flex shrink-0 items-center rounded-md bg-sn-label/[0.05] text-2xs font-semibold tabular-nums text-sn-label2 dark:bg-white/[0.07]",
                    denseCards ? "h-5 px-1.5" : "px-2 py-0.5",
                  ].join(" ")}
                >
                  {denseCards ? cycleCalls : cycleCallsLabel}
                </span>
              </HoverTooltip>
            ) : null}
            {cycleTokensKnown ? (
              <HoverTooltip content={cycleTokensTooltip} className="shrink-0">
                <span
                  className={[
                    "inline-flex shrink-0 items-center rounded-md bg-sn-label/[0.05] text-2xs font-semibold tabular-nums text-sn-label2 dark:bg-white/[0.07]",
                    denseCards ? "h-5 px-1.5" : "px-2 py-0.5",
                  ].join(" ")}
                >
                  {denseCards ? cycleTokensCompact : cycleTokensLabel}
                </span>
              </HoverTooltip>
            ) : null}
            {successRate !== null ? (
              <HoverTooltip
                content={`${t("common.success_rate")} ${successRateLabel}`}
                className="shrink-0"
              >
                <span
                  className={[
                    "inline-flex shrink-0 items-center rounded-md bg-sn-label/[0.05] text-2xs font-semibold text-sn-label2 dark:bg-white/[0.07]",
                    denseCards ? "h-5 gap-0 px-1.5" : "gap-1 px-2 py-0.5",
                  ].join(" ")}
                >
                  {denseCards ? null : <span>{t("common.success_rate")}</span>}
                  <span className={`tabular-nums ${successRateClass}`}>
                    {successRateLabel}
                  </span>
                </span>
              </HoverTooltip>
            ) : null}
            {runtimeOnly ? (
              <span className="inline-flex shrink-0 items-center rounded-md bg-slate-900 px-2 py-0.5 text-2xs font-semibold text-white dark:bg-white dark:text-neutral-950">
                {t("auth_files.virtual_auth_file")}
              </span>
            ) : null}
          </div>

          {/* Row 3: standing rather than usage — subscription, faults
              and tags together, so a card with an error does not gain
              an extra row the others lack. */}
          {subscriptionBadge ||
          sharingBadges ||
          cardErrorBadges.length > 0 ||
          displayTags.length > 0 ? (
            <div
              className="min-w-0 flex flex-wrap items-center gap-1"
              data-testid="auth-file-card-status-badges"
            >
              {subscriptionBadge}
              {sharingBadges}
              {cardErrorBadges.map((item) => (
                <div key={item.key} className="min-w-0">
                  {item.node}
                </div>
              ))}
              {visibleTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex max-w-full items-center truncate rounded-full bg-sn-label/[0.05] px-2 py-0.5 text-2xs font-semibold text-sn-label2 dark:bg-white/[0.07] colorful:bg-sky-50 colorful:text-sky-700 colorful:dark:bg-sky-500/15 colorful:dark:text-sky-200"
                >
                  {tag}
                </span>
              ))}
              {hiddenTagCount > 0 ? (
                <HoverTooltip content={displayTags.join("\n")} className="shrink-0">
                  <span className="inline-flex items-center rounded-full bg-sn-label/[0.05] px-2 py-0.5 text-2xs font-semibold text-sn-label2 dark:bg-white/[0.07] colorful:bg-sky-50 colorful:text-sky-700 colorful:dark:bg-sky-500/15 colorful:dark:text-sky-200">
                    +{hiddenTagCount}
                  </span>
                </HoverTooltip>
              ) : null}
            </div>
          ) : null}
        </>
      }
      bodyTestId="auth-file-card-quota"
      bodyClassName={
        // Placeholders take the same spacing as the rows they
        // stand in for; only the empty state needs the column
        // layout it centres itself in.
        slots.length === 0 && !quotaProbing
          ? "flex flex-col"
          : denseCards
            ? "space-y-2"
            : "space-y-3"
      }
      footer={
        <>
          <div className="inline-flex items-center gap-0.5">
            {provider ? (
              <HoverTooltip content={t("common.refresh")}>
                <Button
                  variant="ghost"
                  size={actionSize}
                  onClick={() => void refreshQuota(file, provider)}
                  title={t("common.refresh")}
                  aria-label={t("common.refresh")}
                >
                  <RefreshCw
                    size={actionIconSize}
                    className={quotaRefreshing ? "animate-spin" : ""}
                  />
                </Button>
              </HoverTooltip>
            ) : null}

            {provider === "codex" ? (
              <HoverTooltip content={resetCreditTitle}>
                <Button
                  variant="ghost"
                  size={actionSize}
                  disabled={resetCreditDisabled}
                  onClick={() => requestResetCredit(file)}
                  title={resetCreditTitle}
                  aria-label={t("auth_files.reset_credit_consume")}
                >
                  {resetCreditBusy ? (
                    <Loader
                      variant="arc"
                      size={actionIconSize}
                      label={t("common.loading")}
                    />
                  ) : (
                    <Gauge size={actionIconSize} />
                  )}
                </Button>
              </HoverTooltip>
            ) : null}

            {provider === "antigravity" || provider === "codex" ? (
              <AuthFileWarmupButton
                file={file}
                actionSize={actionSize}
                actionIconSize={actionIconSize}
              />
            ) : null}

            <HoverTooltip content={t("auth_files.detail")}>
              <Button
                variant="ghost"
                size={actionSize}
                onClick={() => void openDetail(file)}
                title={t("auth_files.detail")}
                aria-label={t("auth_files.detail")}
              >
                <Eye size={actionIconSize} />
              </Button>
            </HoverTooltip>

            <AuthFileMoreActionsMenu
              file={file}
              runtimeOnly={runtimeOnly}
              actionSize={actionSize}
              actionIconSize={actionIconSize}
              clearStatusDisabled={clearStatusDisabled}
              clearStatusBusy={clearStatusBusy}
              openTagsEditor={openTagsEditor}
              onReauthorizeFile={onReauthorizeFile}
              onShareFiles={onShareFiles}
              clearAuthFileStatus={clearAuthFileStatus}
              downloadAuthFile={downloadAuthFile}
            />
          </div>
        </>
      }
    >
      <AuthFileCardQuota
        slots={slots}
        provider={provider}
        probing={quotaProbing}
        dense={denseCards}
        renderQuotaBar={renderQuotaBar}
        emptyLabel={t("auth_files.quota_unavailable")}
      />
    </EntityCard>
  );
});
