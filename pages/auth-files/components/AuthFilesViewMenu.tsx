import { useTranslation } from "react-i18next";
import { AUTH_FILES_CARD_COLUMN_OPTIONS } from "@code-proxy/domain";
import { DropdownMenu, buttonClassName } from "@code-proxy/ui";
import { Check, ListChecks, SlidersHorizontal } from "@code-proxy/ui/icons";
import {
  AUTH_FILES_SORT_MODES,
  isAuthFilesSortMode,
  useAuthFilesSortLoading,
  useAuthFilesSortMode,
  type AuthFilesSortMode,
} from "../hooks/useAuthFilesQuotaSort";

const SORT_LABEL_KEYS: Record<AuthFilesSortMode, string> = {
  name: "auth_files.sort_by_name",
  quota_asc: "auth_files.sort_quota_asc",
  quota_desc: "auth_files.sort_quota_desc",
};

const Heading = ({ children }: { children: string }) => (
  <p className="px-[var(--sn-item-px,0.625rem)] pt-2 pb-1 text-xs text-sn-label3">{children}</p>
);

function Choice({ value, label, checked }: { value: string; label: string; checked: boolean }) {
  return (
    <DropdownMenu.RadioItem value={value}>
      {label}
      {checked ? <Check size={16} aria-hidden="true" className="ml-auto" /> : null}
    </DropdownMenu.RadioItem>
  );
}

/** 列表怎么排、每行几张卡片、一次选中多少，都在这一个按钮里；筛选条上只留筛选。 */
export function AuthFilesViewMenu({
  cardColumns,
  onCardColumnsChange,
  selectable,
  allPageSelected,
  onSelectPage,
  pageCount,
  allFilteredSelected,
  onSelectFiltered,
  filteredCount,
}: {
  /** 表格视图没有列数可选，传 null。 */
  cardColumns: number | null;
  onCardColumnsChange: (value: string) => void;
  selectable: boolean;
  allPageSelected: boolean;
  onSelectPage: (checked: boolean) => void;
  pageCount: number;
  allFilteredSelected: boolean;
  onSelectFiltered: (checked: boolean) => void;
  filteredCount: number;
}) {
  const { t } = useTranslation();
  const { mode, setMode } = useAuthFilesSortMode();
  const sorting = useAuthFilesSortLoading();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={buttonClassName({ variant: "secondary", iconOnly: true })}
          aria-label={t("data_grid.view")}
          title={t("data_grid.view")}
          data-loading={sorting ? "true" : undefined}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="min-w-56">
          <Heading>{t("auth_files.sort_label")}</Heading>
          <DropdownMenu.RadioGroup
            value={mode}
            onValueChange={(value) => {
              if (isAuthFilesSortMode(value)) setMode(value);
            }}
          >
            {AUTH_FILES_SORT_MODES.map((candidate) => (
              <Choice
                key={candidate}
                value={candidate}
                label={t(SORT_LABEL_KEYS[candidate])}
                checked={candidate === mode}
              />
            ))}
          </DropdownMenu.RadioGroup>
          {cardColumns === null ? null : (
            // 每行几张只在宽屏上起作用，窄屏按宽度自己排。
            <div className="hidden xl:block">
              <DropdownMenu.Separator />
              <Heading>{t("auth_files.card_columns")}</Heading>
              <DropdownMenu.RadioGroup
                value={String(cardColumns)}
                onValueChange={onCardColumnsChange}
              >
                {AUTH_FILES_CARD_COLUMN_OPTIONS.map((count) => (
                  <Choice
                    key={count}
                    value={String(count)}
                    label={t("auth_files.card_columns_option", { count })}
                    checked={count === cardColumns}
                  />
                ))}
              </DropdownMenu.RadioGroup>
            </div>
          )}
          {selectable ? (
            <>
              <DropdownMenu.Separator />
              <DropdownMenu.Item
                disabled={pageCount === 0}
                onSelect={() => onSelectPage(!allPageSelected)}
              >
                <ListChecks size={16} aria-hidden="true" />
                {t(allPageSelected ? "auth_files.batch_deselect_page" : "auth_files.batch_select_page")}
              </DropdownMenu.Item>
              <DropdownMenu.Item
                disabled={filteredCount === 0}
                onSelect={() => onSelectFiltered(!allFilteredSelected)}
              >
                <ListChecks size={16} aria-hidden="true" />
                {t(
                  allFilteredSelected
                    ? "auth_files.batch_deselect_filtered"
                    : "auth_files.batch_select_filtered",
                )}
              </DropdownMenu.Item>
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
