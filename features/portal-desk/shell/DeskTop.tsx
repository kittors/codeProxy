import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LogoMark } from "@code-proxy/assets";
import { LanguageSelector, PageScrollbar, ThemeToggleButton } from "@code-proxy/ui";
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

/** 顶栏的高度（desk.css 的 --dk-stick）：整页的滚动条从它下面开始。 */
const TOP_HEIGHT = 56;

/**
 * 顶栏：名字、导航、账号，永远一行。它一直留在屏幕顶上，每多一行都是从内容里拿走的；
 * 导航放不下时自己收进「更多」（见 DeskNav），不换行。
 * 语言和外观在桌面是头像左边的两个图标键；手机顶栏只留头像和名字，它们在点头像滑出的侧边栏里。
 */
export function DeskTop({
  title,
  testId,
  center,
  compact = false,
  onHome,
  lead,
  children,
}: {
  title: string;
  testId: string;
  center?: ReactNode;
  /** 右边已经有账号或 Key：手机上语言、外观归它的侧边栏管，站点名字也只留图标。 */
  compact?: boolean;
  /** 点名字回到首页顶上。手机有底部栏，不需要第二个入口。 */
  onHome?: () => void;
  /** 排在语言、外观左边的：额度小牌平时不显示但占着位，放中间会空出一块。 */
  lead?: ReactNode;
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
    <>
      <PageScrollbar top={TOP_HEIGHT} />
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
              {lead}
              {isPhone ? null : (
                <>
                  <LanguageSelector className="dk-tool" iconOnly iconSize={18} />
                  <ThemeToggleButton className="dk-tool" iconSize={18} />
                </>
              )}
              {children}
              {isPhone && !compact ? <PhoneSettings /> : null}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
