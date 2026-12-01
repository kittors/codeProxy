import { useTranslation } from "react-i18next";
import {
  CircleOff,
  Download,
  Ellipsis,
  KeyRound,
  Share2,
  Tags,
} from "@code-proxy/ui/icons";
import { Loader } from "satin-ui/react";
import type { AuthFileItem } from "@code-proxy/api-client";
import { DropdownMenu, buttonClassName } from "@code-proxy/ui";
import {
  isRuntimeOnlyAuthFile,
  normalizeProviderKey,
  resolveFileType,
} from "@code-proxy/domain";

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
  const showReauthorize = Boolean(onReauthorizeFile) && canReauthorizeAuthFile(file);

  return (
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
              <KeyRound size={15} />
              <span>{t("auth_files.reauthorize")}</span>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Item onSelect={() => openTagsEditor(file)}>
            <Tags size={15} />
            <span>{t("auth_files.edit_tags")}</span>
          </DropdownMenu.Item>
          {onShareFiles && !runtimeOnly ? (
            <DropdownMenu.Item onSelect={() => onShareFiles([file.name])}>
              <Share2 size={15} />
              <span>{t("resource_sharing.share_action")}</span>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Item
            disabled={clearStatusDisabled}
            onSelect={() => void clearAuthFileStatus(file)}
          >
            {clearStatusBusy ? (
              <Loader variant="arc" size={15} label={t("common.loading")} />
            ) : (
              <CircleOff size={15} />
            )}
            <span>{t("auth_files.clear_status")}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={() => void downloadAuthFile(file)}>
            <Download size={15} />
            <span>{t("auth_files.download")}</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
