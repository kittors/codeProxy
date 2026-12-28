import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { GridSearchInput } from "../data-grid/DataGridToolbar";
import { GridPopover } from "../data-grid/GridPopover";
import { prefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { Modal } from "../overlays/Modal";
import { Button } from "../primitives/Button";
import { ScrollFade } from "../primitives/ScrollFade";
import { FilterPanel } from "./FilterPanel";
import {
  selectedValues,
  writeValues,
  type FilterField,
  type FilterOption,
  type FilterRank,
} from "./filterField";
import "../layout/quiet.css";
import "./filterBar.css";

/** 和 filterBar.css 里的容器查询一致，单位 rem：比这窄就把面板开成底部弹窗。 */
const PHONE_REM = 40;
/** 多选连着点几下只提交最后一次，免得每勾一项就查一遍库。 */
const SETTLE_MS = 350;

/**
 * 列表上方的筛选条：页签、搜索框、一个「筛选」入口，已选的条件跟在后面写成小标签。
 *
 * 不管能按几个维度筛，常驻的只有这一个入口：以前每个维度摆一个下拉框，五六个框排开，
 * 一个都没用上时也占着一整行。只有一个维度时入口直接写它的名字，点开就是选项。
 */
export function FilterBar({
  leading,
  search,
  filters = [],
  rank,
  end,
  onClear,
  className,
}: {
  leading?: ReactNode;
  search?: { value: string; onChange: (value: string) => void; placeholder: string };
  filters?: readonly FilterField[];
  /** 选项右边的数字能换着看（请求数、费用）时传；标了 ranked 的筛选才显示。 */
  rank?: FilterRank;
  end?: ReactNode;
  /** 一次清掉全部筛选；不传就逐个清。几个筛选合在一个状态里的页面要传，免得互相覆盖。 */
  onClear?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const bar = useRef<HTMLDivElement | null>(null);
  const [panel, setPanel] = useState<{
    anchor: HTMLElement;
    only?: string;
    sheet?: boolean;
  } | null>(null);
  const [open, setOpen] = useState(false);
  const { selectedOf, pick, settle, drop } = useSettledValues(filters);
  const optionOf = useSeenOptions(filters);

  const solo = filters.length === 1;
  const chips = filters.filter((field) => solo || selectedOf(field).length > 0);
  const conditions = filters.filter((field) => selectedOf(field).length > 0).length;
  const chipList = useFlip(
    chips.map((field) => `${field.id}:${selectedOf(field)[0] ?? ""}`).join("|"),
  );
  const shown = panel?.only ? filters.filter((field) => field.id === panel.only) : filters;

  const show = (anchor: HTMLElement, only?: string) => {
    const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const width = (bar.current?.clientWidth ?? 0) / root;
    // 还没排版（测试环境）时宽度是 0，当作放得下。
    setPanel({ anchor, only, sheet: !only && width > 0 && width < PHONE_REM });
    setOpen(true);
  };
  const close = () => {
    settle();
    setOpen(false);
  };
  const clear = () => {
    drop();
    if (onClear) onClear();
    else {
      for (const field of filters) if (selectedValues(field).length) writeValues(field, []);
      if (search?.value) search.onChange("");
    }
  };

  const content = panel && shown.length > 0 && (
    <FilterPanel
      key={panel.only ?? ""}
      fields={shown}
      stacked={panel.sheet}
      rank={rank}
      selectedOf={selectedOf}
      onPick={(field, values) => {
        pick(field, values);
        // 单独打开一个单选维度，就是一个菜单：选完就收起。
        if (panel.only && !field.values) close();
      }}
    />
  );

  return (
    <div ref={bar} role="search" className={["fb-bar", className].filter(Boolean).join(" ")}>
      <div className="fb-row">
        {leading ? <div className="fb-leading">{leading}</div> : null}
        {search ? <GridSearchInput {...search} className="fb-search" /> : null}
        {filters.length > 1 ? (
          <button
            type="button"
            className="fb-open"
            aria-haspopup="dialog"
            aria-expanded={open && !panel?.only}
            onClick={(event) => (open ? close() : show(event.currentTarget))}
          >
            <Icon name="list-filter" size={14} />
            <span>{t("filter_bar.filters")}</span>
          </button>
        ) : null}
        {chips.length > 0 ? (
          <ScrollFade axis="x" className="fb-chips">
            <ul ref={chipList} aria-label={solo ? undefined : t("filter_bar.active")}>
              {chips.map((field) => (
                <Chip
                  key={field.id}
                  field={field}
                  selected={selectedOf(field).map((value) => optionOf(field, value))}
                  open={open && panel?.only === field.id}
                  onOpen={(anchor) =>
                    open && panel?.only === field.id ? close() : show(anchor, field.id)
                  }
                  onRemove={() => {
                    drop();
                    writeValues(field, []);
                  }}
                />
              ))}
            </ul>
          </ScrollFade>
        ) : null}
        {conditions + (search?.value.trim() ? 1 : 0) > 1 ? (
          <button type="button" className="fb-reset" onClick={clear}>
            {t("filter_bar.clear")}
          </button>
        ) : null}
        {end ? <div className="fb-end">{end}</div> : null}
      </div>
      {panel?.sheet ? (
        <Modal
          open={open}
          onClose={close}
          size="sm"
          dirty={false}
          initialFocus="panel"
          title={t("filter_bar.filters")}
          footerStart={
            conditions > 0 ? (
              <Button variant="ghost" onClick={clear}>
                {t("filter_bar.clear")}
              </Button>
            ) : undefined
          }
          footer={
            <Button variant="primary" onClick={close}>
              {t("filter_bar.done")}
            </Button>
          }
        >
          {content}
        </Modal>
      ) : (
        <GridPopover
          anchor={panel?.anchor ?? null}
          open={open}
          onClose={close}
          label={panel?.only ? (shown[0]?.label ?? "") : t("filter_bar.filters")}
        >
          {content}
        </GridPopover>
      )}
    </div>
  );
}

/** 一个条件：「服务商 Claude ×」。点名字改，点 × 去掉。没选时（只有一个维度的页面）就是「服务商 ▾」。 */
function Chip({
  field,
  selected,
  open,
  onOpen,
  onRemove,
}: {
  field: FilterField;
  selected: readonly FilterOption[];
  open: boolean;
  onOpen: (anchor: HTMLElement) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [first, ...more] = selected;
  const face = useRef<HTMLButtonElement | null>(null);
  return (
    <li className="fb-chip" data-on={first ? "" : undefined}>
      <button
        ref={face}
        type="button"
        className="fb-face"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => onOpen(event.currentTarget)}
      >
        <span className="fb-name">{field.label}</span>
        {first ? (
          <>
            {first.icon ? <span className="fb-icon">{first.icon}</span> : null}
            <span className="fb-value">{first.label}</span>
            {more.length > 0 ? <span className="fb-plus">+{more.length}</span> : null}
          </>
        ) : (
          <Icon name="chevron-down" size={14} className="fb-chevron" />
        )}
      </button>
      {first ? (
        <button
          type="button"
          className="fb-x"
          aria-label={t("filter_bar.clear_one", { name: field.label })}
          onClick={() => {
            // × 随条件一起消失，焦点交给还在的东西，键盘用户不用从头 Tab。
            const next =
              face.current?.closest("li")?.nextElementSibling?.querySelector("button") ??
              face.current?.closest(".fb-row")?.querySelector<HTMLElement>(".fb-open, .fb-face");
            onRemove();
            next?.focus({ preventScroll: true });
          }}
        >
          <Icon name="x" size={12} />
        </button>
      ) : null}
    </li>
  );
}

/**
 * 多选先记在这里、停手后再交给页面，界面照样立刻跟着变。
 * 同一时间只攒一个维度：页面常把几个筛选放在同一个状态里，两个一起交会互相盖掉。
 */
function useSettledValues(filters: readonly FilterField[]) {
  const [draft, setDraft] = useState<{ id: string; values: string[]; sent: boolean } | null>(null);
  const timer = useRef(0);
  const latest = useRef({ filters, draft });
  latest.current = { filters, draft };

  const send = (current: typeof draft) => {
    window.clearTimeout(timer.current);
    if (!current || current.sent) return;
    const field = latest.current.filters.find((item) => item.id === current.id);
    if (field) writeValues(field, current.values);
  };
  const settle = () => {
    const current = latest.current.draft;
    send(current);
    if (current) setDraft({ ...current, sent: true });
  };
  const drop = () => {
    window.clearTimeout(timer.current);
    setDraft(null);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // 页面收下了就不用再替它记着。页面的状态可能晚一拍（写在地址栏里），所以等它真的变了再放手。
  const field = draft?.sent ? filters.find((item) => item.id === draft.id) : undefined;
  const taken =
    draft?.sent && (!field || selectedValues(field).join("\n") === draft.values.join("\n"));
  useEffect(() => {
    if (taken) setDraft(null);
  }, [taken]);

  return {
    settle,
    drop,
    selectedOf: (item: FilterField) =>
      draft?.id === item.id ? draft.values : selectedValues(item),
    pick: (item: FilterField, values: string[]) => {
      const current = latest.current.draft;
      if (current && current.id !== item.id) send(current);
      if (!item.values) {
        drop();
        writeValues(item, values);
        return;
      }
      window.clearTimeout(timer.current);
      setDraft({ id: item.id, values, sent: false });
      timer.current = window.setTimeout(settle, SETTLE_MS);
    },
  };
}

/** 选中的那一项在换了时间范围之后可能不在选项里了，标签上照旧写它的名字，不退回一串 ID。 */
function useSeenOptions(filters: readonly FilterField[]) {
  const seen = useRef(new Map<string, FilterOption>());
  for (const field of filters) {
    for (const option of field.options) seen.current.set(`${field.id}\n${option.value}`, option);
  }
  return (field: FilterField, value: string): FilterOption =>
    seen.current.get(`${field.id}\n${value}`) ?? { value, label: value };
}

/** 多一个、少一个标签时，其余的滑到新位置，不是瞬间跳过去。 */
function useFlip(key: string) {
  const list = useRef<HTMLUListElement | null>(null);
  const last = useRef(new Map<Element, number>());
  useLayoutEffect(() => {
    const next = new Map<Element, number>();
    for (const child of list.current?.children ?? []) {
      const left = (child as HTMLElement).offsetLeft;
      const was = last.current.get(child);
      if (was !== undefined && was !== left && child.animate && !prefersReducedMotion()) {
        child.animate([{ transform: `translateX(${was - left}px)` }, { transform: "none" }], {
          duration: 220,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        });
      }
      next.set(child, left);
    }
    last.current = next;
  }, [key]);
  return list;
}
