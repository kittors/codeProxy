import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DropdownMenu } from "@code-proxy/ui";
import { KeyRound, LogOut, RefreshCw } from "@code-proxy/ui/icons";
import { DeskAvatar, SideRow, SideSheet, useIsPhone } from "@features/portal-desk";

interface KeyMenuProps {
  displayName: string;
  onSwitchKey: () => void;
  onLogout: () => void;
}

const avatar = (name: string, size: "sm" | "lg") => (
  <DeskAvatar
    id={name}
    name={name}
    size={size}
    icon={<KeyRound size={size === "lg" ? 24 : 16} />}
  />
);

/** 顶栏右边正在看的这把 Key：换一把、退出。桌面点开是菜单，手机上滑出侧边栏。 */
export function KeyMenu({ displayName, onSwitchKey, onLogout }: KeyMenuProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(false);

  if (isPhone) {
    const then = (run: () => void) => () => {
      setOpen(false);
      run();
    };
    return (
      <>
        <button
          type="button"
          aria-haspopup="dialog"
          data-testid="apikey-usage-key-menu"
          className="dk-who"
          onClick={() => setOpen(true)}
        >
          {avatar(displayName, "sm")}
          <span>{displayName}</span>
        </button>
        <SideSheet
          open={open}
          onClose={() => setOpen(false)}
          title={displayName}
          avatar={avatar(displayName, "lg")}
          end={
            <SideRow
              icon={LogOut}
              label={t("apikey_usage.logout")}
              danger
              testId="apikey-usage-logout"
              onClick={then(onLogout)}
            />
          }
        >
          <SideRow
            icon={RefreshCw}
            label={t("apikey_usage.switch_key")}
            testId="apikey-usage-switch-key"
            onClick={then(onSwitchKey)}
          />
        </SideSheet>
      </>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={displayName}
          data-testid="apikey-usage-key-menu"
          className="dk-who"
        >
          {avatar(displayName, "sm")}
          <span>{displayName}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="min-w-44">
          <DropdownMenu.Item data-testid="apikey-usage-switch-key" onSelect={onSwitchKey}>
            <RefreshCw size={16} />
            {t("apikey_usage.switch_key")}
          </DropdownMenu.Item>
          <DropdownMenu.Separator />
          <DropdownMenu.Item data-testid="apikey-usage-logout" onSelect={onLogout}>
            <LogOut size={16} />
            {t("apikey_usage.logout")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
