import { useTranslation } from "react-i18next";
import { DropdownMenu } from "@code-proxy/ui";
import { KeyRound, MoreHorizontal, RotateCcw, Trash2 } from "@code-proxy/ui/icons";

/** 一把 Key 的「更多」：重置用量、换一把新的、删除。钥匙牌和表格共用。 */
export function KeyMenu({
  busy,
  limitable,
  resettable,
  deletable,
  onReset,
  onRotate,
  onDelete,
}: {
  busy: boolean;
  /** 额度是不是自己定；不是时不能重置用量。 */
  limitable: boolean;
  resettable: boolean;
  /** 至少要留一把 Key。 */
  deletable: boolean;
  onReset: () => void;
  onRotate: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="dk-icon-btn"
          aria-label={t("common.more_actions")}
          disabled={busy}
        >
          <MoreHorizontal size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="min-w-44">
          {limitable ? (
            <DropdownMenu.Item disabled={!resettable} onSelect={onReset}>
              <RotateCcw size={16} />
              {t(
                resettable
                  ? "api_keys_page.reset_period_spending"
                  : "api_keys_page.reset_period_spending_disabled",
              )}
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Item onSelect={onRotate}>
            <KeyRound size={16} />
            {t("end_users.rotate_key")}
          </DropdownMenu.Item>
          <DropdownMenu.Separator />
          <DropdownMenu.Item disabled={!deletable} tone="danger" onSelect={onDelete}>
            <Trash2 size={16} />
            {t(deletable ? "common.delete" : "apikey_lookup.keep_one_key")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
