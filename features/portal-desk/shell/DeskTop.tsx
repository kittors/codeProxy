import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LogoMark } from "@code-proxy/assets";
import { LanguageSelector, ThemeToggleButton } from "@code-proxy/ui";
import { PhonePreferencesMenu } from "./PhonePreferences";
import { useIsPhone } from "./useDeskSkin";

/**
 * 名字、导航、账号一行放不放得下。标签多少看账号权限，长短看语言（俄语的七个标签要一千多像素），
 * 屏宽断点说不准，所以量出来再决定：放不下时导航落到第二行。
 */
function useStacked() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [stacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const nav = row.querySelector(".dk-nav");
      if (!nav) return setStacked(false);
      const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
      const need = [...row.children].reduce(
        (sum, child) => sum + (child === nav ? nav.scrollWidth : child.getBoundingClientRect().width) + gap,
        -gap,
      );
      setStacked(need > row.clientWidth + 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    measure();
    return () => observer.disconnect();
  });
  return { ref, stacked };
}

/**
 * 顶栏：左边是名字，中间是导航，右边是当前账号（或 Key）、语言、主题。滚动时留在顶上。
 * 手机上语言和主题不占顶栏：有账号菜单就在那里面，没有的页面收进一颗「更多」。
 */
export function DeskTop({
  title,
  testId,
  center,
  compact = false,
  children,
}: {
  title: string;
  testId: string;
  center?: ReactNode;
  /** 手机上顶栏右边放了账号或 Key 时只留图标，标题放不下会被截成一个字。 */
  compact?: boolean;
  children?: ReactNode;
}) {
  const isPhone = useIsPhone();
  const [stuck, setStuck] = useState(false);
  const { ref: rowRef, stacked } = useStacked();
  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className="dk-top" data-stuck={stuck ? "" : undefined} data-testid={testId}>
      <div className="dk-wrap">
        <div ref={rowRef} className="dk-top-row" data-stacked={stacked ? "" : undefined}>
          <span className="dk-brand" data-compact={compact ? "" : undefined}>
            <LogoMark size={28} className="shrink-0" />
            <span>{title}</span>
          </span>
          {center}
          <div className="dk-top-end">
            {children}
            {isPhone ? (
              compact ? null : <PhonePreferencesMenu />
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
