import { useTranslation } from "react-i18next";
import type { AuthAttemptWindow } from "@code-proxy/api-client";
import { Tabs, TabsList, TabsTrigger } from "@code-proxy/ui";

const WINDOWS: AuthAttemptWindow[] = ["1h", "6h", "24h", "7d"];

/** 看最近多久的登录记录；两个标签页用同一排按钮。 */
export function WindowTabs({
  value,
  onChange,
}: {
  value: AuthAttemptWindow;
  onChange: (value: AuthAttemptWindow) => void;
}) {
  const { t } = useTranslation();
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as AuthAttemptWindow)}>
      <TabsList aria-label={t("ip_access.filter_window")}>
        {WINDOWS.map((window) => (
          <TabsTrigger key={window} value={window}>
            {t(`ip_access.window_${window}`)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
