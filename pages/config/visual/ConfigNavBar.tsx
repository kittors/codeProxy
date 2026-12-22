import { useLayoutEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { initSeg } from "satin-ui";
import { HUE_GLYPH, HUE_SOFT, HUE_SOLID, HUE_TILE, useScrollFade } from "@code-proxy/ui";
import type { ConfigGroupDef, ConfigNavGroupId, ConfigSectionDef, ConfigSectionId } from "./configSchema";

const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");

export interface ConfigGroupTab {
  def: ConfigGroupDef;
  /** 这一组里改过、还没保存的设置数。 */
  modified: number;
  /** 搜索时这一组命中的分区数；不在搜索时为 null。 */
  matches: number | null;
}

/**
 * 顶部的分组页签（基础 / 运行 / 日志与数据 / 高级）。
 *
 * 取代原来页面左侧的纵向分区目录：外壳已经有一列纵向侧边栏，页面里再竖一列目录，
 * 两层纵向菜单并排看着很挤。分组横向排在内容上方，背后的选中底块由 Satin `edgeFrames`
 * 流体滑块驱动（前缘先走、后缘延迟跟上、落定轻压回弹），零 framer-motion 依赖；
 * 有未保存修改的组带一个圆点，搜索时显示命中数。
 */
export function ConfigGroupTabs({
  tabs,
  value,
  panelId,
  idPrefix,
  onChange,
}: {
  tabs: readonly ConfigGroupTab[];
  /** 当前分组；搜索时没有选中的分组（null）。 */
  value: ConfigNavGroupId | null;
  panelId: string;
  idPrefix: string;
  onChange: (id: ConfigNavGroupId) => void;
}) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLDivElement | null>(null);
  const segRef = useRef<ReturnType<typeof initSeg> | null>(null);
  const buttonsRef = useRef<Partial<Record<ConfigNavGroupId, HTMLButtonElement | null>>>({});
  const tabSig = useMemo(() => tabs.map((tab) => tab.def.id).join("\u001f"), [tabs]);
  const activeIdx = value === null ? -1 : tabs.findIndex((tab) => tab.def.id === value);
  const activeIdxRef = useRef(activeIdx);
  activeIdxRef.current = activeIdx;

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return undefined;
    const api = initSeg(el, undefined, activeIdxRef.current, {
      role: "tab",
      controlled: true,
      fitScroll: false,
      keyboard: false,
    });
    segRef.current = api;
    return () => {
      api.destroy();
      if (segRef.current === api) segRef.current = null;
    };
  }, [tabSig]);

  useLayoutEffect(() => {
    segRef.current?.sync(activeIdx, false);
  }, [activeIdx, tabSig]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!forward && !backward) return;
    event.preventDefault();
    const index = Math.max(
      0,
      tabs.findIndex((tab) => tab.def.id === value),
    );
    const next = tabs[(index + (forward ? 1 : -1) + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.def.id);
    buttonsRef.current[next.def.id]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={t("config_ui.groups_label")}
      onKeyDown={onKeyDown}
      className="scrollbar-hidden relative flex h-8 max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-sn-sunken p-1"
    >
      <span
        aria-hidden="true"
        className="sn-thumb pointer-events-none absolute top-1 bottom-1 left-1 z-0 origin-left rounded-[var(--sn-btn-r)] bg-sn-overlay opacity-0 border border-sn-line-control will-change-transform"
      />
      {tabs.map(({ def, modified, matches }) => {
        const selected = def.id === value;
        const Icon = def.icon;
        const focusable = selected || (value === null && def.id === tabs[0]?.def.id);
        return (
          <button
            key={def.id}
            ref={(node) => {
              buttonsRef.current[def.id] = node;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${def.id}`}
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={focusable ? 0 : -1}
            onClick={() => onChange(def.id)}
            className={cn(
              "relative z-[1] flex h-6 shrink-0 items-center gap-1.5 rounded-[var(--sn-btn-r)] pr-3 pl-1 text-sm font-medium transition-colors",
              selected ? "text-sn-label" : "text-sn-label2 hover:text-sn-label",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "relative grid h-5 w-5 shrink-0 place-items-center rounded-md transition-colors [&_svg]:size-3.5",
                selected
                  ? cn("bg-sn-accent-soft text-sn-accent-ink icon-hue:shadow-xs", HUE_SOLID[def.hue])
                  : cn("text-sn-label3", HUE_TILE[def.hue]),
              )}
            >
              <Icon />
            </span>
            <span className="relative">{t(`config_ui.groups.${def.id}`)}</span>
            {matches !== null ? (
              <span
                className={cn(
                  "relative min-w-5 rounded-full px-1.5 text-center text-2xs font-semibold tabular-nums",
                  matches > 0 ? cn("bg-sn-accent-soft text-sn-accent-ink", HUE_SOFT[def.hue]) : "bg-sn-hover text-sn-label3",
                )}
              >
                {matches}
                <span className="sr-only">{t("config_ui.group_matches", { count: matches })}</span>
              </span>
            ) : modified > 0 ? (
              <>
                <span aria-hidden="true" className="relative h-1.5 w-1.5 shrink-0 rounded-full bg-sn-accent colorful:bg-sky-500" />
                <span className="sr-only">{t("config_ui.section_modified")}</span>
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 当前分组里的分区胶囊：点一下滚到对应分区，滚动时高亮跟着走（`aria-current`）。
 * 每个胶囊前是该分区的小图标（图标着色多彩时是分区色相），未选中是阴影描边的中性胶囊；
 * 选中时简约风格换成强调色淡底，多彩风格染成分区色相的淡底；放不下时横向滚动，两端渐隐
 * 提示还有更多。
 */
export function ConfigSectionChips({
  sections,
  active,
  modifiedOf,
  onSelect,
}: {
  sections: readonly ConfigSectionDef[];
  active: ConfigSectionId | null;
  modifiedOf: (id: ConfigSectionId) => number;
  onSelect: (id: ConfigSectionId) => void;
}) {
  const { t } = useTranslation();
  const fade = useScrollFade<HTMLDivElement>({ axis: "x", size: 32 });
  if (sections.length === 0) return null;
  return (
    <nav aria-label={t("config_ui.nav_label")} className="min-w-0">
      {/*
        横向滚动条是裁剪框：首尾胶囊贴着它的左右沿，未选中时画在盒外的 1px 描边会被裁掉一边
        （选中别的分区后第一颗「服务监听」只剩三条边），键盘焦点框（2px + 2px 偏移）上下也会被裁。
        四边各让出 4px：-mx-1 px-1，上下 -my-0.5 py-1 净值仍是原来的 2px，版面不变。
      */}
      <div
        ref={fade.ref}
        className="scrollbar-hidden -mx-1 -my-0.5 flex gap-1.5 overflow-x-auto px-1 py-1"
      >
        {sections.map((section) => {
          const selected = section.id === active;
          const dirty = modifiedOf(section.id) > 0;
          const Icon = section.icon;
          return (
            <button
              key={section.id}
              type="button"
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(section.id)}
              className={cn(
                "sn-btn !h-auto shrink-0 gap-1.5 !rounded-full !border-0 !px-3 !py-1 !text-xs font-medium",
                selected
                  ? cn("!bg-sn-accent-soft !text-sn-accent-ink !shadow-none", HUE_SOFT[section.hue])
                  : "!bg-sn-raised !text-sn-label2 !border !border-sn-line-control hover:!text-sn-label hover:!border-sn-line-control-hover",
              )}
            >
              <Icon size={13} aria-hidden="true" className={cn(!selected && "text-sn-label3", HUE_GLYPH[section.hue])} />
              {t(`config_ui.sections.${section.id}.title`)}
              {dirty ? (
                <>
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-sn-accent colorful:bg-sky-500" />
                  <span className="sr-only">{t("config_ui.section_modified")}</span>
                </>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
