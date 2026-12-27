import { useState, type ComponentType, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Drawer, useLanguagePreference, useTheme } from "@code-proxy/ui";
import { Settings2 } from "@code-proxy/ui/icons";
import { Icon } from "satin-ui/react";
import { SegSwitch } from "./SegSwitch";

/** 语言名用它自己的写法：看不懂当前语言的人也找得到自己那一项。 */
const LANGUAGES = [
  { value: "zh-CN", label: "中文" },
  { value: "en", label: "English" },
  { value: "ru", label: "Русский" },
] as const;

/** 选了不关侧边栏：语言、明暗当场就变，看着合适再走。 */
function Preferences() {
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
          onChange={setMode}
          options={[
            { value: "light", label: t("theme.light"), icon: <Icon name="sun" size={20} /> },
            { value: "dark", label: t("theme.dark"), icon: <Icon name="moon" size={20} /> },
            { value: "auto", label: t("theme.auto"), icon: <Icon name="monitor" size={20} /> },
          ]}
        />
      </div>
    </>
  );
}

/**
 * 手机上点头像滑出来的侧边栏：上面是谁，中间是能做的事和语言、外观，最底下是退出。
 * 桌面顶栏放得下，用菜单，不用它。往右划可以关。
 */
export function SideSheet({
  open,
  onClose,
  title,
  note,
  avatar,
  children,
  end,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** 名字底下的一行小字。 */
  note?: string;
  avatar?: ReactNode;
  children?: ReactNode;
  /** 沉在最底下的那一项；没有它时面板只有内容那么高。 */
  end?: ReactNode;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      description={note}
      icon={avatar ? <span>{avatar}</span> : undefined}
      dirty={false}
      widthClassName={end ? "dk-side" : "dk-side dk-side-short"}
      bodyClassName="dk-side-body"
    >
      {children}
      <Preferences />
      {end}
    </Drawer>
  );
}

/** 侧边栏里的一行。 */
export function SideRow({
  icon: Glyph,
  lead,
  label,
  danger = false,
  testId,
  onClick,
}: {
  icon?: ComponentType<{ size?: number }>;
  /** 不用图标时放在最前面的东西，比如头像。 */
  lead?: ReactNode;
  label: string;
  danger?: boolean;
  testId?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="dk-side-row"
      data-danger={danger ? "" : undefined}
      data-testid={testId}
      onClick={onClick}
    >
      {Glyph ? <Glyph size={20} /> : lead}
      <span>{label}</span>
    </button>
  );
}

/** 还没有账号的页面（登录、输入 Key）在手机上用这颗键打开语言和外观。 */
export function PhoneSettings() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const title = t("portal_desk.preferences");
  return (
    <>
      <button
        type="button"
        className="dk-icon-btn"
        aria-label={title}
        data-testid="portal-preferences"
        onClick={() => setOpen(true)}
      >
        <Settings2 size={20} />
      </button>
      <SideSheet open={open} onClose={() => setOpen(false)} title={title} />
    </>
  );
}
