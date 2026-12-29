import { Suspense, lazy, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar, Icon } from "satin-ui/react";
import { identityApi } from "@code-proxy/api-client";
import { DropdownMenu, useTheme, useToast } from "@code-proxy/ui";
import type { AccountNames } from "@features/identity-rules";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { sidebarFadeClass, SidebarRowLabel } from "./sidebarRow";
import { useAccountIdentity } from "./useShellNav";

/** 很少有人点开，不放进入口包。 */
const AccountProfileModal = lazy(() =>
  import("@features/identity-rules/AccountProfileModal").then((mod) => ({
    default: mod.AccountProfileModal,
  })),
);

/**
 * Satin 账号头像：遵循 Satin 规范，摒弃单调文字字母头像，采用 `<Avatar />` 稳定几何预设头像
 * 与右下角在线状态点，尺寸按侧栏与菜单场景自动适配。
 */
export function AccountAvatar({
  initials,
  name,
  size = "md",
}: {
  initials: string;
  name?: string;
  size?: "md" | "lg";
}) {
  return (
    <span
      data-sidebar-account-avatar="true"
      className="inline-flex shrink-0 items-center justify-center [--sn-av-ring:var(--sn-side-bg)]"
    >
      <Avatar name={name || initials} size={size === "lg" ? 34 : 26} online decorative />
    </span>
  );
}

/**
 * 侧边栏底部的账号入口：使用 Satin 头像与纯 Satin DropdownMenu（零 Radix 依赖）。
 */
export function AccountMenu({
  onLogout,
  collapsed = false,
}: {
  onLogout: () => void;
  collapsed?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const can = auth?.can ?? (() => true);
  const account = useAccountIdentity();
  const {
    state: { mode },
    actions: { toggle },
  } = useTheme();

  const { notify } = useToast();
  const user = auth?.state.principal?.user;
  const [profile, setProfile] = useState<AccountNames | null>(null);
  const [profileUsed, setProfileUsed] = useState(false);
  const saveProfile = async (changes: Partial<AccountNames> & { current_password?: string }) => {
    if (!user) return;
    await identityApi.updateOwnProfile({ ...changes, version: user.version });
    setProfile(null);
    notify({ type: "success", message: t("identity_admin.account_renamed") });
    await auth?.actions.restore();
  };

  const handleLogout = () => {
    navigate("/login", { replace: true, viewTransition: true });
    onLogout();
  };

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label={account.name}
            data-tooltip={collapsed ? account.name : undefined}
            data-tooltip-placement="right"
            className="relative flex h-[40px] w-full min-w-0 items-center rounded-lg text-left outline-none transition-[background-color,scale] duration-150 ease-[var(--sn-ease-out)] hover:bg-[var(--sn-fill-hover)] active:scale-[0.98] data-[state=open]:bg-[var(--sn-fill-hover)]"
          >
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center">
              <AccountAvatar initials={account.initials} name={account.name} />
            </span>
            <SidebarRowLabel collapsed={collapsed} trailingSpace>
              <span className="block truncate text-sm font-medium text-[var(--sn-label)]">
                {account.name}
              </span>
              <span className="mt-0.5 block truncate text-xs text-[var(--sn-label3)]">
                {account.tenant}
              </span>
            </SidebarRowLabel>
            <Icon
              name="chevrons-up-down"
              size={14}
              className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sn-label3)] ${sidebarFadeClass(collapsed)}`}
            />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            data-sidebar-account-menu="true"
            side={collapsed ? "right" : "top"}
            align={collapsed ? "end" : "start"}
            sideOffset={collapsed ? 10 : 6}
            collisionPadding={8}
            className="w-64"
          >
            <div className="flex items-center gap-3 px-2 py-2 [--sn-av-ring:var(--sn-overlay)]">
              <AccountAvatar initials={account.initials} name={account.name} size="lg" />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-sm font-semibold text-[var(--sn-label)]">
                  {account.name}
                </div>
                <div className="mt-0.5 truncate text-xs text-[var(--sn-label3)]">
                  {account.tenant}
                </div>
              </div>
            </div>
            <DropdownMenu.Separator />
            {user && auth?.state.principal?.account_profiles ? (
              <DropdownMenu.Item
                onSelect={() => {
                  setProfileUsed(true);
                  setProfile(user);
                }}
              >
                <Icon name="user" size={16} />
                {t("identity_admin.my_account")}
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Item onSelect={() => navigate("/change-password", { viewTransition: true })}>
              <Icon name="shield" size={16} />
              {t("identity_admin.change_password")}
            </DropdownMenu.Item>
            {can("system.config.read") ? (
              <DropdownMenu.Item onSelect={() => navigate("/system/config", { viewTransition: true })}>
                <Icon name="settings" size={16} />
                {t("shell.nav_config")}
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Item onSelect={toggle}>
              <Icon name={mode === "dark" ? "sun" : "moon"} size={16} />
              {mode === "dark" ? t("theme.switch_to_light") : t("theme.switch_to_dark")}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item tone="danger" onSelect={handleLogout}>
              <Icon name="log-out" size={16} />
              {t("shell.logout_button")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {profileUsed ? (
        <Suspense fallback={null}>
          <AccountProfileModal
            account={profile}
            own
            onSubmit={saveProfile}
            onClose={() => setProfile(null)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
