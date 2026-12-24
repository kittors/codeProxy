import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  CountBadge,
  HUE_GLYPH,
  HUE_SOFT,
  HUE_SOLID,
  HUE_TILE,
  Tabs,
  TabsList,
  TabsTrigger,
  useScrollFade,
} from "@code-proxy/ui";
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
    event.currentTarget
      .querySelector<HTMLButtonElement>(`button[data-tab-value="${next.def.id}"]`)
      ?.focus();
  };

  return (
    <Tabs value={value ?? ""} onValueChange={(next) => onChange(next as ConfigNavGroupId)}>
      <TabsList aria-label={t("config_ui.groups_label")} onKeyDown={onKeyDown}>
        {tabs.map(({ def, modified, matches }) => {
          const selected = def.id === value;
          const Icon = def.icon;
          const focusable = selected || (value === null && def.id === tabs[0]?.def.id);
          return (
            <TabsTrigger
              key={def.id}
              value={def.id}
              id={`${idPrefix}-tab-${def.id}`}
              aria-controls={panelId}
              tabIndex={focusable ? 0 : -1}
              className="!pl-1 !pr-3"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-md transition-colors [&_svg]:size-3.5",
                  selected
                    ? cn("bg-sn-accent-soft text-sn-accent-ink icon-hue:shadow-xs", HUE_SOLID[def.hue])
                    : cn("text-sn-label3", HUE_TILE[def.hue]),
                )}
              >
                <Icon />
              </span>
              <span>{t(`config_ui.groups.${def.id}`)}</span>
              {matches !== null ? (
                <CountBadge
                  active={selected}
                  surface="raised"
                  className={cn(
                    "ml-0",
                    matches > 0 && !selected && cn("bg-sn-accent-soft text-sn-accent-ink", HUE_SOFT[def.hue]),
                  )}
                >
                  {matches}
                  <span className="sr-only">{t("config_ui.group_matches", { count: matches })}</span>
                </CountBadge>
              ) : modified > 0 ? (
                <>
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-sn-accent colorful:bg-sky-500" />
                  <span className="sr-only">{t("config_ui.section_modified")}</span>
                </>
              ) : null}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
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
        四边各让出 4px：-mx-1 px-1、py-1，避免描边和焦点框被裁剪。
      */}
      <div
        ref={fade.ref}
        className="scrollbar-hidden -mx-1 -my-1 flex gap-1.5 overflow-x-auto px-1 py-1"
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
                "sn-btn sn-sm shrink-0 gap-1.5 !rounded-full px-3 text-xs font-medium",
                selected
                  ? cn("!bg-sn-accent-soft !text-sn-accent-ink !border-0 !shadow-none", HUE_SOFT[section.hue])
                  : "!bg-sn-raised !text-sn-label2 !border !border-sn-line-control hover:!text-sn-label hover:!border-sn-line-control-hover",
              )}
            >
              <Icon size={14} aria-hidden="true" className={cn(!selected && "text-sn-label3", HUE_GLYPH[section.hue])} />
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
