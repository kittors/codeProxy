import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { AnnouncementRecipients } from "@code-proxy/api-client";
import { FormField, SearchableCheckboxMultiSelect } from "@code-proxy/ui";

/** 门户用户怎么称呼：用户名，后面带上显示名。 */
export const accountName = (account: { username: string; display_name?: string }) =>
  account.display_name && account.display_name !== account.username
    ? `${account.username} (${account.display_name})`
    : account.username;

/** 「指定的人」：挑门户用户，也能单独挑 Key。 */
export function RecipientFields({
  recipients,
  accountIds,
  keyIds,
  onAccountsChange,
  onKeysChange,
  accountsError,
  keysError,
  disabled,
}: {
  recipients: AnnouncementRecipients;
  accountIds: string[];
  keyIds: string[];
  onAccountsChange: (ids: string[]) => void;
  onKeysChange: (ids: string[]) => void;
  accountsError?: string;
  keysError?: string;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const accounts = useMemo(
    () =>
      recipients.accounts.map((account) => ({
        value: account.id,
        label: accountName(account),
      })),
    [recipients],
  );
  const keys = useMemo(() => {
    const owners = new Map(recipients.accounts.map((account) => [account.id, account.username]));
    return recipients.keys.map((key) => {
      const owner = key.account_id ? owners.get(key.account_id) : undefined;
      return {
        value: key.id,
        label: key.name,
        searchText: `${key.name} ${owner ?? ""}`,
        trailing: owner ? <span className="text-xs text-sn-label3">{owner}</span> : undefined,
      };
    });
  }, [recipients]);
  const labels = {
    searchPlaceholder: t("announcements.pick_search"),
    selectFilteredLabel: t("announcements.pick_found"),
    deselectFilteredLabel: t("announcements.unpick_found"),
    selectedCountLabel: (count: number) => t("announcements.picked", { count }),
    noResultsLabel: t("announcements.pick_nobody"),
    placeholder: t("announcements.pick_none"),
    disabled,
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label={t("announcements.pick_accounts")} error={accountsError}>
        <SearchableCheckboxMultiSelect
          {...labels}
          aria-label={t("announcements.pick_accounts")}
          value={accountIds}
          onChange={onAccountsChange}
          options={accounts}
        />
      </FormField>
      <FormField
        label={t("announcements.pick_keys")}
        error={keysError}
        description={t("announcements.pick_keys_hint")}
      >
        <SearchableCheckboxMultiSelect
          {...labels}
          aria-label={t("announcements.pick_keys")}
          value={keyIds}
          onChange={onKeysChange}
          options={keys}
        />
      </FormField>
    </div>
  );
}
