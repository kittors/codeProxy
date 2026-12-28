import { useTranslation } from "react-i18next";
import type { AuthAttemptWindow } from "@code-proxy/api-client";
import { Select } from "@code-proxy/ui";

const WINDOWS: AuthAttemptWindow[] = ["1h", "6h", "24h", "7d"];

/** 看最近多久的登录记录。上面已经有一排页签，这里再摆一排一样的，分不清哪排管什么。 */
export function WindowSelect({
  value,
  onChange,
}: {
  value: AuthAttemptWindow;
  onChange: (value: AuthAttemptWindow) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      variant="ghost"
      value={value}
      onChange={(next) => onChange(next as AuthAttemptWindow)}
      aria-label={t("ip_access.filter_window")}
      options={WINDOWS.map((window) => ({ value: window, label: t(`ip_access.window_${window}`) }))}
    />
  );
}
