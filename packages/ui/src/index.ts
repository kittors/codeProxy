export type { SatinIconComponent, SatinIconProps } from "./icons";
export { AnimatedNumber } from "./feedback/AnimatedNumber";
export { NumberFlow, NumberFlowText } from "./feedback/NumberFlow";
export type {
  NumberFlowEffect,
  NumberFlowProps,
  NumberFlowTextProps,
  NumberFlowToken,
} from "./feedback/NumberFlow";
export { EmptyScene } from "./feedback/empty/EmptyScene";
export { EmptyState, type EmptyStateScene } from "./feedback/EmptyState";
export { BusyIcon } from "./feedback/loader/BusyIcon";
export { PageLoader } from "./feedback/loader/PageLoader";
export { SectionLoader } from "./feedback/loader/SectionLoader";
export {
  Skeleton,
  SkeletonGroup,
  SkeletonLines,
  SkeletonRows,
  SkeletonSection,
  SkeletonSettings,
  type SkeletonControl,
} from "./feedback/Skeleton";
export { PageEnter } from "./feedback/PageEnter";
export { StatusTag } from "./feedback/StatusTag";
export type { StatusTagProps, StatusTagTone } from "./feedback/StatusTag";
export { Tag } from "./feedback/Tag";
export type { TagProps, TagSize, TagTone } from "./feedback/Tag";
export { CountBadge } from "./feedback/CountBadge";
export type { CountBadgeProps, CountBadgeTone } from "./feedback/CountBadge";
export { ToastProvider, useToast } from "./feedback/ToastProvider";
export { toast } from "./feedback/toastStore";
export type { ToastAction, ToastOptions } from "./feedback/toastStore";

/* 原生 Satin React 组件统一转出，供全站业务页按需直接使用 */
export {
  Avatar,
  Chip,
  Collapse,
  ContextMenu as SatinContextMenu,
  DatePicker as SatinDatePicker,
  Icon,
  Lightbox as SatinLightbox,
  Menu as SatinMenu,
  Otp as SatinOtp,
  Pager as SatinPager,
  Popconfirm,
  Popover,
  Progress,
  Segmented as SatinSegmented,
  Slider,
  Stepper,
  Steps as SatinSteps,
  Tabs as SatinTabs,
  TagInput,
  Text as SatinText,
  Upload,
} from "satin-ui/react";
export { Table as SatinTable } from "satin-ui/react/table";

export * from "./data-grid";
export { FilterBar } from "./filter-bar/FilterBar";
export type { FilterField, FilterOption, FilterRank } from "./filter-bar/filterField";

export { ChartLegend } from "./charts/ChartLegend";
export {
  CHART_CATEGORICAL,
  chartAxisStyle,
  chartGradient,
  chartPalette,
  chartTooltipStyle,
  chartUsesIdentityColors,
  escapeChartHtml,
  withAlpha,
} from "./charts/chartTheme";
export type { ChartPalette } from "./charts/chartTheme";
export type { ChartLegendItem } from "./charts/ChartLegend";
export { EChart } from "./charts/EChart";
export type { EChartEvents } from "./charts/EChart";
export type { EChartProps, EChartEvents as EChartRendererEvents } from "./charts/EChartRenderer";

export { PageBackground } from "./layout/PageBackground";
export { PageHeader } from "./layout/PageHeader";
export type { PageHeaderProps } from "./layout/PageHeader";
export { SectionHeader } from "./layout/SectionHeader";

export { NavList } from "./navigation/NavList";
export type { NavListGroup, NavListItem } from "./navigation/NavList";
export { resolveMenuIcon } from "./navigation/menuIconMap";
export type { MenuIconComponent, MenuIconProps } from "./navigation/menuIconMap";

export { ConfirmModal } from "./overlays/ConfirmModal";
export { ConfirmHost, confirmDialog } from "./overlays/confirmDialog";
export { DialogIcon, dialogToneClass } from "./overlays/DialogIcon";
export type { DialogIconSize, DialogSemanticTone, DialogTone } from "./overlays/DialogIcon";
export {
  HUES,
  HUE_DOT,
  HUE_GLYPH,
  HUE_HEX,
  HUE_SOFT,
  HUE_SOFT_BASE,
  HUE_SOLID,
  HUE_TILE,
  hueForIcon,
  hueForIconName,
  iconHueClass,
  isNeutralIconName,
  hueHex,
  isHue,
} from "./theme/hues";
export type { Hue } from "./theme/hues";
export { useScrollFade } from "./hooks/useScrollFade";
export { ScrollFade } from "./primitives/ScrollFade";
export { PlanBadge, ProviderTag, brandVars } from "./brand/BrandBadges";
export type { PlanBadgeTier, PlanBadgeVariant } from "./brand/BrandBadges";
export { ModelIcon } from "./brand/ModelIcon";
export type { ModelIconProps, ModelIconSize } from "./brand/ModelIcon";
export {
  GitHubIcon,
  GitHubRepoLink,
  GITHUB_PROJECT_URL,
  GITHUB_PROJECT_SLUG,
  GITHUB_PANEL_URL,
  GITHUB_PANEL_SLUG,
} from "./brand/GitHubRepoLink";
export { DocsLink } from "./brand/DocsLink";
export type { GitHubRepoLinkProps, GitHubRepoLinkVariant } from "./brand/GitHubRepoLink";
export type { ModalSize } from "./overlays/Modal";
export { Drawer } from "./overlays/Drawer";
export { ImagePreviewOverlay } from "./overlays/ImagePreviewOverlay";
export { Modal } from "./overlays/Modal";
export {
  drawerPanelMotion,
  overlayBackdropMotion,
  overlayPanelMotion,
  useOverlayPresence,
} from "./overlays/overlayMotion";
export {
  resolvePortalContainer,
  showTopLayerPopover,
  hideTopLayerPopover,
  notifyTopLayerDialogOpened,
} from "./overlays/portalContainer";
export {
  useSatinFloatingLayer,
  type SatinFloatingAlign,
  type SatinFloatingPlacement,
  type SatinFloatingState,
  type UseSatinFloatingLayerOptions,
} from "./overlays/useSatinFloatingLayer";
export {
  TooltipBubble,
  HoverTooltip,
  OverflowTooltip,
  GlobalIconButtonTooltip,
  TooltipChip,
  TooltipTriggerContext,
} from "./overlays/Tooltip";
export type { TooltipPlacement } from "./overlays/Tooltip";

export { Button, buttonClassName } from "./primitives/Button";
export { RefreshButton } from "./primitives/RefreshButton";
export { Card } from "./primitives/Card";
export { Surface, surface } from "./primitives/Surface";
export type { SurfaceOptions, SurfaceRadius, SurfaceTone } from "./primitives/Surface";
export { Checkbox } from "./primitives/Checkbox";
export {
  EntityCard,
  EntityCardSkeleton,
  entityCardGridClass,
} from "./primitives/EntityCard";
export type { EntityCardProps } from "./primitives/EntityCard";
export { DateTimePicker } from "./primitives/DateTimePicker";
export type { DateTimePickerLabels, DateTimePickerProps } from "./primitives/DateTimePicker";
export { TimePicker } from "./primitives/TimePicker";
export type { TimePickerProps } from "./primitives/TimePicker";
export { DropdownMenu } from "./primitives/DropdownMenu";
export type { DropdownMenuRootProps } from "./primitives/DropdownMenu";
export {
  Form,
  FormField,
  FormLabel,
  FormControl,
  FormDescription,
  FormError,
} from "./primitives/Form";
export type {
  FormProps,
  FormFieldProps,
  FormFieldOrientation,
  FormLabelProps,
  FormControlProps,
  FormDescriptionProps,
  FormErrorProps,
} from "./primitives/Form";
export { TextInput } from "./primitives/Input";
export { CurrentPasswordInput } from "./primitives/CurrentPasswordInput";
export { MultiSelect } from "./primitives/MultiSelect";
export type { MultiSelectOption } from "./primitives/MultiSelect";
export { ScrollArea } from "./primitives/ScrollArea";
export { PageScrollbar } from "./primitives/PageScrollbar";
export { SearchableCheckboxMultiSelect } from "./primitives/SearchableCheckboxMultiSelect";
export type {
  SearchableCheckboxMultiSelectOption,
  SearchableCheckboxMultiSelectProps,
} from "./primitives/SearchableCheckboxMultiSelect";
export { SearchableSelect } from "./primitives/SearchableSelect";
export type { SearchableSelectOption, SearchableSelectProps } from "./primitives/SearchableSelect";
export { Select } from "./primitives/Select";
export type { SelectOption, SelectProps } from "./primitives/Select";
export { Tabs, TabsList, TabsTrigger, TabsContent, type TabsTone } from "./primitives/Tabs";
export { Textarea } from "./primitives/Textarea";
export type { TextareaProps } from "./primitives/Textarea";
export { ToggleSwitch } from "./primitives/ToggleSwitch";
export type { ToggleSwitchProps } from "./primitives/ToggleSwitch";

export { ThemeProvider, useTheme, ThemeToggleButton } from "./theme/ThemeProvider";
export { ThemeGlyph } from "./theme/glyphs";
export type { ThemeMode, ThemePreference } from "./theme/ThemeProvider";
export {
  AppearanceProvider,
  applyAppearanceToDom,
  useAppearance,
  useChartAppearanceKey,
} from "./theme/AppearanceProvider";
export {
  ACCENT_PRESETS,
  APPEARANCE_STORAGE_KEY,
  BAR_THICKNESS_RANGE,
  CONTROL_RADIUS_OPTIONS,
  DEFAULT_APPEARANCE,
  DEFAULT_STATUS_HEX,
  STYLE_PRESETS,
  TEXT_SCALE_RANGE,
  UI_SCALE_RANGE,
  WEIGHT_SHIFTS,
  accentFill,
  accentTokens,
  appearanceAttributes,
  appearanceVars,
  applyStylePreset,
  matchStylePreset,
  normalizeAppearance,
  parseStoredAppearance,
  serializeAppearance,
} from "./theme/appearance";
export type {
  AccentPreset,
  AppearanceAttributes,
  AppearanceSettings,
  BarStyle,
  ChartStyle,
  ControlRadius,
  IconStyle,
  PaletteStyle,
  StatusRole,
  StylePresetId,
} from "./theme/appearance";
export { LanguageSelector, useLanguagePreference } from "./theme/LanguageSelector";

export { useCapsLock } from "./hooks/useCapsLock";
export { useInterval } from "./hooks/useInterval";
export { useLiveNow } from "./hooks/useLiveNow";
export { useLocalStorage } from "./hooks/useLocalStorage";
export { usePrefersReducedMotion } from "./hooks/usePrefersReducedMotion";
export { useResizeLayoutAnimation } from "./hooks/useResizeLayoutAnimation";
export {
  useSensitiveDataMasking,
  SENSITIVE_DATA_MASKING_STORAGE_KEY,
} from "./hooks/useSensitiveDataMasking";

export { copyTextToClipboard } from "./utils/clipboard";
export { CodeBlock } from "./code/CodeBlock";
export { highlightSnippet, TOKEN_CLASS } from "./code/highlightSnippet";
export type { CodeToken, SnippetLanguage, TokenKind } from "./code/highlightSnippet";
export { SecretRevealModal } from "./overlays/SecretRevealModal";
export type { SecretRevealItem } from "./overlays/SecretRevealModal";
export { MaskToggleButton } from "./feedback/MaskToggleButton";
export type { MaskToggleButtonProps } from "./feedback/MaskToggleButton";
export {
  type ControlSize,
  controlHeightBySize,
  controlTextBySize,
  controlPaddingBySize,
  controlSurface,
  controlMultilineSurface,
  controlSurfaceTrigger,
} from "./utils/controlStyles";
export {
  cn,
  floatingPanelSurface,
  getSelectTriggerBase,
  searchableSelectPanel,
  selectCheckboxBox,
  selectEmptyState,
  selectOptionBase,
  selectOptionIdle,
  selectOptionSelected,
  selectSearchInput,
  selectSearchRow,
  selectTextAction,
  selectTriggerState,
} from "./utils/selectStyles";
export {
  DRAWER_ENTER_MS,
  DRAWER_EXIT_MS,
  EASE_IN,
  EASE_OPEN,
  EASE_OUT,
  EASE_POP,
  EASE_SPRING,
  OVERLAY_BACKDROP_ENTER_MS,
  OVERLAY_ENTER_MS,
  OVERLAY_EXIT_MS,
  OVERLAY_NUDGE_MS,
  OVERLAY_PANEL_EXIT_MS,
  OVERLAY_TRANSFORM_ENTER_MS,
} from "./utils/motion";

export { FormSection } from "./forms/FormSection";
export { SettingGroup, SettingRow } from "./forms/SettingRow";
export type { SettingControlWidth } from "./forms/SettingRow";
export { ChoiceCards } from "./forms/ChoiceCards";
export type { ChoiceCardOption } from "./forms/ChoiceCards";
export { Callout } from "./forms/Callout";
export type { CalloutTone } from "./forms/Callout";
export { CopyButton, DetailList } from "./forms/DetailList";
export type { DetailItem } from "./forms/DetailList";
export { SecretValue } from "./forms/SecretValue";
export { CheckboxField } from "./forms/CheckboxField";
export { Step, Steps } from "./forms/Steps";
export type { StepState } from "./forms/Steps";
export { ResultPanel } from "./forms/ResultPanel";
export type { ResultTone } from "./forms/ResultPanel";
export { SegmentedControl } from "./forms/SegmentedControl";
export type { SegmentedOption } from "./forms/SegmentedControl";
export { isValidHost, isValidPort, rules, runRules, useFormValidation } from "./forms/validation";
export type { Rule, ValidationIssue, ValidationSchema } from "./forms/validation";
