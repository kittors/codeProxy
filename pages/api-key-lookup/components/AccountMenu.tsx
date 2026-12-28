import { useState, type MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import type { EndUser, SavedPortalAccount } from "@code-proxy/api-client";
import { DropdownMenu, GITHUB_PROJECT_URL, GitHubIcon } from "@code-proxy/ui";
import { DeskAvatar, Preferences, SideRow, SideSheet, useIsPhone } from "@features/portal-desk";
import { Check, ChevronRight, KeyRound, LogOut, UserPlus, Users } from "@code-proxy/ui/icons";

interface AccountMenuProps {
  displayName: string;
  portalUser: EndUser | null;
  accounts: SavedPortalAccount[];
  onLogout: () => void;
  onAddAccount: () => void;
  onChangePassword: () => void;
  onSwitchAccount: (accountKey: string) => void;
  suppressFocusRestoreRef: MutableRefObject<boolean>;
}

const nameOf = ({ user }: SavedPortalAccount) => user.display_name || user.username;

/** 顶栏右边的账号，头像加名字。桌面点开是菜单，手机上滑出侧边栏。用 API Key 进来的只能退出。 */
export function AccountMenu(props: AccountMenuProps) {
  return useIsPhone() ? <AccountSheet {...props} /> : <AccountDropdown {...props} />;
}

function AccountSheet({
  displayName,
  portalUser,
  accounts,
  onLogout,
  onAddAccount,
  onChangePassword,
  onSwitchAccount,
}: AccountMenuProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = portalUser?.id ?? displayName;
  const others = accounts.filter((account) => account.user.id !== portalUser?.id);
  /** 先收起再做事：接着弹出来的对话框不会和侧边栏叠在一起。 */
  const then = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  return (
    <>
      <button type="button" aria-haspopup="dialog" data-testid="apikey-lookup-account-menu" className="dk-who" onClick={() => setOpen(true)}>
        <DeskAvatar id={id} />
        <span>{displayName}</span>
      </button>
      <SideSheet
        open={open}
        onClose={() => setOpen(false)}
        title={displayName}
        note={portalUser && portalUser.username !== displayName ? portalUser.username : undefined}
        avatar={<DeskAvatar id={id} size="lg" />}
        end={<SideRow icon={LogOut} label={t("common.logout")} danger onClick={then(onLogout)} />}
      >
        {portalUser ? (
          <>
            {/* 正在用的那个就是最上面的大头像，这里只列能换过去的。 */}
            <div role="group" aria-label={t("apikey_lookup.switch_account")}>
              {others.map((account) => (
                <SideRow
                  key={account.accountKey}
                  lead={<DeskAvatar id={account.user.id} />}
                  label={nameOf(account)}
                  testId={`apikey-lookup-switch-${account.user.id}`}
                  onClick={then(() => onSwitchAccount(account.accountKey))}
                />
              ))}
              <SideRow icon={UserPlus} label={t("apikey_lookup.add_account")} onClick={then(onAddAccount)} />
            </div>
            <SideRow icon={KeyRound} label={t("apikey_lookup.change_password")} onClick={then(onChangePassword)} />
          </>
        ) : null}
      </SideSheet>
    </>
  );
}

function AccountDropdown({
  displayName,
  portalUser,
  accounts,
  onLogout,
  onAddAccount,
  onChangePassword,
  onSwitchAccount,
  suppressFocusRestoreRef,
}: AccountMenuProps) {
  const { t } = useTranslation();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={displayName} data-testid="apikey-lookup-account-menu" className="dk-who">
          <DeskAvatar id={portalUser?.id ?? displayName} />
          <span>{displayName}</span>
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
                        <DeskAvatar id={account.user.id} size="xs" />
                        <span className="min-w-0 flex-1 truncate">{nameOf(account)}</span>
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
          <Preferences inMenu />
          <DropdownMenu.Separator />
          <DropdownMenu.Item onSelect={() => window.open(GITHUB_PROJECT_URL, "_blank", "noopener,noreferrer")}>
            <GitHubIcon size={16} />
            {t("common.github")}
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onLogout} tone="danger">
            <LogOut size={16} />
            {t("common.logout")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
