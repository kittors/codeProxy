import { useRef, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { DropdownMenu } from "@code-proxy/ui";
import { MoreHorizontal } from "@code-proxy/ui/icons";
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

/** 桌面导航：一条胶囊，选中块滑到当前页。 */
export function DeskNav<T extends string>({ label, items, active, onChange }: DeskNavProps<T>) {
  const ref = useRef<HTMLDivElement | null>(null);

  useThumb(ref, '[aria-selected="true"]', thumbKey(items, active));

  return (
    <div
      ref={ref}
      className="dk-nav"
      role="tablist"
      aria-label={label}
      data-testid="portal-nav"
      onKeyDown={(event) => moveFocus(event, items, active, onChange)}
    >
      <span className="dk-thumb" aria-hidden="true" />
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          data-id={item.id}
          aria-selected={item.id === active}
          tabIndex={item.id === active ? 0 : -1}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

const DOCK_SLOTS = 5;

/** 手机底部栏：最多五格，放不下的收进最后一格「更多」。 */
export function DeskDock<T extends string>({ label, items, active, onChange }: DeskNavProps<T>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const overflow = items.length > DOCK_SLOTS;
  const shown = overflow ? items.slice(0, DOCK_SLOTS - 1) : items;
  const rest = overflow ? items.slice(DOCK_SLOTS - 1) : [];
  const restActive = rest.find((item) => item.id === active);
  const ref = useRef<HTMLElement | null>(null);
  useThumb(ref, '[aria-selected="true"], [data-current]', thumbKey(items, active));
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
        <DropdownMenu.Root open={open} onOpenChange={setOpen}>
          <DropdownMenu.Trigger asChild>
            <button type="button" data-current={restActive ? "" : undefined} data-testid="portal-dock-more">
              {restActive ? <restActive.icon size={20} /> : <MoreHorizontal size={20} />}
              <span>{restActive ? (restActive.short ?? restActive.label) : t("portal_desk.nav.more")}</span>
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" side="top" sideOffset={12} className="min-w-44">
              {rest.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenu.Item key={item.id} onSelect={() => onChange(item.id)}>
                    <Icon size={16} />
                    {item.label}
                  </DropdownMenu.Item>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : null}
    </nav>
  );
}
