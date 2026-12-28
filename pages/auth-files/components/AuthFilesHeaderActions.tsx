import { useTranslation } from "react-i18next";
import {
  normalizeQuotaAutoRefreshMs,
  type QuotaAutoRefreshMs,
} from "@code-proxy/domain";
import {
  BusyIcon,
  Button,
  DropdownMenu,
  MaskToggleButton,
  RefreshButton,
  Select,
} from "@code-proxy/ui";
import {
  BarChart3,
  ChevronDown,
  ClipboardPaste,
  Layers,
  Plus,
  Settings2,
  Timer,
  Upload,
  Zap,
} from "@code-proxy/ui/icons";
import { useAuthFilePermissions } from "../hooks/useAuthFilePermissions";

export interface AuthFilesHeaderActionsProps {
  masked: boolean;
  onToggleMask: () => void;
  quotaAutoRefreshMs: QuotaAutoRefreshMs;
  onQuotaAutoRefreshChange: (value: number) => void;
  /** 列表还没拿到时，自动刷新先不让改。 */
  pending: boolean;
  onRefresh: () => void;
  refreshDisabled: boolean;
  refreshSpinning: boolean;
  onAddOAuth: () => void;
  onUpload: () => void;
  onPasteJson: () => void;
  uploading: boolean;
  onGroupOverview: () => void;
  groupOverviewLoading: boolean;
  onOpenConfig: () => void;
  onOpenWarmupPolicy?: () => void;
  /** 选定了某个文件分组、它的模型归属可以改时才有。 */
  modelOwner?: { label: string; onOpen: () => void };
}

const REFRESH_CHOICES: [value: string, label: string | null][] = [
  ["0", null],
  ["60000", "60s"],
  ["300000", "300s"],
];

/** 页头右边：常用的三件（自动刷新、刷新、添加账号）摆出来，导入、总览和各项配置收进「更多」。 */
export function AuthFilesHeaderActions(props: AuthFilesHeaderActionsProps) {
  const { t } = useTranslation();
  const { canWrite, canUseOAuth, canWriteModels } = useAuthFilePermissions();
  return (
    <>
      <MaskToggleButton size="md" masked={props.masked} onToggle={props.onToggleMask} />
      <Select
        variant="ghost"
        disabled={props.pending}
        value={String(props.quotaAutoRefreshMs)}
        onChange={(value) => props.onQuotaAutoRefreshChange(normalizeQuotaAutoRefreshMs(value))}
        aria-label={t("auth_files.quota_auto_refresh")}
        options={REFRESH_CHOICES.map(([value, seconds]) => {
          const label = seconds ?? t("auth_files.quota_refresh_off");
          return {
            value,
            label,
            triggerLabel: (
              <span className="flex min-w-0 items-center gap-1.5">
                <Timer size={14} className="shrink-0 text-sn-label3" aria-hidden="true" />
                {/* 关着的时候只写「关闭」看不出关的是什么。 */}
                <span className="truncate">{seconds ?? t("auth_files.quota_auto_refresh")}</span>
              </span>
            ),
          };
        })}
      />
      <RefreshButton
        onClick={props.onRefresh}
        busy={props.refreshSpinning}
        disabled={props.refreshDisabled}
      />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="secondary">
            {props.uploading ? <BusyIcon /> : null}
            {t("common.more")}
            <ChevronDown size={14} aria-hidden="true" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="min-w-56">
            {canWrite ? (
              <>
                <DropdownMenu.Item disabled={props.uploading} onSelect={props.onUpload}>
                  <Upload size={16} aria-hidden="true" />
                  {t("auth_files.upload_json")}
                </DropdownMenu.Item>
                <DropdownMenu.Item disabled={props.uploading} onSelect={props.onPasteJson}>
                  <ClipboardPaste size={16} aria-hidden="true" />
                  {t("auth_files.paste_json")}
                </DropdownMenu.Item>
                <DropdownMenu.Separator />
              </>
            ) : null}
            <DropdownMenu.Item
              disabled={props.groupOverviewLoading}
              onSelect={props.onGroupOverview}
            >
              <BarChart3 size={16} aria-hidden="true" />
              {t("auth_files.group_overview_button")}
            </DropdownMenu.Item>
            {props.modelOwner && canWriteModels ? (
              <DropdownMenu.Item
                aria-label={t("auth_files.model_owner_group")}
                onSelect={props.modelOwner.onOpen}
              >
                <Layers size={16} aria-hidden="true" />
                {t("auth_files.model_owner_group")}
                <span className="ml-auto max-w-32 truncate pl-3 text-xs text-sn-label3">
                  {props.modelOwner.label}
                </span>
              </DropdownMenu.Item>
            ) : null}
            {props.onOpenWarmupPolicy && canWrite ? (
              <DropdownMenu.Item onSelect={props.onOpenWarmupPolicy}>
                <Zap size={16} aria-hidden="true" />
                {t("antigravity_quota.warmup_policy_title")}
              </DropdownMenu.Item>
            ) : null}
            {canUseOAuth ? (
              <DropdownMenu.Item onSelect={props.onOpenConfig}>
                <Settings2 size={16} aria-hidden="true" />
                {t("auth_files_page.config_menu")}
              </DropdownMenu.Item>
            ) : null}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {canUseOAuth ? (
        <Button variant="primary" onClick={props.onAddOAuth}>
          <Plus size={16} aria-hidden="true" />
          {t("auth_files_page.add_oauth")}
        </Button>
      ) : null}
    </>
  );
}
