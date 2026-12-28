import { useTranslation } from "react-i18next";
import { useLanguagePreference, useTheme } from "@code-proxy/ui";
import { Icon } from "satin-ui/react";
import { SegSwitch } from "./SegSwitch";

/** 语言名用它自己的写法：看不懂当前语言的人也找得到自己那一项。 */
const LANGUAGES = [
  { value: "zh-CN", label: "中文" },
  { value: "en", label: "English" },
  { value: "ru", label: "Русский" },
] as const;

/**
 * 语言和外观。手机上在侧边栏里，桌面在头像的菜单里，都不占顶栏。
 * 选了不关：当场就变，看着合适再走。
 */
export function Preferences({ inMenu = false }: { inMenu?: boolean }) {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguagePreference();
  const {
    state: { preference },
    actions: { setMode },
  } = useTheme();
  const size = inMenu ? 16 : 20;
  return (
    <>
      <div className="dk-side-pref" data-menu={inMenu ? "" : undefined}>
        {inMenu ? null : <p>{t("language.switch")}</p>}
        <SegSwitch
          label={t("language.switch")}
          value={language}
          options={LANGUAGES}
          onChange={setLanguage}
          inMenu={inMenu}
        />
      </div>
      <div className="dk-side-pref" data-menu={inMenu ? "" : undefined}>
        {inMenu ? null : <p>{t("theme.switch")}</p>}
        <SegSwitch
          label={t("theme.switch")}
          value={preference}
          onChange={setMode}
          inMenu={inMenu}
          options={[
            { value: "light", label: t("theme.light"), icon: <Icon name="sun" size={size} /> },
            { value: "dark", label: t("theme.dark"), icon: <Icon name="moon" size={size} /> },
            { value: "auto", label: t("theme.auto"), icon: <Icon name="monitor" size={size} /> },
          ]}
        />
      </div>
    </>
  );
}
