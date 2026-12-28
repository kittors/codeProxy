import { useTranslation } from "react-i18next";
import { CountBadge, SegmentedControl } from "@code-proxy/ui";

export type EndUserView = "accounts" | "unassigned";

/** 有不属于任何账号的 Key 时才出现：在「账号」和「未分配的 Key」之间切换。 */
export function EndUserViewSwitch({
  unassigned,
  value,
  onChange,
}: {
  unassigned: number;
  value: EndUserView;
  onChange: (view: EndUserView) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      ariaLabel={t("shell.nav_end_users")}
      value={value}
      onChange={onChange}
      options={[
        { value: "accounts", label: t("end_users.title") },
        {
          value: "unassigned",
          label: (
            <span className="inline-flex items-center gap-1.5">
              {t("end_users.unassigned_keys_tab")}
              <CountBadge>{unassigned}</CountBadge>
            </span>
          ),
        },
      ]}
    />
  );
}
