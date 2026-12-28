import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { History, RefreshCw } from "@code-proxy/ui/icons";
import {
  Button,
  Callout,
  CountBadge,
  SectionHeader,
  TextInput,
  ToggleSwitch,
  formatRelativeTime,
  useLiveNow,
} from "@code-proxy/ui";
import type { useCatalogSync } from "../hooks/useCatalogSync";
import { PriceChangesModal } from "./PriceChangesModal";

function SyncBlock({
  title,
  about,
  status,
  toggle,
  actions,
}: {
  title: string;
  about: string;
  status: ReactNode;
  toggle: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <SectionHeader title={title} description={about} actions={toggle} />
      <p className="text-xs leading-4 text-sn-label3">{status}</p>
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">{actions}</div>
    </section>
  );
}

/** 「12 分钟前」；没有时间时为 null。 */
function useAgo(at: string): string | null {
  const { i18n } = useTranslation();
  const now = useLiveNow(true, 30_000);
  const ms = Date.parse(at);
  return Number.isNaN(ms) ? null : formatRelativeTime(ms, Math.max(now, ms), i18n.language);
}

/** 「自动更新」弹窗里的两条：上面管价格（后端支持时才有），下面管目录。 */
export function CatalogSyncPanel({ sync }: { sync: ReturnType<typeof useCatalogSync> }) {
  const { t } = useTranslation();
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
      <div data-testid="openrouter-sync-section">
        <div className="divide-y divide-sn-line">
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
            title={t("models_page.openrouter_sync_title")}
            about={t("models_page.openrouter_sync_desc")}
            status={
              busy === "loading" ? (
                t("models_page.loading")
              ) : (
                <span className="flex flex-wrap gap-x-4 gap-y-1">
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
      </div>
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
