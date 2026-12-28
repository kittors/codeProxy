import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  BookOpen,
  Bot,
  Box,
  Building2,
  ChartColumn,
  Check,
  ClipboardList,
  Cloud,
  Code2,
  Copyright,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  FileText,
  FolderTree,
  Gauge,
  Globe,
  Grid3X3,
  Home,
  Image,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Menu as MenuIcon,
  Monitor,
  Network,
  Package,
  Puzzle,
  ScrollText,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Terminal,
  UserRound,
  UsersRound,
  Wrench,
  X,
  type SatinIconComponent,
} from "@code-proxy/ui/icons";
import { useTranslation } from "react-i18next";
import {
  EmptyState,
  TextInput,
  cn,
  resolveMenuIcon,
  resolvePortalContainer,
  selectSearchInput,
  selectSearchRow,
  useSatinFloatingLayer,
  iconHueClass,
  ScrollFade,
} from "@code-proxy/ui";


type IconOption = { name: string; icon: SatinIconComponent };

const PICKER_ICONS: IconOption[] = [
  { name: "layout-dashboard", icon: LayoutDashboard },
  { name: "activity", icon: Activity },
  { name: "monitor", icon: Monitor },
  { name: "scroll-text", icon: ScrollText },
  { name: "file-text", icon: FileText },
  { name: "folder-tree", icon: FolderTree },
  { name: "bot", icon: Bot },
  { name: "sparkles", icon: Sparkles },
  { name: "arrow-down-to-line", icon: ArrowDownToLine },
  { name: "store", icon: Store },
  { name: "cpu", icon: Cpu },
  { name: "image", icon: Image },
  { name: "layers", icon: Layers },
  { name: "network", icon: Network },
  { name: "building-2", icon: Building2 },
  { name: "user-round", icon: UserRound },
  { name: "users-round", icon: UsersRound },
  { name: "shield-check", icon: ShieldCheck },
  { name: "settings", icon: Settings },
  { name: "menu", icon: MenuIcon },
  { name: "info", icon: Info },
  { name: "link", icon: Link2 },
  { name: "external-link", icon: ExternalLink },
  { name: "home", icon: Home },
  { name: "search", icon: Search },
  { name: "bell", icon: Bell },
  { name: "book-open", icon: BookOpen },
  { name: "box", icon: Box },
  { name: "package", icon: Package },
  { name: "database", icon: Database },
  { name: "server", icon: Server },
  { name: "cloud", icon: Cloud },
  { name: "globe", icon: Globe },
  { name: "key-round", icon: KeyRound },
  { name: "lock", icon: Lock },
  { name: "gauge", icon: Gauge },
  { name: "chart-column", icon: ChartColumn },
  { name: "clipboard-list", icon: ClipboardList },
  { name: "list", icon: List },
  { name: "layout-grid", icon: LayoutGrid },
  { name: "code-2", icon: Code2 },
  { name: "terminal", icon: Terminal },
  { name: "puzzle", icon: Puzzle },
  { name: "wrench", icon: Wrench },
  { name: "eye", icon: Eye },
  { name: "check", icon: Check },
  { name: "copyright", icon: Copyright },
  { name: "arrow-left", icon: ArrowLeft },
  { name: "arrow-right", icon: ArrowRight },
  { name: "arrow-up", icon: ArrowUp },
  { name: "arrow-down", icon: ArrowDown },
];

export function MenuIconPicker({
  value,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** 由 FormField 注入：让字段标签、说明能关联到输入框。 */
  id?: string;
  /** 输入框的可访问名称；不传时 TextInput 会拿占位文字顶替，读屏只会念「请选择」。 */
  ariaLabel?: string;
  "aria-describedby"?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const isOpen = open && !disabled;
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const icons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PICKER_ICONS;
    return PICKER_ICONS.filter((item) => item.name.includes(q));
  }, [query]);
  const SelectedIcon = resolveMenuIcon(value);

  const floating = useSatinFloatingLayer({
    open: isOpen,
    anchorRef: triggerRef,
    panelRef,
    placement: "bottom",
    align: "start",
    gap: 6,
    margin: 12,
    onClose: () => setOpen(false),
  });

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  return (
    <>
      <div ref={triggerRef} className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <TextInput
            id={id}
            aria-label={ariaLabel}
            aria-describedby={ariaDescribedBy}
            value={value}
            disabled={disabled}
            spellCheck={false}
            className="font-mono"
            placeholder={t("identity_admin.please_select")}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => {
              if (!disabled) setOpen(true);
            }}
            startAdornment={
              value ? (
                <SelectedIcon size={16} className={`text-sn-label3 ${iconHueClass(SelectedIcon)}`} aria-hidden="true" />
              ) : null
            }
            endAdornment={
              value && !disabled ? (
                <button
                  type="button"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-sn-label3 transition-colors hover:bg-sn-hover hover:text-sn-label"
                  aria-label={t("common.clear", { defaultValue: "Clear" })}
                  onClick={() => onChange("")}
                >
                  <X size={14} />
                </button>
              ) : null
            }
          />
        </div>
        <button
          type="button"
          disabled={disabled}
          className="sn-btn sn-secondary sn-ibtn shrink-0"
          aria-label={t("identity_admin.menu_icon_picker")}
          onClick={() => {
            if (disabled) return;
            setOpen((current) => {
              const next = !current;
              if (next) requestAnimationFrame(() => searchInputRef.current?.focus());
              return next;
            });
          }}
        >
          <Grid3X3 size={16} />
        </button>
      </div>

      {floating.mounted && !disabled
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label={t("identity_admin.menu_icon_picker")}
              aria-hidden={floating.isOpen ? undefined : true}
              data-state={floating.isOpen ? "open" : "closed"}
              data-side={floating.side}
              className={cn(
                "sn-pop !z-[9999] overflow-hidden outline-none",
                floating.isOpen ? "sn-open" : null,
                floating.up ? "sn-up" : null,
              )}
              style={{
                top: floating.top,
                left: floating.left,
                width: `min(360px, max(280px, ${floating.anchorWidth}px), calc(100vw - 24px))`,
                transformOrigin: floating.origin,
              }}
            >
              <div className={selectSearchRow}>
                <Search size={14} className="shrink-0 text-[var(--sn-label3)]" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("identity_admin.menu_icon_search")}
                  aria-label={t("identity_admin.menu_icon_search")}
                  className={selectSearchInput}
                />
              </div>
              <ScrollFade className="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto p-2">
                {icons.length === 0 ? (
                  <EmptyState
                    compact
                    scene="search"
                    className="col-span-6"
                    title={t("common.no_results", { defaultValue: "无匹配结果" })}
                  />
                ) : (
                  icons.map((item) => {
                    const Icon = item.icon;
                    const active = value === item.name;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        title={item.name}
                        aria-label={item.name}
                        aria-pressed={active}
                        className={
                          active
                            ? "sn-btn sn-primary sn-lg sn-ibtn !w-full !rounded-lg"
                            : "sn-btn sn-ghost sn-lg sn-ibtn !w-full !rounded-lg text-[var(--sn-label2)]"
                        }
                        onClick={() => {
                          onChange(item.name);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        <Icon size={16} />
                      </button>
                    );
                  })
                )}
              </ScrollFade>
            </div>,
            resolvePortalContainer(triggerRef.current),
          )
        : null}
    </>
  );
}
