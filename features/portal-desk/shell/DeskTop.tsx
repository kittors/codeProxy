import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LogoMark } from "@code-proxy/assets";
import { LanguageSelector, ThemeToggleButton } from "@code-proxy/ui";
import { PhoneSettings } from "./SideSheet";
import { useIsPhone } from "./useDeskSkin";

/**
 * 滚下去以后给顶栏铺一层玻璃。状态直接写到元素上：滚动途中不该为了一层底色重新渲染顶栏。
 * 铺上和撤掉的位置错开几像素，停在边界上时不会一闪一闪。
 */
function useStuck() {
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    let stuck = false;
    const update = () => {
      const next = window.scrollY > (stuck ? 2 : 10);
      if (next === stuck) return;
      stuck = next;
      ref.current?.toggleAttribute("data-stuck", next);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return ref;
}

/**
 * 顶栏：名字、导航、账号，永远一行。它一直留在屏幕顶上，每多一行都是从内容里拿走的；
 * 导航放不下时自己收进「更多」（见 DeskNav），不换行。
 * 语言和外观在点头像打开的菜单（手机上是侧边栏）里；还没有账号的页面才摆在顶栏上。
 */
export function DeskTop({
  title,
  testId,
  center,
  compact = false,
  onHome,
  children,
}: {
  title: string;
  testId: string;
  center?: ReactNode;
  /** 右边已经有账号或 Key：语言、外观归它的菜单管，手机上名字也只留图标。 */
  compact?: boolean;
  /** 点名字回到首页顶上。手机有底部栏，不需要第二个入口。 */
  onHome?: () => void;
  children?: ReactNode;
}) {
  const isPhone = useIsPhone();
  const headerRef = useStuck();
  const brand = (
    <>
      <LogoMark size={28} className="shrink-0" />
      <span>{title}</span>
    </>
  );
  const brandProps = { className: "dk-brand", "data-compact": compact ? "" : undefined };
  return (
    <header ref={headerRef} className="dk-top" data-testid={testId}>
      <div className="dk-wrap">
        <div className="dk-top-row">
          {onHome && !isPhone ? (
            <button type="button" {...brandProps} onClick={onHome}>
              {brand}
            </button>
          ) : (
            <span {...brandProps}>{brand}</span>
          )}
          {center}
          <div className="dk-top-end">
            {children}
            {compact ? null : isPhone ? (
              <PhoneSettings />
            ) : (
              <>
                <LanguageSelector size="sm" />
                <ThemeToggleButton size="sm" />
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
