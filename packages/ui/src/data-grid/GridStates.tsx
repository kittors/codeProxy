import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../feedback/EmptyState";
import { NumberFlowText } from "../feedback/NumberFlow";
import { Button } from "../primitives/Button";
import type { GridEmptyState } from "./types";

export function GridEmpty({ empty, fill }: { empty?: GridEmptyState; fill: boolean }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      scene={empty?.scene}
      compact={!fill}
      title={empty?.title ?? t("data_grid.empty_title")}
      description={empty?.description}
      action={
        empty?.details || empty?.action ? (
          <div className="flex max-w-xl flex-col items-center gap-3">
            {empty?.details}
            {empty?.action}
          </div>
        ) : undefined
      }
    />
  );
}

export function GridError({
  error,
  fill,
  onRetry,
}: {
  error: string;
  fill: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <EmptyState
        scene="error"
        compact={!fill}
        title={t("data_grid.error_title")}
        description={error}
        action={
          onRetry ? (
            <Button size="sm" onClick={onRetry}>
              {t("data_grid.retry")}
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

/** 有选中行时浮在表格底部的批量操作条（Satin 的 .sn-bulk 胶囊）里的内容。 */
export function GridBulkBar({
  count,
  summary,
  actions,
  total,
  onSelectAll,
  onClear,
}: {
  count: number;
  summary?: ReactNode;
  actions?: ReactNode;
  total: number;
  /** 这一页已经全选、后面还有别的页时才传：选中全部。 */
  onSelectAll?: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <NumberFlowText
        className="font-semibold"
        effect="fade"
        template={t("data_grid.selected_rows", { count, skipInterpolation: true })}
        tokens={{ count: { value: count, format: (v) => Math.round(v).toLocaleString() } }}
      />
      {summary ? <span className="max-w-56 truncate text-xs opacity-80">{summary}</span> : null}
      {onSelectAll ? (
        <button type="button" className="sn-bb" onClick={onSelectAll}>
          {t("data_grid.select_all_rows", { count: total })}
        </button>
      ) : null}
      <span className="sn-sep" aria-hidden="true" />
      <div className="flex shrink-0 items-center gap-1.5">
        {actions}
        <button type="button" className="sn-bb" onClick={onClear}>
          {t("data_grid.clear_selection")}
        </button>
      </div>
    </>
  );
}
