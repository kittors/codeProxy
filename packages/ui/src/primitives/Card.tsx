import { useEffect, useState, type PropsWithChildren, type ReactNode } from "react";
import { Progress } from "satin-ui/react";
import { useResizeLayoutAnimation } from "../hooks/useResizeLayoutAnimation";
import { surface } from "./Surface";

const LOADING_BAR_DELAY_MS = 300;

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

/**
 * Padding and the matching inner radius, aligned with Satin `.sn-panel` (`rounded-xl`, 12px):
 * children in corners opt in with `rounded-inner` so nested blocks use 8px (`--sn-r-md`).
 */
const PADDING = {
  default: "p-4 [--sn-inner-radius:var(--sn-r-md)]",
  compact: "p-3 [--sn-inner-radius:var(--sn-r-md)]",
  none: "p-0 [--sn-inner-radius:var(--sn-r-lg)]",
} as const;

export function Card({
  title,
  meta,
  description,
  actions,
  loading = false,
  flat = false,
  className,
  bodyClassName,
  padding = "default",
  children,
}: PropsWithChildren<{
  title?: ReactNode;
  /** 标题旁同基线的小注（可选）。 */
  meta?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  loading?: boolean;
  /**
   * A page-level section rather than a card: no fill, edge, shadow or padding.
   *
   * The shell's content area is already the page's panel. A page that wraps all
   * of its content in one more card stacks a second frame inside the first —
   * the extra level the panel used to show on every list page.
   */
  flat?: boolean;
  className?: string;
  bodyClassName?: string;
  padding?: "default" | "compact" | "none";
}>) {
  const reduceMotion = prefersReducedMotion();
  const cardRef = useResizeLayoutAnimation<HTMLElement>(!reduceMotion);
  const [showLoadingBar, setShowLoadingBar] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShowLoadingBar(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setShowLoadingBar(true), LOADING_BAR_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [loading]);

  const hasTitleRow = Boolean(title || meta || actions);
  const hasHeader = Boolean(hasTitleRow || description);

  return (
    <section
      ref={cardRef}
      className={[
        "relative min-w-0",
        flat ? null : surface({ tone: "card", radius: "xl" }),
        "motion-reduce:transition-none motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-out",
        flat ? "p-0" : PADDING[padding],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-busy={loading}
    >
      {hasHeader ? (
        <div className="min-w-0">
          {hasTitleRow ? (
            <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                {title ? (
                  <h3 className="text-base leading-6 font-semibold tracking-tight text-[var(--sn-label)]">
                    {title}
                  </h3>
                ) : null}
                {meta ? (
                  <span className="text-xs leading-4 text-[var(--sn-label3)]">{meta}</span>
                ) : null}
              </div>
              {actions ? (
                <div className="flex shrink-0 items-center gap-2">{actions}</div>
              ) : null}
            </div>
          ) : null}
          {description ? (
            <p
              className={[
                hasTitleRow ? "mt-1" : null,
                "text-xs leading-4 text-[var(--sn-label3)]",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {description}
            </p>
          ) : null}
        </div>
      ) : null}
      <div
        className={[hasHeader ? "mt-3" : null, "min-w-0", bodyClassName].filter(Boolean).join(" ")}
      >
        {children}
      </div>
      {showLoadingBar ? (
        <div
          aria-hidden="true"
          data-card-loading-bar=""
          className="pointer-events-none absolute inset-x-0 top-0 z-10 overflow-hidden rounded-t-[inherit] opacity-50 [--sn-p-fg:var(--sn-label3)]"
        >
          <Progress height={2} className="!rounded-none !bg-transparent" />
        </div>
      ) : null}
    </section>
  );
}
