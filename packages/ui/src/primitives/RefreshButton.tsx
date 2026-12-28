import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { Button } from "./Button";

/** 刷新：每一页都有，又很少真的去点，所以只留一个转圈图标，名字放在悬停提示里。 */
export function RefreshButton({
  onClick,
  busy = false,
  disabled = busy,
  label,
  size = "md",
}: {
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** 刷新的东西要说清楚时才传，例如「刷新列表」。 */
  label?: string;
  size?: "sm" | "md";
}) {
  const { t } = useTranslation();
  const name = label ?? t("common.refresh");
  return (
    <Button
      variant="ghost"
      size={size}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy}
      aria-label={name}
      title={name}
      // 转着的时候按钮是禁用的，但图标别淡到看不清。
      className="disabled:opacity-70"
    >
      <Icon
        name="refresh-cw"
        size={16}
        aria-hidden="true"
        className={busy ? "motion-safe:animate-spin" : undefined}
      />
    </Button>
  );
}
