import { useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { DataGrid, GridSearchInput, Modal, type DataGridColumn } from "@code-proxy/ui";
import { BOARD_METRICS, type BoardMetric } from "../model/board";
import { formatMetric, formatShare } from "../model/format";
import type { WhoRow } from "../model/whoTable";
import { hueStyle } from "./boardParts";
import { RowIcon } from "./DayMatrix";

/** 完整名单：能搜、能按任意一列排，超过一页自动分页。 */
export function WhoDialog({
  open,
  onClose,
  rows,
  metric,
  title,
  scope,
  hue,
  nameOf,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  rows: WhoRow[];
  metric: BoardMetric;
  title: string;
  scope: string;
  hue: string;
  nameOf: (row: WhoRow) => string;
  onPick: (row: WhoRow) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return rows;
    return rows.filter((row) => {
      const text = `${nameOf(row)} ${row.hint ?? ""}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [rows, query, nameOf]);
  const top = rows[0]?.fraction ?? 0;

  const columns = useMemo<DataGridColumn<WhoRow>[]>(
    () => [
      {
        id: "name",
        header: t("usage_board.daily.who"),
        width: 200,
        minWidth: 130,
        grow: 2,
        sortable: true,
        sortValue: nameOf,
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <RowIcon row={row} />
            <span className="min-w-0 truncate">{nameOf(row)}</span>
          </span>
        ),
      },
      {
        id: "portion",
        header: t("usage_board.breakdown.portion"),
        width: 150,
        minWidth: 110,
        grow: 1,
        sortable: true,
        sortFirst: "desc",
        sortValue: (row) => row.fraction,
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="ub-share-bar">
              <span style={{ "--w": top > 0 ? row.fraction / top : 0 } as CSSProperties} />
            </span>
            <span className="w-10 shrink-0 text-right tabular-nums">
              {formatShare(row.fraction * 100)}
            </span>
          </span>
        ),
      },
      ...BOARD_METRICS.map<DataGridColumn<WhoRow>>((key) => ({
        id: key,
        header: t(`usage_board.metric.${key}`),
        width: 96,
        align: "end",
        sortable: true,
        sortValue: (row) => row.amounts[key],
        cell: (row) => {
          const value = row.amounts[key];
          return (
            <span className={key === metric ? "font-semibold tabular-nums" : "tabular-nums"}>
              {value === null ? "—" : formatMetric(key, value)}
            </span>
          );
        },
      })),
    ],
    [t, nameOf, top, metric],
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={title}
      description={scope}
      initialFocus="panel"
      dirty={false}
    >
      <div className="space-y-3" style={hueStyle(hue)}>
        <GridSearchInput
          value={query}
          onChange={setQuery}
          placeholder={t("usage_board.breakdown.search")}
          className="w-full sm:w-72"
        />
        <DataGrid
          label={title}
          columns={columns}
          rows={found}
          rowKey={(row) => row.id}
          onRowClick={(row) => (row.kind === "other" ? undefined : onPick(row))}
          maxHeight="min(26rem, 52dvh)"
          frame={false}
          columnReorder={false}
          resizable={false}
          fitColumns
          empty={{
            scene: "search",
            title: t("usage_board.filter.empty"),
            description: t("usage_board.filter.empty_desc"),
          }}
        />
      </div>
    </Modal>
  );
}
