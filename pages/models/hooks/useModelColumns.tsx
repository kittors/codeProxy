import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Edit3, FlaskConical, Power, Trash2 } from "@code-proxy/ui/icons";
import {
  GridRowActions,
  GridTwoLineCell,
  OverflowTooltip,
  StatusTag,
  gridRowActionsColumn,
  type DataGridColumn,
} from "@code-proxy/ui";
import { ModelOwnerTag } from "@features/model-tags";
import { ModelCapabilityBadges } from "../components/ModelCapabilityBadges";
import { ModelVendorIcon as VendorIcon } from "../components/ModelVendorIcon";
import { formatPrice } from "../modelsUtils";
import type { ModelItem } from "../types";

/**
 * 模型库 / 模型配置两张表共用的列。勾选（批量删除）不在这里：表格自己的复选框列负责，
 * 表头全选只管当前可见的行（见 ModelsPage 的 selectable）。
 */
interface UseModelColumnsOptions {
  canDeleteModels: boolean;
  onEditModel: (modelId: string) => void;
  onDeleteModel: (model: ModelItem) => void;
  onToggleEnabled?: (model: ModelItem) => void;
  onTestModel?: (model: ModelItem) => void;
  togglingModelId?: string | null;
}

export function useModelColumns({
  canDeleteModels,
  onEditModel,
  onDeleteModel,
  onToggleEnabled,
  onTestModel,
  togglingModelId = null,
}: UseModelColumnsOptions): DataGridColumn<ModelItem>[] {
  const { t } = useTranslation();

  const actionSlots =
    (onToggleEnabled ? 1 : 0) + (onTestModel ? 1 : 0) + 1 + (canDeleteModels ? 1 : 0);

  return useMemo<DataGridColumn<ModelItem>[]>(
    () => [
      {
        id: "model",
        header: t("models_page.col_model"),
        // 主文字列：吸收宽屏多出来的宽度，窄屏不小于 180。
        width: 288,
        minWidth: 180,
        grow: true,
        className: "align-top",
        cell: (row) => (
          <div className={row.description ? "flex min-w-0 items-start gap-2" : "flex min-w-0 items-center gap-2"}>
            <span className="flex h-5 shrink-0 items-center">
              <VendorIcon modelId={row.id} size={16} />
            </span>
            <GridTwoLineCell
              className="min-w-0 flex-1"
              primary={
                <OverflowTooltip content={row.id} className="block min-w-0 w-full">
                  <span className="block min-w-0 truncate font-medium">{row.id}</span>
                </OverflowTooltip>
              }
              primaryClassName="w-full"
              secondary={
                row.description ? (
                  <OverflowTooltip content={row.description} className="block min-w-0 w-full">
                    <span className="block min-w-0 truncate text-xs text-sn-label3">
                      {row.description}
                    </span>
                  </OverflowTooltip>
                ) : undefined
              }
              secondaryClassName="w-full"
            />
          </div>
        ),
      },
      {
        id: "owner",
        header: t("models_page.col_owner"),
        width: 92,
        minWidth: 92,
        className: "align-top",
        // 归属标签 + 归属方 logo；标签配色（多彩风格下的品牌淡底）由 ModelOwnerTag 统一决定。
        cell: (row) => (
          <div className={row.description ? "flex min-h-9 items-start" : "flex items-center"}>
            {row.owned_by ? <ModelOwnerTag owner={row.owned_by} withLogo /> : <span className="leading-5">-</span>}
          </div>
        ),
      },
      {
        id: "capabilities",
        header: t("models_page.col_capabilities"),
        width: 188,
        minWidth: 188,
        className: "align-top",
        cell: (row) => (
          <div className={row.description ? "flex min-h-9 items-start" : "flex items-center"}>
            <ModelCapabilityBadges model={row} tagClassName="!px-1.5" />
          </div>
        ),
      },
      {
        id: "mode",
        header: t("models_page.col_pricing_mode"),
        width: 104,
        minWidth: 104,
        className: "align-top",
        cell: (row) => (
          <GridTwoLineCell
            className={row.description ? "h-9" : undefined}
            primary={
              row.pricing.mode === "call" ? t("models_page.mode_call") : t("models_page.mode_token")
            }
          />
        ),
      },
      {
        id: "price",
        header: t("models_page.col_price"),
        width: 180,
        minWidth: 160,
        className: "align-top text-xs tabular-nums text-sn-label2",
        cell: (row) => (
          <div className={row.description ? "min-h-9 min-w-0 leading-5 whitespace-normal" : "min-w-0 leading-5 whitespace-normal"}>
            <span className="font-mono leading-5">
              {formatPrice(row, t("models_page.not_priced"))}
            </span>
          </div>
        ),
      },
      {
        id: "status",
        header: t("models_page.col_status"),
        width: 76,
        minWidth: 68,
        align: "center",
        className: "align-top",
        cell: (row) => (
          <div className={row.description ? "flex min-h-9 items-start justify-center" : "flex items-center justify-center"}>
            <StatusTag tone={row.enabled ? "ok" : "neutral"}>
              {row.enabled ? t("models_page.enabled") : t("models_page.disabled")}
            </StatusTag>
          </div>
        ),
      },
      {
        id: "actions",
        header: t("models_page.col_actions"),
        ...gridRowActionsColumn(actionSlots),
        cell: (row) => {
          const toggleLabel = row.enabled
            ? t("models_page.click_disable")
            : t("models_page.click_enable");
          const testLabel = t("models_page.test_model_aria", { model: row.id });
          const editLabel = t("models_page.edit_model_aria", { model: row.id });
          const deleteLabel = t("models_page.delete_model_aria", { model: row.id });
          const isToggling = togglingModelId === row.id;

          return (
            <GridRowActions
              moreLabel={t("common.more_actions")}
              actions={[
                {
                  key: "toggle",
                  label: toggleLabel,
                  icon: <Power size={16} />,
                  visible: Boolean(onToggleEnabled),
                  disabled: isToggling,
                  // 简约风格下用共享 ghost 按钮的中性墨色（启用状态看「状态」列）；
                  // 多彩风格下启用中的开关是绿色，停用的开关悬停时提示红色。
                  className: row.enabled
                    ? "colorful:text-emerald-500 colorful:hover:bg-emerald-50 colorful:dark:text-emerald-400 colorful:dark:hover:bg-emerald-900/20"
                    : "colorful:hover:bg-red-50 colorful:hover:text-red-500 colorful:dark:hover:bg-red-900/20 colorful:dark:hover:text-red-400",
                  onClick: () => onToggleEnabled?.(row),
                },
                {
                  key: "test",
                  label: testLabel,
                  icon: <FlaskConical size={16} />,
                  visible: Boolean(onTestModel),
                  className: "icon-hue:hover:text-sky-600 icon-hue:dark:hover:text-sky-400",
                  onClick: () => onTestModel?.(row),
                },
                {
                  key: "edit",
                  label: editLabel,
                  icon: <Edit3 size={16} />,
                  onClick: () => onEditModel(row.id),
                },
                {
                  key: "delete",
                  label: deleteLabel,
                  icon: <Trash2 size={16} />,
                  visible: canDeleteModels,
                  destructive: true,
                  onClick: () => onDeleteModel(row),
                },
              ]}
            />
          );
        },
      },
    ],
    [actionSlots, canDeleteModels, onDeleteModel, onEditModel, onTestModel, onToggleEnabled, t, togglingModelId],
  );
}
