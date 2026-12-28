import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { GridSearchInput } from "../data-grid/DataGridToolbar";
import { CountBadge } from "../feedback/CountBadge";
import { Modal } from "../overlays/Modal";
import { Button } from "../primitives/Button";
import {
  FilterMultiSelect,
  FilterSelect,
  type FilterMultiSelectProps,
  type FilterSelectProps,
} from "./FilterSelect";
import "./filterBar.css";

export type FilterField =
  | ({ id: string; values?: undefined } & Omit<FilterSelectProps, "full">)
  | ({ id: string; value?: undefined } & Omit<FilterMultiSelectProps, "full">);

/** 和 filterBar.css 里 .fb-pill 的三档宽度一致，单位 rem。 */
const PILL_REM = { sm: 7.25, md: 8.75, lg: 10.5 } as const;
const GAP_REM = 0.5;
const SEARCH_REM = 12;
const MORE_REM = 6;
/** 「清除筛选」的位置一直算进去：它一出现就少放一个筛选，看着像筛选自己跑掉了。 */
const RESET_REM = 6;
/** 比这窄就是手机：筛选一律收进按钮，一行里只留搜索框。 */
const PHONE_REM = 34;

const isActive = (field: FilterField): boolean =>
  field.values ? field.values.length > 0 : field.value !== (field.emptyValue ?? "");

const clearField = (field: FilterField) => {
  if (field.values) field.onChange([]);
  else field.onChange(field.emptyValue ?? "");
};

/**
 * 列表上方的筛选条，永远只占一行：前面是页签一类的切换，中间搜索框和各个筛选按钮，后面是工具按钮。
 * 放不下的筛选收进「筛选」按钮（手机上全部收进去），点开是一张表单；有筛选生效时出现「清除」。
 */
export function FilterBar({
  leading,
  search,
  filters = [],
  end,
  onClear,
  className,
}: {
  leading?: ReactNode;
  search?: { value: string; onChange: (value: string) => void; placeholder: string };
  filters?: readonly FilterField[];
  end?: ReactNode;
  /** 一次清掉全部筛选；不传就逐个清。几个筛选合在一个状态里的页面要传，免得互相覆盖。 */
  onClear?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const bar = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const widths = filters.map((field) => PILL_REM[field.width ?? "md"] + GAP_REM);
  const { count: fits, phone } = useFit(bar, widths, Boolean(search));
  const shown = filters.slice(0, fits);
  const folded = filters.slice(fits);
  const foldedActive = folded.filter(isActive).length;
  const active = Boolean(search?.value.trim()) || filters.some(isActive);
  const clear = () => {
    if (onClear) onClear();
    else {
      filters.filter(isActive).forEach(clearField);
      if (search?.value) search.onChange("");
    }
  };

  return (
    <div
      ref={bar}
      role="search"
      className={["fb-bar", className].filter(Boolean).join(" ")}
      data-phone={phone || undefined}
      data-searchless={!search || undefined}
    >
      {leading ? <div className="fb-leading">{leading}</div> : null}
      <div className="fb-main">
        {search ? <GridSearchInput {...search} className="fb-search" /> : null}
        {shown.map((field) => renderField(field))}
        {folded.length > 0 ? (
          <button
            type="button"
            className="sn-btn sn-secondary fb-more"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Icon name="list-filter" size={14} />
            <span>{t("filter_bar.filters")}</span>
            {foldedActive > 0 ? (
              <CountBadge active className="ml-0">
                {foldedActive}
              </CountBadge>
            ) : null}
          </button>
        ) : null}
        {active && !phone ? (
          <button type="button" className="sn-btn sn-ghost fb-reset" onClick={clear}>
            {t("filter_bar.clear")}
          </button>
        ) : null}
      </div>
      {end ? <div className="fb-end">{end}</div> : null}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        dirty={false}
        initialFocus="panel"
        title={t("filter_bar.filters")}
        footerStart={
          active ? (
            <Button variant="ghost" onClick={clear}>
              {t("filter_bar.clear")}
            </Button>
          ) : undefined
        }
        footer={
          <Button variant="primary" onClick={() => setOpen(false)}>
            {t("filter_bar.done")}
          </Button>
        }
      >
        <div className="space-y-4">
          {folded.map((field) => (
            <div key={field.id} className="space-y-1.5">
              <p aria-hidden="true" className="text-xs font-medium text-sn-label2">
                {field.label}
              </p>
              {renderField(field, true)}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

/** full：弹层里一行一个，撑满宽度，名字写在上面，所以没筛时写「全部」。 */
function renderField(field: FilterField, full = false) {
  if (field.values) {
    const { id, value: _none, ...props } = field;
    return <FilterMultiSelect key={id} {...props} full={full} />;
  }
  const { id, values: _none, ...props } = field;
  return <FilterSelect key={id} {...props} full={full} />;
}

/** 一行里放得下几个筛选按钮：按钮宽度是定死的，量一下剩余宽度就知道，不用先画出来再收回去。 */
function useFit(
  bar: { current: HTMLDivElement | null },
  widths: readonly number[],
  hasSearch: boolean,
): { count: number; phone: boolean } {
  const [room, setRoom] = useState({ rem: Infinity, bar: Infinity });
  useLayoutEffect(() => {
    const node = bar.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const width = node.clientWidth / root;
      // 还没排版（隐藏的标签页、测试环境）时当作放得下。
      if (width <= 0) return;
      const beside = [".fb-leading", ".fb-end"].reduce((total, selector) => {
        const side = node.querySelector<HTMLElement>(`:scope > ${selector}`);
        return side ? total + side.offsetWidth / root + 1 : total;
      }, 0);
      setRoom((current) =>
        Math.abs(current.rem - (width - beside)) < 0.05 && current.bar === width
          ? current
          : { rem: width - beside, bar: width },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    for (const child of node.children) observer.observe(child);
    return () => observer.disconnect();
  }, [bar]);

  if (room.bar === Infinity) return { count: widths.length, phone: false };
  if (room.bar < PHONE_REM) return { count: 0, phone: true };
  let left = room.rem - RESET_REM - (hasSearch ? SEARCH_REM + GAP_REM : 0);
  const all = widths.reduce((a, b) => a + b, 0);
  if (all <= left) return { count: widths.length, phone: false };
  left -= MORE_REM + GAP_REM;
  let count = 0;
  for (const width of widths) {
    if (width > left) break;
    left -= width;
    count += 1;
  }
  return { count, phone: false };
}
