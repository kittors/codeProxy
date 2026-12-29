import { useCallback, useMemo } from "react";
import { noticesOf } from "../service/notices";
import { fetchAnnouncements } from "./announcementsApi";
import { usePublicReading, type PublicSubject } from "./usePublicReading";
import { useQuotaResets } from "./useQuotaResets";
import { useResetPeriods } from "./useResetPeriods";
import { useServiceStatus } from "./useServiceStatus";

/** 定时公告到点后，开着的页面最迟过这么久就看得到。 */
const ANNOUNCEMENTS_MS = 60_000;

/**
 * 「用量」里那几块公开数据：公告、服务状态、额度重置、重置周期。各读各的，一块失败不影响别的。
 * 登录的账号没有哪项权限就不问；用 Key 查询时事先不知道有没有，问了才知道。
 */
export function usePublicPanels(
  subject: PublicSubject | null,
  allowed: { quotaResets: boolean; resetPeriods: boolean } = {
    quotaResets: true,
    resetPeriods: true,
  },
) {
  const [announcements, readAnnouncements] = usePublicReading(
    subject,
    fetchAnnouncements,
    ANNOUNCEMENTS_MS,
  );
  const [status, readStatus] = useServiceStatus(subject);
  const [resets, readResets] = useQuotaResets(allowed.quotaResets ? subject : null);
  const [periods, readPeriods] = useResetPeriods(allowed.resetPeriods ? subject : null);
  const notices = useMemo(() => noticesOf(announcements, status), [announcements, status]);
  const readNow = useCallback(() => {
    readAnnouncements();
    readStatus();
    readResets();
    readPeriods();
  }, [readAnnouncements, readPeriods, readResets, readStatus]);
  return { notices, status, resets, periods, readNow };
}
