import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export interface DetailUnderlineTabItem<T extends string> {
  value: T;
  label: string;
}

/**
 * 纯正 Satin 极简下划线通栏 Tab 导航：
 * 告别漂浮在左上角的灰底药丸槽，以通栏 1px 底线收口顶栏与正文区，
 * 激活态用流畅滑动的 2px 底部细线表达空间因果（仅动 transform，零 transition-all）。
 */
export function DetailUnderlineTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: readonly DetailUnderlineTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [ink, setInk] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const syncInk = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const activeBtn = list.querySelector<HTMLButtonElement>(`button[data-tab-value="${value}"]`);
    if (!activeBtn) {
      setInk((prev) => (prev.ready ? { left: 0, width: 0, ready: false } : prev));
      return;
    }
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    setInk((prev) =>
      prev.ready && prev.left === left && prev.width === width
        ? prev
        : { left, width, ready: width > 0 },
    );
  }, [value]);

  useLayoutEffect(() => {
    syncInk();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(syncInk);
    observer.observe(list);
    return () => observer.disconnect();
  }, [items, syncInk]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    const currentIndex = items.findIndex((item) => item.value === value);
    if (currentIndex < 0) return;
    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % items.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + items.length) % items.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = items.length - 1;
    const nextItem = items[nextIndex];
    if (!nextItem) return;
    onChange(nextItem.value);
    listRef.current
      ?.querySelector<HTMLButtonElement>(`button[data-tab-value="${nextItem.value}"]`)
      ?.focus();
  };

  return (
    <div className="-mx-5 shrink-0 border-b border-sn-line px-5">
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className="relative flex items-center gap-6 overflow-x-auto scrollbar-hidden"
      >
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              data-tab-value={item.value}
              onClick={() => onChange(item.value)}
              className={[
                "relative inline-flex h-10 shrink-0 items-center whitespace-nowrap text-sm font-medium transition-colors focus-visible:-outline-offset-2",
                active ? "text-sn-label" : "text-sn-label3 hover:text-sn-label2",
              ].join(" ")}
            >
              {item.label}
              {!ink.ready && active ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-sn-accent"
                />
              ) : null}
            </button>
          );
        })}
        {ink.ready ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 origin-left rounded-full bg-sn-accent transition-transform duration-200 ease-[var(--sn-ease-out)] motion-reduce:transition-none"
            style={{
              width: "1px",
              transform: `translateX(${ink.left}px) scaleX(${ink.width})`,
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
