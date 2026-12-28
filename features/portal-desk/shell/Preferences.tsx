import { useTranslation } from "react-i18next";
import { ThemeGlyph, useLanguagePreference, useTheme } from "@code-proxy/ui";
import { SegSwitch } from "./SegSwitch";

/** 语言名用它自己的写法：看不懂当前语言的人也找得到自己那一项。 */
const LANGUAGES = [
  { value: "zh-CN", label: "中文" },
  { value: "en", label: "English" },
  { value: "ru", label: "Русский" },
] as const;

/** 手机侧边栏里的语言和外观。选了不关：当场就变，看着合适再走。桌面上它们在顶栏（见 DeskTop）。 */
export function Preferences() {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguagePreference();
  const {
    state: { preference },
    actions: { setMode },
  } = useTheme();
  return (
    <>
      <div className="dk-side-pref">
        <p>{t("language.switch")}</p>
        <SegSwitch
          label={t("language.switch")}
          value={language}
          options={LANGUAGES}
          onChange={setLanguage}
        />
      </div>
      <div className="dk-side-pref">
        <p>{t("theme.switch")}</p>
        <SegSwitch
          label={t("theme.switch")}
          value={preference}
          onChange={(next) => setMode(next)}
          options={[
            { value: "light", label: t("theme.light"), icon: <ThemeGlyph kind="light" size={20} /> },
            { value: "dark", label: t("theme.dark"), icon: <ThemeGlyph kind="dark" size={20} /> },
            { value: "auto", label: t("theme.auto"), icon: <ThemeGlyph kind="auto" size={20} /> },
          ]}
        />
      </div>
    </>
  );
}
