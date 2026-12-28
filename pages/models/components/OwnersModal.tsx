import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Edit3, Plus, Search, Trash2 } from "@code-proxy/ui/icons";
import { Button, EmptyState, GridRowActions, Modal, TextInput } from "@code-proxy/ui";
import { ModelVendorTile } from "@features/model-tags";
import type { ModelOwnerPreset } from "../types";

/** 归属管理：查、看各有多少模型、新建、改名、删除；点一行就按它筛列表。 */
export function OwnersModal({
  open,
  readOnly = false,
  owners,
  counts,
  selected,
  onClose,
  onSelect,
  onAdd,
  onEdit,
  onDelete,
}: {
  open: boolean;
  /** 只能看和筛选，不能改。 */
  readOnly?: boolean;
  owners: ModelOwnerPreset[];
  counts: ReadonlyMap<string, number>;
  selected: string;
  onClose: () => void;
  onSelect: (owner: string) => void;
  onAdd: () => void;
  onEdit: (owner: ModelOwnerPreset) => void;
  onDelete: (owner: ModelOwnerPreset) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      words
        ? owners.filter((owner) =>
            `${owner.label} ${owner.value} ${owner.description}`.toLowerCase().includes(words),
          )
        : owners,
    [owners, words],
  );

  return (
    <Modal
      open={open}
      onClose={() => {
        setSearch("");
        onClose();
      }}
      title={t("models_page.tab_owner_management")}
      description={t("models_page.owners_desc")}
      icon={<Building2 />}
      size="lg"
    >
      <div className="flex min-h-0 flex-col gap-3">
        <div className="flex items-center gap-2">
          <TextInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("models_page.owner_sidebar_search_placeholder")}
            aria-label={t("models_page.owner_sidebar_search_placeholder")}
            className="min-w-0 flex-1"
            startAdornment={<Search size={16} className="text-sn-label3" />}
          />
          {readOnly ? null : (
            <Button variant="secondary" onClick={onAdd}>
              <Plus size={16} />
              {t("models_page.add_owner")}
            </Button>
          )}
        </div>
        {visible.length === 0 ? (
          <EmptyState
            title={t(
              words ? "models_page.no_owner_search_results" : "models_page.no_owner_presets",
            )}
          />
        ) : (
          <ul data-testid="owner-list" className="-mx-2">
            {visible.map((owner) => (
              <li
                key={owner.value}
                data-row-host=""
                className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-sn-hover"
              >
                <button
                  type="button"
                  onClick={() => onSelect(owner.value)}
                  aria-pressed={selected === owner.value}
                  title={owner.description || owner.value}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <ModelVendorTile modelId={owner.value} compact />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm leading-5 font-medium text-sn-label">
                      {owner.label || owner.value}
                    </span>
                    <span className="block truncate text-xs leading-4 text-sn-label3">
                      {owner.description || owner.value}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-sn-label3 tabular-nums">
                    {t("models_page.owner_model_count", {
                      count: counts.get(owner.value) ?? owner.modelCount ?? 0,
                    })}
                  </span>
                </button>
                <div className="shrink-0" hidden={readOnly}>
                  <GridRowActions
                    moreLabel={t("common.more_actions")}
                    actions={[
                      {
                        key: "edit",
                        label: t("models_page.edit_owner_aria", { owner: owner.label }),
                        icon: <Edit3 size={16} />,
                        onClick: () => onEdit(owner),
                      },
                      {
                        key: "delete",
                        label: t("models_page.delete_owner_aria", { owner: owner.label }),
                        icon: <Trash2 size={16} />,
                        destructive: true,
                        onClick: () => onDelete(owner),
                      },
                    ]}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
