import { useCallback } from "react";
import type { PublicSubject } from "./usePublicReading";
import { useQuotaResets } from "./useQuotaResets";
import { useResetPeriods } from "./useResetPeriods";
import { useServiceStatus } from "./useServiceStatus";

/**
 * 「用量」里那几块公开数据：服务状态、额度重置、重置周期。各读各的，一块失败不影响别的。
 * 登录的账号没有哪项权限就不问；用 Key 查询时事先不知道有没有，问了才知道。
 */
export function usePublicPanels(
  subject: PublicSubject | null,
  allowed: { quotaResets: boolean; resetPeriods: boolean } = {
    quotaResets: true,
    resetPeriods: true,
  },
) {
  const [status, readStatus] = useServiceStatus(subject);
  const [resets, readResets] = useQuotaResets(allowed.quotaResets ? subject : null);
  const [periods, readPeriods] = useResetPeriods(allowed.resetPeriods ? subject : null);
  const readNow = useCallback(() => {
    readStatus();
    readResets();
    readPeriods();
  }, [readPeriods, readResets, readStatus]);
  return { status, resets, periods, readNow };
}
