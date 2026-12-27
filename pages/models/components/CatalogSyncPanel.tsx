import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { History, RefreshCw } from "@code-proxy/ui/icons";
import {
  Button,
  Callout,
  CountBadge,
  TextInput,
  ToggleSwitch,
  formatRelativeTime,
  useLiveNow,
} from "@code-proxy/ui";
import { useCatalogSync } from "../hooks/useCatalogSync";
import { PriceChangesModal } from "./PriceChangesModal";

function SyncBlock({
  title,
  about,
  status,
  toggle,
  actions,
  className,
}: {
  title: string;
  about: string;
  status: ReactNode;
  toggle: ReactNode;
  actions: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${className ?? ""}`}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h3 className="min-w-0 truncate text-sm font-semibold text-sn-label">{title}</h3>
        <div className="flex shrink-0 items-center">{toggle}</div>
      </div>
      <div className="text-xs leading-5 text-sn-label3">
        <p>{about}</p>
        <p>{status}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">{actions}</div>
    </div>
  );
}

/** 「12 分钟前」；没有时间时为 null。 */
function useAgo(at: string): string | null {
  const { i18n } = useTranslation();
  const now = useLiveNow(true, 30_000);
  const ms = Date.parse(at);
  return Number.isNaN(ms) ? null : formatRelativeTime(ms, Math.max(now, ms), i18n.language);
}

/**
 * 模型库顶部的两条自动更新，并排放：左边管价格（后端支持时才有），右边管目录。卡片变窄时上下叠放，
 * 所以按自己的宽度（@container）分档，不按视口。
 */
export function CatalogSyncPanel({
  active,
  onCatalogChanged,
}: {
  active: boolean;
  onCatalogChanged: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const sync = useCatalogSync({ active, onCatalogChanged });
  const { state, busy } = sync;
  const refresh = state.priceRefresh;
  const checkedAgo = useAgo(refresh?.checkedAt ?? "");
  const syncedAgo = useAgo(state.lastSyncAt);
  const [changesOpen, setChangesOpen] = useState(false);
  // 点开关时输入框先失焦：那次失焦不再单独保存，免得发两次请求。
  const skipIntervalBlur = useRef(false);
  const syncing = busy === "syncing" || state.running;
  const syncError = sync.error || state.lastError;

  return (
    <>
      <section data-testid="openrouter-sync-section" className="@container mb-4">
        <div className={refresh ? "grid gap-4 @3xl:grid-cols-2 @3xl:gap-8" : ""}>
          {refresh ? (
            <SyncBlock
              title={t("models_page.price_refresh_title")}
              about={
                refresh.enabled
                  ? t("models_page.price_refresh_on_hint", { minutes: refresh.intervalMinutes })
                  : t("models_page.price_refresh_off_hint")
              }
              status={t("models_page.price_refresh_checked", {
                value: checkedAgo ?? t("models_page.price_refresh_never"),
              })}
              toggle={
                <ToggleSwitch
                  checked={refresh.enabled}
                  onCheckedChange={(enabled) => void sync.setPriceRefresh(enabled)}
                  ariaLabel={t("models_page.price_refresh_title")}
                  disabled={busy !== null}
                />
              }
              actions={
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void sync.checkPrices()}
                    disabled={busy !== null}
                  >
                    <RefreshCw size={14} className={busy === "checking" ? "animate-spin" : ""} />
                    {t("models_page.price_refresh_check")}
                  </Button>
                  {refresh.changes.length > 0 ? (
                    <Button variant="ghost" size="sm" onClick={() => setChangesOpen(true)}>
                      <History size={14} />
                      {t("models_page.price_changes")}
                      <CountBadge>{refresh.changes.length}</CountBadge>
                    </Button>
                  ) : (
                    <span className="text-xs text-sn-label3">
                      {t("models_page.price_changes_none")}
                    </span>
                  )}
                </>
              }
            />
          ) : null}
          <SyncBlock
            className={
              refresh
                ? "border-t border-sn-line pt-4 @3xl:border-l @3xl:border-t-0 @3xl:pl-8 @3xl:pt-0"
                : undefined
            }
            title={t("models_page.openrouter_sync_title")}
            about={t("models_page.openrouter_sync_desc")}
            status={
              busy === "loading" ? (
                t("models_page.loading")
              ) : (
                <span className="flex flex-wrap gap-x-3">
                  <span>
                    {t("models_page.openrouter_sync_last_sync", {
                      value: syncedAgo ?? t("models_page.openrouter_sync_never"),
                    })}
                  </span>
                  <span>
                    {t("models_page.openrouter_sync_result", {
                      seen: state.lastSeen,
                      added: state.lastAdded,
                      updated: state.lastUpdated,
                      skipped: state.lastSkipped,
                    })}
                  </span>
                </span>
              )
            }
            toggle={
              <div
                className="flex"
                onMouseDownCapture={() => {
                  skipIntervalBlur.current = true;
                }}
              >
                <ToggleSwitch
                  checked={state.enabled}
                  onCheckedChange={(enabled) => {
                    skipIntervalBlur.current = false;
                    void sync.saveSync(enabled);
                  }}
                  ariaLabel={t("models_page.openrouter_sync_auto")}
                  disabled={busy === "saving"}
                />
              </div>
            }
            actions={
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void sync.runSync()}
                  disabled={syncing || busy === "loading" || busy === "checking"}
                >
                  <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
                  {t("models_page.openrouter_sync_now")}
                </Button>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="openrouter-sync-interval"
                    className="shrink-0 text-xs text-sn-label2"
                  >
                    {t("models_page.openrouter_sync_interval")}
                  </label>
                  <TextInput
                    id="openrouter-sync-interval"
                    type="number"
                    className="w-16"
                    value={sync.intervalHours}
                    onChange={(event) => sync.setIntervalHours(event.target.value)}
                    onBlur={() => {
                      if (skipIntervalBlur.current) {
                        skipIntervalBlur.current = false;
                        return;
                      }
                      sync.saveInterval();
                    }}
                    min={1}
                    step={1}
                    size="sm"
                  />
                </div>
              </>
            }
          />
        </div>
        {refresh?.error ? (
          <Callout tone="warning" className="mt-3">
            {t("models_page.price_refresh_error", { error: refresh.error })}
          </Callout>
        ) : null}
        {syncError ? (
          <Callout tone="danger" role="alert" className="mt-3">
            {t("models_page.openrouter_sync_error", { error: syncError })}
          </Callout>
        ) : null}
      </section>
      {refresh ? (
        <PriceChangesModal
          open={changesOpen}
          onClose={() => setChangesOpen(false)}
          changes={refresh.changes}
        />
      ) : null}
    </>
  );
}
