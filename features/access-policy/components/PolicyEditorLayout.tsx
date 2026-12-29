import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, CircleAlert } from "@code-proxy/ui/icons";
import {
  CountBadge,
  DialogIcon,
  NavList,
  cn,
  dialogToneClass,
  useScrollFade,
  type NavListGroup,
} from "@code-proxy/ui";

export interface PolicyEditorSection {
  id: string;
  group: string;
  label: string;
  icon: ReactNode;
  /** 导航右侧的小标记（规则数、现在的额度和倍率……）。 */
  badge?: ReactNode;
  /** 这一段有待修改的错误：导航上显示红色提示图标。 */
  invalid?: boolean;
  title: string;
  description?: ReactNode;
  content: ReactNode;
}

/**
 * 策略编辑器整张弹窗的骨架：左侧是贯穿上下的侧栏（标题、正在编辑的对象、分组导航、底部说明），
 * 右侧是当前一段的内容和操作按钮。放进 `Modal hideHeader`，不用弹窗自带的头尾——
 * 头尾横跨两栏时，侧栏只剩中间一截淡底，上下被切断，像一块浮在中间的灰板。
 *
 * 字段一多（资料、模板、额度矩阵、规则、路由、访问范围、速率），一条长表单要滚很久才找得到；
 * 分段后每段一屏，导航上的数字和红点告诉人哪里配了东西、哪里还有错。窄屏导航变成横向滚动条。
 */
export function PolicyEditorLayout({
  icon,
  title,
  subtitle,
  groups,
  sections,
  value,
  onChange,
  ariaLabel,
  related,
  sidebarNote,
  footerStart,
  footer,
}: {
  icon: ReactNode;
  title: string;
  /** 正在编辑的对象（账号名、模板名），写在标题下面。 */
  subtitle?: ReactNode;
  groups: ReadonlyArray<{ id: string; label?: string }>;
  sections: readonly PolicyEditorSection[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  /** 同一个对象的另一张设置（门户设置）：接在导航后面，点了在上面另开一层，这里填的不丢。 */
  related?: { icon: ReactNode; label: string; onClick: () => void };
  /** 侧栏底部的常驻说明（例如「跟随模板「Pro」」「保存后立即生效」）。 */
  sidebarNote?: ReactNode;
  /** 按钮左侧的辅助信息（服务端拒绝的原因）。 */
  footerStart?: ReactNode;
  footer: ReactNode;
}) {
  const { t } = useTranslation();
  const idPrefix = `policy-tab-${useId().replace(/:/g, "")}`;
  const panelId = `${idPrefix}-panel`;
  const navFade = useScrollFade<HTMLElement>({ size: 24 });
  const active = sections.find((section) => section.id === value) ?? sections[0];
  const navGroups: NavListGroup[] = groups
    .map((group) => ({
      id: group.id,
      label: group.label,
      items: sections
        .filter((section) => section.group === group.id)
        .map((section) => ({
          id: section.id,
          label: section.label,
          icon: section.icon,
          badge:
            section.invalid || section.badge ? (
              <span className="flex items-center gap-1">
                {section.badge}
                {section.invalid ? (
                  <CircleAlert size={14} aria-hidden="true" className="text-rose-500 dark:text-rose-400" />
                ) : null}
              </span>
            ) : undefined,
          srHint: section.invalid ? t("access_policy.section_has_errors") : undefined,
        })),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full min-h-0 flex-col sm:flex-row">
      <aside className="flex shrink-0 flex-col border-sn-line max-sm:border-b sm:w-60 sm:border-r">
        <div
          className={
            subtitle
              ? "flex items-start gap-3 px-5 pb-2 pt-5 pr-14 sm:pr-5"
              : "flex items-center gap-3 px-5 pb-2 pt-3 pr-14 sm:pr-5"
          }
        >
          <DialogIcon>{icon}</DialogIcon>
          <div className="min-w-0">
            <h2 className="truncate text-base leading-6 font-semibold tracking-tight text-sn-label">{title}</h2>
            {subtitle ? <p className="truncate text-xs text-sn-label3">{subtitle}</p> : null}
          </div>
        </div>
        <nav ref={navFade.ref} className="min-h-0 sm:flex-1 sm:overflow-y-auto">
          <NavList
            mode="tabs"
            groups={navGroups}
            value={active?.id ?? ""}
            onChange={onChange}
            ariaLabel={ariaLabel}
            idPrefix={idPrefix}
            panelId={panelId}
          />
          {related ? (
            <div className="-mt-3.5 hidden px-3 pb-4 sm:block">
              <button
                type="button"
                onClick={related.onClick}
                className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm text-sn-label2 transition-colors hover:bg-sn-hover hover:text-sn-label"
              >
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-lg [&_svg:is(.lucide,.sn-ic)]:size-[16px]",
                    dialogToneClass("auto", related.icon),
                  )}
                >
                  {related.icon}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{related.label}</span>
                <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-sn-label3" />
              </button>
            </div>
          ) : null}
        </nav>
        {sidebarNote ? (
          <div className="hidden px-5 pb-5 pt-2 text-2xs leading-5 text-sn-label3 sm:block">{sidebarNote}</div>
        ) : null}
      </aside>
      {/* overflow-hidden：分区切换的入场位移（y: 6）不能把内容推出盒子，否则会撑大外层弹窗
          主体的可滚动高度，弹窗随即给整块主体挂上底部渐隐。 */}
      <section
        id={panelId}
        role="tabpanel"
        aria-labelledby={active ? `${idPrefix}-${active.id}` : undefined}
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {active ? <SectionPane key={active.id} section={active} /> : null}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-3 px-6 pb-6 pt-3">
          {footerStart ? <div className="min-w-0 flex-1">{footerStart}</div> : null}
          <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1">{footer}</div>
        </div>
      </section>
    </div>
  );
}

/**
 * 一段的内容区，按分段 key 重新挂载：切换分段时滚动位置回到顶部，滚动渐隐也重新测量。
 * 按钮栏紧贴在下面、中间没有分隔线，内容滚到按钮上方时靠底部渐隐收尾，而不是一刀切断。
 */
function SectionPane({ section }: { section: PolicyEditorSection }) {
  const fade = useScrollFade<HTMLDivElement>({ size: 32 });
  return (
    <div
      ref={fade.ref}
      className="sn-fade-up min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-5"
      onAnimationEnd={fade.measure}
    >
      {/* 右上角是弹窗的关闭按钮，标题区让出位置。 */}
      <header className="mb-5 sm:pr-10">
        <h3 className="text-base leading-6 font-semibold text-sn-label">{section.title}</h3>
        {section.description ? (
          <p className="mt-1 text-xs leading-5 text-sn-label3">{section.description}</p>
        ) : null}
      </header>
      {section.content}
    </div>
  );
}

/** 导航上的数量标记（规则数、路由数）；0 不显示。 */
export function NavCountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <CountBadge className="ml-0 h-5 min-w-5 bg-sn-label/[0.06] px-1.5 dark:bg-white/[0.08]">
      {count}
    </CountBadge>
  );
}
