import type { MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import type { EndUser, SavedPortalAccount } from "@code-proxy/api-client";
import { DropdownMenu } from "@code-proxy/ui";
import { PhonePreferences } from "@features/portal-desk";
import { Check, ChevronDown, ChevronRight, KeyRound, LogOut, UserPlus, Users } from "@code-proxy/ui/icons";

/** 顶栏右边的账号：切换、改密、加账号、退出，手机上还有语言和外观。用 API Key 进来的没有前三项。 */
export function AccountMenu({
  displayName,
  portalUser,
  accounts,
  onLogout,
  onAddAccount,
  onChangePassword,
  onSwitchAccount,
  suppressFocusRestoreRef,
}: {
  displayName: string;
  portalUser: EndUser | null;
  accounts: SavedPortalAccount[];
  onLogout: () => void;
  onAddAccount: () => void;
  onChangePassword: () => void;
  onSwitchAccount: (accountKey: string) => void;
  suppressFocusRestoreRef: MutableRefObject<boolean>;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={displayName} data-testid="apikey-lookup-account-menu" className="dk-who">
          <span>{displayName}</span>
          <ChevronDown size={14} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="min-w-48"
          data-testid="apikey-lookup-account-menu-content"
          onCloseAutoFocus={(event) => {
            if (!suppressFocusRestoreRef.current) return;
            suppressFocusRestoreRef.current = false;
            event.preventDefault();
          }}
        >
          {portalUser && accounts.length > 1 ? (
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger data-testid="apikey-lookup-switch-account-trigger">
                <Users size={16} />
                <span className="min-w-0 flex-1 truncate text-left">{t("apikey_lookup.switch_account")}</span>
                <ChevronRight size={14} className="ml-auto shrink-0 text-sn-label3" />
              </DropdownMenu.SubTrigger>
              <DropdownMenu.Portal>
                <DropdownMenu.SubContent
                  sideOffset={6}
                  className="min-w-44 space-y-0.5"
                  data-testid="apikey-lookup-switch-account-menu"
                >
                  {accounts.map((account) => {
                    const isCurrent = account.user.id === portalUser.id;
                    return (
                      <DropdownMenu.Item
                        key={account.accountKey}
                        disabled={isCurrent}
                        className={isCurrent ? "sn-sel font-medium text-[var(--sn-label)]" : undefined}
                        data-testid={
                          isCurrent ? "apikey-lookup-current-account" : `apikey-lookup-switch-${account.user.id}`
                        }
                        onClick={(event) => {
                          // 用鼠标选中账号后整页内容都换了，别再把焦点还给触发按钮、留下一圈焦点框；
                          // 键盘操作保留默认的焦点恢复。
                          suppressFocusRestoreRef.current = event.detail > 0;
                        }}
                        onSelect={() => {
                          if (!isCurrent) onSwitchAccount(account.accountKey);
                        }}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {account.user.display_name || account.user.username}
                        </span>
                        {isCurrent ? <Check size={16} className="ml-auto shrink-0" /> : null}
                      </DropdownMenu.Item>
                    );
                  })}
                </DropdownMenu.SubContent>
              </DropdownMenu.Portal>
            </DropdownMenu.Sub>
          ) : null}
          {portalUser ? (
            <>
              <DropdownMenu.Item onSelect={onChangePassword}>
                <KeyRound size={16} />
                {t("apikey_lookup.change_password")}
              </DropdownMenu.Item>
              <DropdownMenu.Item onSelect={onAddAccount}>
                <UserPlus size={16} />
                {t("apikey_lookup.add_account")}
              </DropdownMenu.Item>
              <DropdownMenu.Separator />
            </>
          ) : null}
          <PhonePreferences />
          <DropdownMenu.Item onSelect={onLogout} tone="danger">
            <LogOut size={16} />
            {t("common.logout")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
