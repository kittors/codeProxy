import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Edit3, FlaskConical, Lock, Power, Trash2 } from "@code-proxy/ui/icons";
import {
  GRID_WIDTH,
  GridRowActions,
  GridTwoLineCell,
  HoverTooltip,
  OverflowTooltip,
  StatusTag,
  Tag,
  gridRowActionsColumn,
  type DataGridColumn,
} from "@code-proxy/ui";
import { hasVendorIcon } from "@code-proxy/assets";
import { formatModelPriceAmount, hasModelPricing } from "@features/model-availability";
import { getModelVendorKey } from "@features/model-tags";
import { ModelCapabilityBadges } from "../components/ModelCapabilityBadges";
import { ModelVendorIcon as VendorIcon } from "../components/ModelVendorIcon";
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
        skeleton: "icon",
        header: t("models_page.col_model"),
        // 主文字列：吸收宽屏多出来的宽度，窄屏不小于 204。
        width: 312,
        minWidth: 204,
        grow: true,
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={
                hasVendorIcon(row.id)
                  ? "flex size-5 shrink-0 items-center justify-center"
                  : "flex size-5 shrink-0 items-center justify-center rounded-md bg-sn-label/[0.06] text-2xs font-semibold leading-none text-sn-label3 dark:bg-white/[0.08]"
              }
              aria-hidden="true"
            >
              {hasVendorIcon(row.id) ? (
                <VendorIcon modelId={row.id} size={16} />
              ) : (
                row.id.trim().charAt(0).toUpperCase() || "M"
              )}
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
        skeleton: "pill",
        header: t("models_page.col_owner"),
        width: 92,
        minWidth: 92,
        // 归属标签与能力标签统一使用 Tag（多彩风格保留品牌淡底）。
        cell: (row) => {
          const owner = row.owned_by;
          if (!owner) {
            return (
              <div className="flex items-center">
                <span className="leading-5">—</span>
              </div>
            );
          }
          const vendorKey = getModelVendorKey(owner);
          const brandId = vendorKey === "other" ? owner : vendorKey;
          return (
            <div className="flex items-center">
              <Tag tone="brand" vendor={brandId} className="max-w-full">
                {hasVendorIcon(brandId) ? <VendorIcon modelId={brandId} size={12} /> : null}
                <span className="min-w-0 truncate">{owner}</span>
              </Tag>
            </div>
          );
        },
      },
      {
        id: "capabilities",
        skeleton: "pill",
        header: t("models_page.col_capabilities"),
        width: 164,
        minWidth: 164,
        cell: (row) => (
          <div className="flex items-center">
            <ModelCapabilityBadges model={row} tagClassName="!px-1.5" />
          </div>
        ),
      },
      {
        id: "mode",
        header: t("models_page.col_pricing_mode"),
        width: 136,
        minWidth: 104,
        cell: (row) => (
          <span className="whitespace-nowrap leading-5">
            {row.pricing.mode === "call" ? t("models_page.mode_call") : t("models_page.mode_token")}
          </span>
        ),
      },
      {
        id: "price",
        skeleton: "two-line",
        header: t("models_page.col_price"),
        width: 180,
        minWidth: 160,
        className: "tabular-nums text-sn-label2",
        cell: (row) => {
          const pricing = row.pricing;
          if (pricing.mode === "call") {
            return pricing.pricePerCall > 0 ? (
              <span className="whitespace-nowrap text-xs leading-5 text-sn-label2">
                {t("models_page.price_per_call_short", { price: formatModelPriceAmount(pricing.pricePerCall) })}
              </span>
            ) : (
              <span className="text-xs leading-5 text-sn-label3">{t("models_page.not_priced")}</span>
            );
          }
          if (!hasModelPricing(pricing)) {
            return <span className="text-xs leading-5 text-sn-label3">{t("models_page.not_priced")}</span>;
          }
          const primary = `$${formatModelPriceAmount(pricing.inputPricePerMillion)} / $${formatModelPriceAmount(pricing.outputPricePerMillion)}`;
          const secondaryParts: string[] = [];
          if (pricing.cacheReadPricePerMillion > 0) {
            secondaryParts.push(t("models_page.price_cache_read", { price: formatModelPriceAmount(pricing.cacheReadPricePerMillion) }));
          } else if (pricing.cachedPricePerMillion > 0) {
            secondaryParts.push(t("models_page.price_cache_short", { price: formatModelPriceAmount(pricing.cachedPricePerMillion) }));
          }
          if (pricing.cacheWritePricePerMillion > 0) {
            secondaryParts.push(t("models_page.price_cache_write", { price: formatModelPriceAmount(pricing.cacheWritePricePerMillion) }));
          }
          return (
            <GridTwoLineCell
              primary={
                <span className="flex items-center gap-1.5">
                  <span className="font-mono leading-none text-xs text-sn-label2">{primary}</span>
                  {row.priceLocked ? (
                    <HoverTooltip content={t("models_page.price_locked_hint")}>
                      <span role="img" aria-label={t("models_page.price_locked_hint")} className="text-sn-label3">
                        <Lock size={12} />
                      </span>
                    </HoverTooltip>
                  ) : null}
                </span>
              }
              secondary={
                secondaryParts.length > 0 ? (
                  <span className="truncate text-xs text-sn-label3">{secondaryParts.join(" · ")}</span>
                ) : undefined
              }
            />
          );
        },
      },
      {
        id: "status",
        skeleton: "switch",
        header: t("models_page.col_status"),
        width: GRID_WIDTH.status,
        minWidth: 84,
        cell: (row) => (
          <div className="flex items-center">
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
