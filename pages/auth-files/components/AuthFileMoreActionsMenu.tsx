import { useTranslation } from "react-i18next";
import {
  CircleOff,
  Download,
  Ellipsis,
  KeyRound,
  Share2,
  Tags,
} from "@code-proxy/ui/icons";
import type { AuthFileItem } from "@code-proxy/api-client";
import { Button, DropdownMenu, HoverTooltip, buttonClassName, BusyIcon } from "@code-proxy/ui";
import {
  isRuntimeOnlyAuthFile,
  normalizeProviderKey,
  resolveFileType,
} from "@code-proxy/domain";
import { useAuthFilePermissions } from "../hooks/useAuthFilePermissions";

const REAUTHORIZABLE_PROVIDERS = new Set([
  "codex",
  "claude",
  "anthropic",
  "gemini-cli",
  "antigravity",
  "xai",
  "grok",
  "iflow",
  "qwen",
  "kimi",
]);

/**
 * Reports whether an auth file can be re-authorized through the OAuth dialog so
 * the existing account's proxy and operational settings are preserved.
 */
export function canReauthorizeAuthFile(file: AuthFileItem): boolean {
  if (isRuntimeOnlyAuthFile(file)) return false;
  const provider = normalizeProviderKey(resolveFileType(file));
  return REAUTHORIZABLE_PROVIDERS.has(provider);
}

const REAUTH_MESSAGE_RE =
  /reauth_required|invalid_refresh_token|refresh_token_invalidated|refresh_token_reused|token_revoked|your session has ended|try signing in again|sign in again|重新登录|重新授权/i;

/**
 * Reports whether an auth file is currently stuck in an OAuth re-login state so
 * the card surfaces a direct one-click re-authorize button alongside the menu
 * instead of hiding it under "more actions" (where operators often fall back to
 * the top-right "Add account" button and lose the account's bound proxy).
 */
export function needsReauthorizeAuthFile(file: AuthFileItem): boolean {
  if (!canReauthorizeAuthFile(file)) return false;
  if (Array.isArray(file.restrictions)) {
    for (const item of file.restrictions) {
      if (!item) continue;
      if (item.cooldown_reason === "reauth_required") return true;
      if (item.http_status === 401) return true;
      if (typeof item.status_message === "string" && REAUTH_MESSAGE_RE.test(item.status_message)) {
        return true;
      }
      if (typeof item.reason === "string" && REAUTH_MESSAGE_RE.test(item.reason)) {
        return true;
      }
    }
  }
  const claudeHealth = String(file.claude_oauth_health?.status ?? "")
    .trim()
    .toLowerCase();
  if (claudeHealth === "reauth_required" || claudeHealth === "expired" || claudeHealth === "invalid") {
    return true;
  }
  const statusMsg = String(file.status_message ?? "").trim();
  return statusMsg !== "" && REAUTH_MESSAGE_RE.test(statusMsg);
}

interface AuthFileMoreActionsMenuProps {
  file: AuthFileItem;
  runtimeOnly: boolean;
  actionSize: "xs" | "sm";
  actionIconSize: number;
  clearStatusDisabled: boolean;
  clearStatusBusy: boolean;
  openTagsEditor: (file: AuthFileItem) => void;
  onReauthorizeFile?: (file: AuthFileItem) => void;
  onShareFiles?: (names: string[]) => void;
  clearAuthFileStatus: (file: AuthFileItem) => Promise<void>;
  downloadAuthFile: (file: AuthFileItem) => Promise<void>;
}

export function AuthFileMoreActionsMenu({
  file,
  runtimeOnly,
  actionSize,
  actionIconSize,
  clearStatusDisabled,
  clearStatusBusy,
  openTagsEditor,
  onReauthorizeFile,
  onShareFiles,
  clearAuthFileStatus,
  downloadAuthFile,
}: AuthFileMoreActionsMenuProps) {
  const { t } = useTranslation();
  const { canWrite, canExport, canUseOAuth } = useAuthFilePermissions();
  const showReauthorize =
    canUseOAuth && Boolean(onReauthorizeFile) && canReauthorizeAuthFile(file);
  const showShare = Boolean(onShareFiles) && !runtimeOnly;
  const showQuickReauthorize = showReauthorize && needsReauthorizeAuthFile(file);

  if (!canWrite && !canExport && !showReauthorize && !showShare) return null;

  return (
    <>
      {showQuickReauthorize && onReauthorizeFile ? (
        <HoverTooltip content={t("auth_files.reauthorize")}>
          <Button
            variant="ghost"
            size={actionSize}
            onClick={() => onReauthorizeFile(file)}
            title={t("auth_files.reauthorize")}
            aria-label={t("auth_files.reauthorize")}
            className="text-amber-600 hover:text-amber-700 dark:text-amber-300 dark:hover:text-amber-200"
          >
            <KeyRound size={actionIconSize} />
          </Button>
        </HoverTooltip>
      ) : null}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className={buttonClassName({
              variant: "ghost",
              size: actionSize,
              iconOnly: true,
            })}
            aria-label={t("auth_files.more_actions")}
            title={t("auth_files.more_actions")}
            data-tooltip-placement="top"
          >
            <Ellipsis size={actionIconSize} />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={8} className="min-w-44">
            {showReauthorize && onReauthorizeFile ? (
              <DropdownMenu.Item onSelect={() => onReauthorizeFile(file)}>
                <KeyRound size={16} />
                <span>{t("auth_files.reauthorize")}</span>
              </DropdownMenu.Item>
            ) : null}
            {canWrite ? (
              <DropdownMenu.Item onSelect={() => openTagsEditor(file)}>
                <Tags size={16} />
                <span>{t("auth_files.edit_tags")}</span>
              </DropdownMenu.Item>
            ) : null}
            {onShareFiles && showShare ? (
              <DropdownMenu.Item onSelect={() => onShareFiles([file.name])}>
                <Share2 size={16} />
                <span>{t("resource_sharing.share_action")}</span>
              </DropdownMenu.Item>
            ) : null}
            {canWrite ? (
              <DropdownMenu.Item
                disabled={clearStatusDisabled}
                onSelect={() => void clearAuthFileStatus(file)}
              >
                {clearStatusBusy ? (
                  <BusyIcon label={t("common.loading")} />
                ) : (
                  <CircleOff size={16} />
                )}
                <span>{t("auth_files.clear_status")}</span>
              </DropdownMenu.Item>
            ) : null}
            {canExport ? (
              <DropdownMenu.Item onSelect={() => void downloadAuthFile(file)}>
                <Download size={16} />
                <span>{t("auth_files.download")}</span>
              </DropdownMenu.Item>
            ) : null}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}
