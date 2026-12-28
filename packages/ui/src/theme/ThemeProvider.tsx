import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Icon as SatinIcon } from "satin-ui/react";
import { resolvePortalContainer } from "../overlays/portalContainer";
import { useSatinFloatingLayer } from "../overlays/useSatinFloatingLayer";
import { cn } from "../utils/selectStyles";
import { ThemeGlyph } from "./glyphs";
import { rememberPress, swapOrigin, swapView } from "./viewSwap";

const THEME_STORAGE_KEY = "code-proxy-admin-theme";
const THEME_TRANSITION_LOCK_CLASS = "theme-transition-lock";
const THEME_TRANSITION_LOCK_RELEASE_MS = 120;

let transitionLockTimer: number | null = null;

export type ThemeMode = "light" | "dark";
export type ThemePreference = ThemeMode | "auto";

interface ThemeContextState {
  state: {
    mode: ThemeMode;
    preference: ThemePreference;
    systemMode: ThemeMode;
  };
  actions: {
    /** 新主题从 `from` 铺开；不给就从刚按下的地方。 */
    setMode: (mode: ThemePreference, from?: Element | null) => void;
    toggle: () => void;
  };
}

const ThemeContext = createContext<ThemeContextState | null>(null);

const THEME_OPTIONS = [
  { value: "light", labelKey: "theme.light" },
  { value: "dark", labelKey: "theme.dark" },
  { value: "auto", labelKey: "theme.auto" },
] as const;

const isThemePreference = (value: unknown): value is ThemePreference =>
  value === "light" || value === "dark" || value === "auto";

const readThemeSnapshot = (): ThemePreference | null => {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemePreference(raw)) {
      return raw;
    }
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed === "object" && parsed !== null) {
      const state = "state" in parsed ? parsed.state : undefined;
      if (typeof state === "object" && state !== null && "theme" in state) {
        const theme = state.theme;
        if (isThemePreference(theme)) return theme;
      }
      if ("theme" in parsed && isThemePreference(parsed.theme)) return parsed.theme;
      if ("mode" in parsed && isThemePreference(parsed.mode)) return parsed.mode;
    }
    return null;
  } catch {
    return null;
  }
};

const resolveSystemTheme = (): ThemeMode => {
  if (typeof window === "undefined") {
    return "light";
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
};

const applyThemeToDom = (mode: ThemeMode): void => {
  if (typeof document === "undefined") {
    return;
  }

  const isDark = mode === "dark";

  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = mode;
  // 显式写入 data-theme="light" | "dark"，避免系统深色 + 应用手选浅色时命中
  // Satin tokens.css 的 @media (prefers-color-scheme: dark) { :root:not([data-theme]) }。
  document.documentElement.setAttribute("data-theme", mode);
};

const persistTheme = (mode: ThemePreference): void => {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore unavailable storage, e.g. hardened browser settings.
  }
};

const lockThemeTransitions = (): void => {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;
  root.classList.add(THEME_TRANSITION_LOCK_CLASS);

  if (transitionLockTimer !== null) {
    window.clearTimeout(transitionLockTimer);
    transitionLockTimer = null;
  }

  // Ensure the transition lock wins in computed styles before color classes change.
  void root.offsetHeight;

  const release = () => {
    transitionLockTimer = window.setTimeout(() => {
      root.classList.remove(THEME_TRANSITION_LOCK_CLASS);
      transitionLockTimer = null;
    }, THEME_TRANSITION_LOCK_RELEASE_MS);
  };

  if (typeof window.requestAnimationFrame !== "function") {
    release();
    return;
  }

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(release);
  });
};

export function ThemeProvider({ children }: PropsWithChildren) {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => readThemeSnapshot() ?? "auto",
  );
  const [systemMode, setSystemMode] = useState<ThemeMode>(() => resolveSystemTheme());
  const mode = preference === "auto" ? systemMode : preference;

  useEffect(() => {
    applyThemeToDom(mode);
    persistTheme(preference);
  }, [mode, preference]);

  // 起点只在用得上时才算；按下的位置要在捕获阶段记，菜单项点完就没了。
  useEffect(() => {
    window.addEventListener("pointerdown", rememberPress, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", rememberPress, { capture: true });
  }, []);

  const setMode = useCallback((next: ThemePreference, from?: Element | null) => {
    const nextSystemMode = resolveSystemTheme();
    const nextMode = next === "auto" ? nextSystemMode : next;
    const apply = () => {
      lockThemeTransitions();
      applyThemeToDom(nextMode);
      persistTheme(next);
      setSystemMode(nextSystemMode);
      setPreferenceState(next);
    };
    // 画面不变（比如浅色换成跟随系统，系统也是浅色）就不必铺一遍。
    if (document.documentElement.classList.contains("dark") === (nextMode === "dark")) apply();
    else swapView(apply, swapOrigin(from));
  }, []);

  const toggle = useCallback(() => {
    setMode(mode === "dark" ? "light" : "dark");
  }, [mode, setMode]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      const next = mediaQuery.matches ? "dark" : "light";
      if (preference !== "auto") {
        setSystemMode(next);
        return;
      }
      // 系统到点自己换的，没有人按过什么：整页淡过去。
      swapView(() => {
        lockThemeTransitions();
        applyThemeToDom(next);
        setSystemMode(next);
      });
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [preference]);

  const value = useMemo<ThemeContextState>(
    () => ({
      state: { mode, preference, systemMode },
      actions: { setMode, toggle },
    }),
    [mode, preference, setMode, systemMode, toggle],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export const useTheme = (): ThemeContextState => {
  const context = use(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
};

export interface ThemeToggleButtonProps {
  className?: string;
  label?: string;
  variant?: "ghost" | "secondary";
  size?: "sm" | "md" | "lg";
  iconSize?: number;
}

const TOGGLE_SIZE_CLASS: Record<NonNullable<ThemeToggleButtonProps["size"]>, string> = {
  sm: "sn-sm",
  md: "",
  lg: "sn-lg",
};

export function ThemeToggleButton({
  className,
  label,
  variant = "ghost",
  size = "md",
  iconSize = 16,
}: ThemeToggleButtonProps) {
  const { t } = useTranslation();
  const {
    state: { preference },
    actions: { setMode },
  } = useTheme();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const floating = useSatinFloatingLayer({
    open,
    anchorRef: triggerRef,
    panelRef: menuRef,
    placement: "bottom",
    align: "end",
    gap: 6,
    margin: 8,
    onClose: (_reason, refocus) => {
      setOpen(false);
      if (refocus) triggerRef.current?.focus({ preventScroll: true });
    },
  });

  const selectedOption = THEME_OPTIONS.find((option) => option.value === preference);
  const buttonLabel = label ?? t("theme.switch");
  const tooltip = `${buttonLabel}: ${t(selectedOption?.labelKey ?? "theme.switch")}`;

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return;
      }
      const panel = menuRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
      if (items.length === 0) return;
      event.preventDefault();
      if (event.key === "Home") {
        items[0]?.focus();
        return;
      }
      if (event.key === "End") {
        items[items.length - 1]?.focus();
        return;
      }
      const cur = items.indexOf(document.activeElement as HTMLElement);
      const nextIdx =
        cur < 0
          ? event.key === "ArrowDown"
            ? 0
            : items.length - 1
          : event.key === "ArrowDown"
            ? (cur + 1 + items.length) % items.length
            : (cur - 1 + items.length) % items.length;
      items[nextIdx]?.focus();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  const handleModeChange = (next: ThemePreference) => {
    setOpen(false);
    setMode(next, triggerRef.current);
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "sn-btn sn-ibtn",
          variant === "secondary" ? "sn-secondary" : "sn-ghost",
          TOGGLE_SIZE_CLASS[size],
          open ? "sn-is-open" : null,
          className,
        )}
        aria-label={buttonLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        data-tip={tooltip}
        data-tip-side="bottom"
      >
        <ThemeGlyph kind={preference} size={iconSize} />
      </button>

      {floating.mounted
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-hidden={floating.isOpen ? undefined : true}
              data-state={floating.isOpen ? "open" : "closed"}
              data-side={floating.side}
              aria-label={buttonLabel}
              className={cn(
                "sn-menu sn-float sn-solid min-w-48 space-y-0.5 outline-none",
                floating.isOpen ? "sn-open" : null,
                floating.up ? "sn-up" : null,
                floating.end ? "sn-end" : null,
              )}
              style={{
                top: floating.top,
                left: floating.left,
                transformOrigin: floating.origin,
              }}
            >
              {THEME_OPTIONS.map(({ value, labelKey }) => {
                const selected = value === preference;
                return (
                  <button
                    key={value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => handleModeChange(value)}
                    className={cn(
                      "sn-item w-full border-0 text-left outline-none",
                      selected ? "sn-sel font-medium" : null,
                    )}
                  >
                    <ThemeGlyph kind={value} />
                    <span className="min-w-0 flex-1 truncate">{t(labelKey)}</span>
                    {selected ? (
                      <span className="sn-chk">
                        <SatinIcon name="check" size={14} />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>,
            resolvePortalContainer(triggerRef.current),
          )
        : null}
    </>
  );
}
