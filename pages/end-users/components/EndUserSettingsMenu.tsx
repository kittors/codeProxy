import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button, DropdownMenu } from "@code-proxy/ui";
import { ChevronDown, LayoutGrid, Lock, ShieldCheck } from "@code-proxy/ui/icons";

/**
 * 门户用户页上不常用的入口收在一个菜单里：额度模板、门户设置各是一页，点了就过去；
 * 上游冻结是个弹窗，眼下没有被冻结的才放进菜单（有的话页头另有一个带数字的按钮）。
 */
export function EndUserSettingsMenu({
  onOpenFreezes,
  canReadProfiles,
  canReadPortalSettings,
}: {
  onOpenFreezes?: () => void;
  canReadProfiles: boolean;
  canReadPortalSettings: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (!canReadProfiles && !canReadPortalSettings && !onOpenFreezes) return null;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary">
          {t("end_users.more_settings")}
          <ChevronDown size={14} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="min-w-52">
          {canReadProfiles ? (
            <DropdownMenu.Item onSelect={() => navigate("/access/api-key-permissions")}>
              <ShieldCheck size={16} aria-hidden="true" />
              {t("access_policy.manage_profiles")}
            </DropdownMenu.Item>
          ) : null}
          {canReadPortalSettings ? (
            <DropdownMenu.Item onSelect={() => navigate("/access/portal-settings")}>
              <LayoutGrid size={16} aria-hidden="true" />
              {t("shell.nav_portal_settings")}
            </DropdownMenu.Item>
          ) : null}
          {onOpenFreezes ? (
            <DropdownMenu.Item onSelect={onOpenFreezes}>
              <Lock size={16} aria-hidden="true" />
              {t("access_freeze.toolbar_button")}
            </DropdownMenu.Item>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
