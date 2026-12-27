import { useLayoutEffect, useSyncExternalStore, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { formatLeft } from "./quotaFormat";
import { quotaTone, tightestReading, type QuotaReading } from "./quotaReadings";

/*
 * 水箱在不在屏幕上，只有顶栏那一小格读数关心。放在组件外面、由它自己订阅：水箱滚进滚出时
 * 只重画这一格，不会让整个页面在滚动途中重新渲染。
 */
const listeners = new Set<() => void>();
let deckInView = false;

function setDeckInView(next: boolean) {
  if (next === deckInView) return;
  deckInView = next;
  for (const notify of listeners) notify();
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** 水箱所在的页面调用：盯着它有没有滚出屏幕。key 变了就重新找一遍元素。 */
export function useDeckInView(ref: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    setDeckInView(true);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => setDeckInView(entry.isIntersecting), { rootMargin: "-72px 0px 0px" });
    observer?.observe(node);
    return () => {
      observer?.disconnect();
      setDeckInView(false);
    };
  }, [ref, key]);
}

/** 水箱不在屏幕上时，顶栏留一小格读数：看明细时也随时知道还剩多少，点一下回到水箱。 */
export function QuotaChip({
  readings,
  onClick,
}: {
  readings: readonly QuotaReading[];
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const visible = !useSyncExternalStore(subscribe, () => deckInView);
  const reading = tightestReading(readings);
  if (!reading) return null;
  return (
    <button
      type="button"
      className="dk-chip"
      data-tone={quotaTone(reading)}
      data-visible={visible ? "" : undefined}
      data-testid="portal-quota-chip"
      inert={!visible}
      onClick={onClick}
      title={t(`portal_desk.left_title.${reading.period}`)}
    >
      <i className="dk-vial" aria-hidden="true">
        <b style={{ height: `${Math.max(reading.remaining > 0 ? 12 : 0, reading.left * 100)}%` }} />
      </i>
      <span className="sr-only">{t(`portal_desk.left_title.${reading.period}`)} </span>
      {formatLeft(reading.unit, reading.remaining)}
      {reading.unit === "usd" ? null : ` ${t(`portal_desk.unit.${reading.unit}`)}`}
    </button>
  );
}
