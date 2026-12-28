import "../primitives/triggerTag.css";
import {
  controlHeightBySize,
  controlMultilineSurfaceTrigger,
  controlSurfaceTrigger,
  controlTextBySize,
  type ControlSize,
} from "../utils/controlStyles";

export const cn = (...classes: (string | false | undefined | null)[]) =>
  classes.filter(Boolean).join(" ");

export const getSelectTriggerBase = (
  size: ControlSize = "default",
  shape: "pill" | "multiline" = "pill",
) =>
  [
    "sn-select-trigger inline-flex min-w-0 max-w-full items-center justify-between gap-2 font-normal",
    size === "sm" ? "sn-sm" : size === "lg" ? "sn-lg" : null,
    controlHeightBySize[size],
    controlTextBySize[size],
    shape === "multiline" ? controlMultilineSurfaceTrigger : controlSurfaceTrigger,
  ]
    .filter(Boolean)
    .join(" ");

/**
 * 触发器的展开/禁用态由 `data-state` 与原生 `disabled` 属性驱动（见 controlSurfaceTrigger）。
 */
export const selectTriggerState = (open: boolean) => (open ? "open" : "closed");

/** 紧凑型触发器（分页条的每页条数等）：对齐 Satin `.sn-select.sn-sm > .sn-trigger`。 */
export const selectTriggerChip = [
  "inline-flex h-7 min-w-0 max-w-full items-center justify-center gap-2 rounded-[var(--sn-btn-r)] border border-sn-line-control bg-sn-field px-3 shadow-[var(--sn-field-inset)]",
  "text-xs leading-4 font-normal text-sn-label2 outline-none transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[var(--sn-ease-out)] active:scale-[var(--sn-press)]",
  "hover:border-sn-line-control-hover hover:text-sn-label data-[state=open]:border-sn-line-control-hover data-[state=open]:bg-sn-hover-solid data-[state=open]:text-sn-label",
  "focus-visible:border-sn-focus focus-visible:shadow-[var(--sn-field-inset),0_0_0_3px_var(--sn-ring)]",
  "disabled:cursor-not-allowed disabled:border-sn-line disabled:bg-sn-subtle disabled:text-sn-label-off disabled:shadow-none disabled:active:scale-100",
].join(" ");

/** 幽灵触发器（顶栏里的切换租户）：无边框无底色，跟随 Satin 控件圆角，与顶栏 sm 控件同高（28px）。 */
export const selectTriggerGhost = [
  "inline-flex h-7 min-w-0 max-w-full items-center justify-between gap-2 rounded-[var(--sn-btn-r)] border-0 bg-transparent px-2",
  "text-xs leading-4 font-normal text-sn-label2 outline-none transition-colors duration-150 ease-[var(--sn-ease-out)]",
  "hover:bg-sn-hover hover:text-sn-label data-[state=open]:bg-sn-hover data-[state=open]:text-sn-label",
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
].join(" ");

export const selectChevron =
  "sn-select-chevron ml-auto shrink-0 text-[var(--sn-label3)] transition-transform duration-200 ease-[var(--sn-ease-out-strong)]";

/**
 * 非下拉菜单型浮层（侧栏收起态飞出、建议列表等）共用的 Satin 表面令牌：
 * --sn-menu-bg / --sn-menu-shadow / --sn-menu-r / --sn-menu-pad，与 `.sn-menu` 同一套圆角和留白。
 */
export const floatingPanelSurface =
  "rounded-menu p-[var(--sn-menu-pad)] bg-[var(--sn-menu-bg,var(--sn-overlay))] text-[var(--sn-label)] shadow-[var(--sn-menu-shadow,var(--sn-e1))]";

/** Satin 原生浮层下拉菜单底座（配合 useSatinFloatingLayer + sn-open/sn-up/sn-end 驱动原生微动效）。 */
export const selectPanel = "sn-menu sn-float sn-solid !p-0 overflow-hidden outline-none";

export const searchableSelectPanel = "sn-menu sn-float sn-solid !p-0 flex flex-col overflow-hidden outline-none";

export const selectSearchRow =
  "flex items-center gap-2 border-b border-[var(--sn-line)] px-3 py-2 transition-colors duration-150 focus-within:border-[var(--sn-line-control-hover)] [&:focus-within_svg]:text-[var(--sn-label2)]";

export const selectSearchInput =
  "h-6 w-full bg-transparent text-sm text-[var(--sn-label)] outline-none placeholder:text-[var(--sn-label3)]";

/** 选项：对齐 Satin `.sn-item`（圆角行 + 统一选中柔和底色 + --sn-b-ghost-hover 悬停/高亮反馈）。
 * 不在此写死 items-center，由 @layer satin 默认居中、@layer components 对多行富内容项自动顶对齐。 */
export const selectOptionBase =
  "sn-item flex w-full justify-start gap-2 border-0 text-left text-sm text-[var(--sn-label)] outline-none";

export const selectOptionSelected = "sn-sel font-medium text-[var(--sn-label)]";

export const selectOptionIdle = "text-[var(--sn-label)]";

/** 选中项右侧的对勾。 */
export const selectOptionCheck = "sn-option-check ml-auto flex-none shrink-0 text-[var(--sn-label)]";

/**
 * 多选列表里的 Satin 方形勾选框：实心强调色 + 对勾。
 */
export const selectCheckboxBox = (checked: boolean) =>
  cn(
    "flex h-4 w-4 flex-none shrink-0 items-center justify-center rounded-sm border transition-[background-color,border-color,color,transform] duration-150 ease-[var(--sn-ease-overshoot)]",
    checked
      ? "border-[var(--sn-accent)] bg-[var(--sn-accent)] text-[var(--sn-on-primary)]"
      : "border-[var(--sn-line-control-hover)] bg-[var(--sn-field)]",
  );

/** 浮层里的轻量文字操作（全选、清空、取消）。 */
export const selectTextAction = "sn-btn sn-ghost sn-xs text-[var(--sn-label2)]";

export const selectEmptyState = "px-3 py-3 text-center text-xs text-[var(--sn-label3)]";
