import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DropdownMenu, useLanguagePreference, useTheme, type ThemePreference } from "@code-proxy/ui";
import { MoreHorizontal } from "@code-proxy/ui/icons";
import { Icon } from "satin-ui/react";
import { useIsPhone } from "./useDeskSkin";
import { useThumb } from "./useThumb";

/** 语言名用它自己的写法：看不懂当前语言的人也找得到自己那一项。 */
const LANGUAGES = [
  { value: "zh-CN", label: "中文" },
  { value: "en", label: "English" },
  { value: "ru", label: "Русский" },
] as const;

/** 菜单里的一排小开关。选了不关菜单：语言、明暗当场就变，看着合适再走。 */
function MenuSwitch<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useThumb(ref, '[aria-checked="true"]', value);
  return (
    <div className="dk-menu-pref">
      <p>{label}</p>
      <div ref={ref} className="dk-menu-switch" aria-label={label}>
        <span className="dk-thumb" aria-hidden="true" />
        <DropdownMenu.RadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((option) => (
            <DropdownMenu.RadioItem
              key={option.value}
              value={option.value}
              aria-label={option.icon ? option.label : undefined}
              onSelect={(event) => event.preventDefault()}
            >
              {option.icon ?? option.label}
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </div>
    </div>
  );
}

function PreferenceSwitches() {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguagePreference();
  const {
    state: { preference },
    actions: { setMode },
  } = useTheme();
  return (
    <>
      <MenuSwitch label={t("language.switch")} value={language} options={LANGUAGES} onChange={setLanguage} />
      <MenuSwitch<ThemePreference>
        label={t("theme.switch")}
        value={preference}
        onChange={setMode}
        options={[
          { value: "light", label: t("theme.light"), icon: <Icon name="sun" size={16} /> },
          { value: "dark", label: t("theme.dark"), icon: <Icon name="moon" size={16} /> },
          { value: "auto", label: t("theme.auto"), icon: <Icon name="monitor" size={16} /> },
        ]}
      />
    </>
  );
}

/** 放进账号（或 Key）菜单的语言、外观两排开关。只有手机上出现，桌面顶栏自己有那两颗键。 */
export function PhonePreferences() {
  if (!useIsPhone()) return null;
  return (
    <>
      <PreferenceSwitches />
      <DropdownMenu.Separator />
    </>
  );
}

/** 还没有账号菜单的页面（登录、输入 Key）在手机上用这颗键打开语言和外观。 */
export function PhonePreferencesMenu() {
  const { t } = useTranslation();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="dk-icon-btn" aria-label={t("portal_desk.preferences")} data-testid="portal-preferences">
          <MoreHorizontal size={18} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8}>
          <PreferenceSwitches />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
