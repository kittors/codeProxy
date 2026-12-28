import { useLayoutEffect, useRef, useState, type ComponentType, type ReactElement, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { DropdownMenu } from "@code-proxy/ui";
import { ChevronDown, MoreHorizontal } from "@code-proxy/ui/icons";
import { useThumb } from "./useThumb";

export interface DeskNavItem<T extends string> {
  id: T;
  label: string;
  /** 手机底部栏放得下的短名字；没有就用 label。 */
  short?: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}

interface DeskNavProps<T extends string> {
  label: string;
  items: readonly DeskNavItem<T>[];
  active: T;
  onChange: (id: T) => void;
}

const SELECTED = '[aria-selected="true"]:not([data-over]), [data-current]';

const thumbKey = (items: readonly DeskNavItem<string>[], active: string) =>
  [active, ...items.map((item) => item.id)].join();

/** 左右方向键在标签之间走，和系统的标签页习惯一致。 */
function moveFocus<T extends string>(
  event: React.KeyboardEvent<HTMLElement>,
  items: readonly DeskNavItem<T>[],
  active: T,
  onChange: (id: T) => void,
) {
  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  const at = items.findIndex((item) => item.id === active);
  const next = items[(at + step + items.length) % items.length];
  onChange(next.id);
  event.currentTarget.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus();
}

/** 放不下的几项收在一个菜单里，桌面导航和手机底部栏共用。 */
function MoreMenu<T extends string>({
  items,
  active,
  onChange,
  side,
  children,
}: Omit<DeskNavProps<T>, "label"> & { side: "top" | "bottom"; children: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" side={side} sideOffset={side === "top" ? 12 : 8} className="min-w-44">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <DropdownMenu.Item
                key={item.id}
                className={item.id === active ? "sn-sel" : undefined}
                onSelect={() => onChange(item.id)}
              >
                <Icon size={16} />
                {item.label}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/**
 * 一行放得下前几个标签。标签多少看账号权限，长短看语言，屏宽断点说不准，所以量出来再定。
 * 「更多」按收进去的最长那一项留位置：选中其中任何一项都不会再挤走别的标签。
 */
function useFit(ref: RefObject<HTMLElement | null>, key: string) {
  const [fit, setFit] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav || typeof ResizeObserver === "undefined") return undefined;
    const tabs = [...nav.querySelectorAll<HTMLElement>('[role="tab"]')];
    const measure = () => {
      const gap = Number.parseFloat(getComputedStyle(nav).columnGap) || 0;
      const chevron = 20;
      const widths = tabs.map((tab) => tab.offsetWidth + gap);
      let count = widths.length;
      let used = widths.reduce((sum, width) => sum + width, -gap);
      while (count > 0 && used > nav.clientWidth) {
        count -= 1;
        const shown = widths.slice(0, count).reduce((sum, width) => sum + width, 0);
        used = shown + Math.max(...widths.slice(count)) - gap + chevron;
      }
      setFit(count);
    };
    const observer = new ResizeObserver(measure);
    for (const node of [nav, ...tabs]) observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, [key, ref]);
  return fit;
}

/** 指到哪，浅底就滑到哪；刚移进来时原地淡入，不从上次停的地方飞过来。 */
function trackHover(event: React.PointerEvent<HTMLElement>) {
  const nav = event.currentTarget;
  const over = event.pointerType === "mouse" ? (event.target as HTMLElement).closest<HTMLElement>("button") : null;
  if (!over || !nav.contains(over)) return;
  nav.toggleAttribute("data-glide", nav.hasAttribute("data-hover"));
  nav.toggleAttribute("data-hover", true);
  nav.style.setProperty("--hx", `${over.offsetLeft}px`);
  nav.style.setProperty("--hw", `${over.offsetWidth}px`);
}
function endHover(event: React.PointerEvent<HTMLElement>) {
  event.currentTarget.removeAttribute("data-hover");
  event.currentTarget.removeAttribute("data-glide");
}

/** 桌面导航：一排字，选中的那块底色滑到当前页。永远一行，放不下的收进「更多」。 */
export function DeskNav<T extends string>({ label, items, active, onChange }: DeskNavProps<T>) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement | null>(null);
  const fit = useFit(ref, items.map((item) => item.id).join());
  const shown = items.slice(0, fit);
  const rest = items.slice(shown.length);
  const restActive = rest.find((item) => item.id === active);
  useThumb(ref, SELECTED, `${thumbKey(items, active)}|${shown.length}`);

  return (
    <div ref={ref} className="dk-nav" data-testid="portal-nav" onPointerOver={trackHover} onPointerLeave={endHover}>
      <span className="dk-nav-ghost" aria-hidden="true" />
      <span className="dk-thumb" aria-hidden="true" />
      <div
        role="tablist"
        aria-label={label}
        className="contents"
        onKeyDown={(event) => moveFocus(event, shown, active, onChange)}
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-id={item.id}
            // 收起来的标签只是看不见，还留在原处：宽度要一直量得到，窗口变宽才知道能不能放回来。
            data-over={index < shown.length ? undefined : ""}
            aria-selected={item.id === active}
            tabIndex={item.id === active || (restActive && index === 0) ? 0 : -1}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {rest.length > 0 ? (
        <MoreMenu items={rest} active={active} onChange={onChange} side="bottom">
          <button type="button" data-current={restActive ? "" : undefined} data-testid="portal-nav-more">
            {restActive?.label ?? t("portal_desk.nav.more")}
            <ChevronDown size={16} />
          </button>
        </MoreMenu>
      ) : null}
    </div>
  );
}

const DOCK_SLOTS = 5;

/** 手机底部栏：最多五格，放不下的收进最后一格「更多」。 */
export function DeskDock<T extends string>({ label, items, active, onChange }: DeskNavProps<T>) {
  const { t } = useTranslation();
  const overflow = items.length > DOCK_SLOTS;
  const shown = overflow ? items.slice(0, DOCK_SLOTS - 1) : items;
  const rest = overflow ? items.slice(DOCK_SLOTS - 1) : [];
  const restActive = rest.find((item) => item.id === active);
  const ref = useRef<HTMLElement | null>(null);
  useThumb(ref, SELECTED, thumbKey(items, active));
  return (
    <nav ref={ref} className="dk-dock" aria-label={label} data-testid="portal-dock">
      <span className="dk-thumb" aria-hidden="true" />
      <div role="tablist" aria-label={label} className="contents" onKeyDown={(event) => moveFocus(event, shown, active, onChange)}>
        {shown.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              data-id={item.id}
              aria-selected={item.id === active}
              aria-label={item.label}
              onClick={() => onChange(item.id)}
            >
              <Icon size={20} />
              <span>{item.short ?? item.label}</span>
            </button>
          );
        })}
      </div>
      {rest.length > 0 ? (
        <MoreMenu items={rest} active={active} onChange={onChange} side="top">
          <button type="button" data-current={restActive ? "" : undefined} data-testid="portal-dock-more">
            {restActive ? <restActive.icon size={20} /> : <MoreHorizontal size={20} />}
            <span>{restActive ? (restActive.short ?? restActive.label) : t("portal_desk.nav.more")}</span>
          </button>
        </MoreMenu>
      ) : null}
    </nav>
  );
}
