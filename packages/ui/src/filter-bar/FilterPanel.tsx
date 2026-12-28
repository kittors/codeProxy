import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { formatInteger } from "@code-proxy/domain";
import { ScrollFade } from "../primitives/ScrollFade";
import { selectCheckboxBox } from "../utils/selectStyles";
import { matchOption, type FilterField, type FilterOption, type FilterRank } from "./filterField";

/** 选项加起来多到要找的时候才给搜索框。 */
const SEARCH_FROM = 9;
/** 一组最多画这么多行；几千个用户、模型时靠输入名字找，不靠往下翻。 */
const MAX_ROWS = 200;
/** 面板高度按最长的一组定，最多这么多行：切换左边的维度时面板不变高变矮。 */
const MAX_VISIBLE = 9;

interface Row {
  field: FilterField;
  /** null 是「全部」那一行。 */
  option: FilterOption | null;
}

/**
 * 筛选面板：左边是能按什么筛，右边是可选的值，选了马上生效。
 * 顶上的搜索框一次搜所有维度：想看 Claude 就直接打 claude，不用先想它算服务商还是模型。
 */
export function FilterPanel({
  fields,
  initialId,
  stacked = false,
  rank,
  selectedOf,
  onPick,
}: {
  fields: readonly FilterField[];
  initialId?: string;
  /** 手机：维度横排在上面，行更高。 */
  stacked?: boolean;
  rank?: FilterRank;
  selectedOf: (field: FilterField) => readonly string[];
  onPick: (field: FilterField, values: string[]) => void;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const [activeId, setActiveId] = useState(initialId ?? fields[0]?.id);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const list = useRef<HTMLDivElement | null>(null);
  const active = fields.find((field) => field.id === activeId) ?? fields[0];
  // 已选的排在最前，只在打开或换维度时排一次：边选边挪位置，手底下的那一行会跑掉。
  const [lead, setLead] = useState<readonly string[]>(() => selectedOf(active));
  const words = query.trim().toLowerCase();
  const rail = fields.length > 1;
  // 选了服务商以后，套餐、状态的选项会跟着变少：开着的面板只长不缩，搜索框也不会突然没了。
  const most = useRef({ rows: 0, options: 0 });
  most.current = {
    rows: Math.max(
      most.current.rows,
      ...fields.map((field) => field.options.length + (field.values ? 0 : 1)),
    ),
    options: Math.max(
      most.current.options,
      fields.reduce((total, field) => total + field.options.length, 0),
    ),
  };
  const longest = most.current.rows;
  const searchable = most.current.options >= SEARCH_FROM;

  const groups = useMemo(() => {
    if (words) {
      return fields
        .map((field) => ({ field, found: field.options.filter((o) => matchOption(o, words)) }))
        .filter(({ found }) => found.length > 0);
    }
    const first = new Set(lead);
    const found =
      active.options.length < SEARCH_FROM || first.size === 0
        ? active.options
        : [...active.options].sort(
            (a, b) => Number(first.has(b.value)) - Number(first.has(a.value)),
          );
    return [{ field: active, found }];
  }, [active, fields, lead, words]);

  const rows = useMemo<Row[]>(
    () =>
      groups.flatMap(({ field, found }) => [
        ...(words || field.values ? [] : [{ field, option: null }]),
        ...found.slice(0, MAX_ROWS).map((option) => ({ field, option })),
      ]),
    [groups, words],
  );
  const at = Math.min(cursor, rows.length - 1);

  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>("[data-cursor]")
      ?.scrollIntoView?.({ block: "nearest" });
  }, [at, rank?.value]);

  const goTo = (field: FilterField) => {
    setActiveId(field.id);
    setLead(selectedOf(field));
    setQuery("");
    setCursor(0);
  };

  const pick = ({ field, option }: Row) => {
    const selected = selectedOf(field);
    if (!option) onPick(field, []);
    else if (selected.includes(option.value)) {
      onPick(
        field,
        selected.filter((value) => value !== option.value),
      );
    } else onPick(field, field.values ? [...selected, option.value] : [option.value]);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && rows.length) {
      event.preventDefault();
      setCursor((at + step + rows.length) % rows.length);
      return;
    }
    if (event.key === "Enter" && rows[at] && !(event.target as Element).closest("button")) {
      event.preventDefault();
      pick(rows[at]);
      return;
    }
    const turn = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (turn && rail && !query) {
      event.preventDefault();
      const index = fields.indexOf(active);
      goTo(fields[(index + turn + fields.length) % fields.length]);
    }
  };

  const listId = `${uid}-list`;
  const rowId = (index: number) => `${uid}-row-${index}`;
  const keys = {
    "aria-controls": listId,
    "aria-activedescendant": rows.length ? rowId(at) : undefined,
  };
  // 只搜出一组、又能多选时，给一个「全选搜到的」。
  const bulk =
    words && groups.length === 1 && groups[0].field.values && groups[0].found.length > 1
      ? groups[0]
      : null;
  const bulkValues = bulk?.found.map((option) => option.value) ?? [];
  const bulkOn =
    bulk !== null && bulkValues.every((value) => selectedOf(bulk.field).includes(value));

  const ranking = rank && groups.some(({ field }) => field.ranked) ? rank : null;

  let index = -1;
  return (
    <div
      className="fb-panel"
      data-stacked={stacked || undefined}
      data-rail={rail || undefined}
      style={{
        "--fb-rows": Math.min(
          MAX_VISIBLE,
          Math.max(longest + (rank ? 1 : 0), rail && !stacked ? fields.length : 0),
        ),
      }}
      onKeyDown={onKeyDown}
    >
      {searchable ? (
        <label className="fb-find">
          <Icon name="search" size={14} />
          <input
            type="search"
            data-autofocus={stacked ? undefined : ""}
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setCursor(0);
            }}
            placeholder={
              rail ? t("filter_bar.search_all") : t("filter_bar.search_in", { name: active.label })
            }
            aria-label={
              rail ? t("filter_bar.search_all") : t("filter_bar.search_in", { name: active.label })
            }
            autoComplete="off"
            {...keys}
          />
        </label>
      ) : null}
      <div className="fb-body">
        {rail ? (
          <div
            role="tablist"
            aria-label={t("filter_bar.filters")}
            aria-orientation={stacked ? "horizontal" : "vertical"}
            className="fb-rail"
          >
            {fields.map((field) => {
              const count = selectedOf(field).length;
              return (
                <button
                  key={field.id}
                  type="button"
                  role="tab"
                  aria-selected={!words && field === active}
                  aria-controls={listId}
                  className="fb-tab"
                  onClick={() => goTo(field)}
                >
                  <span className="min-w-0 truncate">{field.label}</span>
                  {count > 0 ? (
                    <>
                      <i className="fb-dot" aria-hidden="true" />
                      <span className="sr-only">{t("filter_bar.selected", { count })}</span>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="fb-side">
          {ranking ? (
            <div role="group" aria-label={ranking.label} className="fb-rank">
              {ranking.options.map((choice) => (
                <button
                  key={choice.value}
                  type="button"
                  aria-pressed={choice.value === ranking.value}
                  onClick={() => {
                    ranking.onChange(choice.value);
                    setCursor(0);
                  }}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          ) : null}
          <ScrollFade className="fb-list" fadeSize={20}>
            <div
              ref={list}
              key={words ? "found" : active.id}
              id={listId}
              role="listbox"
              aria-label={words ? t("filter_bar.filters") : active.label}
              aria-multiselectable={words ? undefined : Boolean(active.values)}
              tabIndex={searchable ? -1 : 0}
              data-autofocus={searchable ? undefined : ""}
              className="fb-options"
              {...(searchable ? null : keys)}
            >
              {rows.length === 0 ? <p className="fb-none">{t("ui.no_match")}</p> : null}
              {groups.map(({ field, found }) => {
                const selected = selectedOf(field);
                const rest = found.length - MAX_ROWS;
                const shown: (FilterOption | null)[] = found.slice(0, MAX_ROWS);
                if (!words && !field.values) shown.unshift(null);
                return (
                  <div key={field.id} role="group" aria-label={field.label}>
                    {words && rail ? (
                      <p className="fb-group" aria-hidden="true">
                        {field.label}
                      </p>
                    ) : null}
                    {shown.map((option) => {
                      index += 1;
                      const here = index;
                      const on = option ? selected.includes(option.value) : selected.length === 0;
                      const multi = Boolean(field.values);
                      return (
                        <div
                          key={option?.value ?? ""}
                          id={rowId(here)}
                          role="option"
                          aria-selected={on}
                          data-cursor={here === at || undefined}
                          className="fb-option"
                          onMouseDown={(event) => event.preventDefault()}
                          onPointerMove={() => setCursor(here)}
                          onClick={() => pick({ field, option })}
                        >
                          {multi ? (
                            <span className={selectCheckboxBox(on)} aria-hidden="true">
                              {on ? <Icon name="check" size={12} /> : null}
                            </span>
                          ) : null}
                          {option?.icon ? <span className="fb-icon">{option.icon}</span> : null}
                          <span className="min-w-0 flex-1 truncate" title={option?.label}>
                            {option
                              ? option.label
                              : (!field.values && field.allLabel) || t("filter_bar.all")}
                          </span>
                          <OptionCount
                            count={
                              option ? option.count : field.values ? undefined : field.allCount
                            }
                            label={option?.countLabel}
                          />
                          {multi ? null : (
                            <Icon name="check" size={14} className="fb-check" aria-hidden="true" />
                          )}
                        </div>
                      );
                    })}
                    {rest > 0 ? (
                      <p className="fb-none">{t("filter_bar.more", { count: rest })}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </ScrollFade>
          {bulk ? (
            <button
              type="button"
              className="fb-bulk"
              onClick={() => {
                const selected = selectedOf(bulk.field);
                onPick(
                  bulk.field,
                  bulkOn
                    ? selected.filter((value) => !bulkValues.includes(value))
                    : [...new Set([...selected, ...bulkValues])],
                );
              }}
            >
              {t(bulkOn ? "filter_bar.deselect_found" : "filter_bar.select_found", {
                count: bulkValues.length,
              })}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const OptionCount = ({ count, label }: { count?: number; label?: string }) =>
  count === undefined ? null : (
    <span className="flex-none text-xs text-sn-label3 tabular-nums">{label ?? formatInteger(count)}</span>
  );
