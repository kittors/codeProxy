import { fetchResetPeriods, type ResetPeriods } from "./resetPeriodsApi";
import { usePublicReading, type PublicSubject } from "./usePublicReading";

/** 后端的看板数据几分钟才更新一次。 */
const REFRESH_MS = 5 * 60_000;

/** 账号池的重置周期。undefined 是还没读到，null 是没有、不给看，或者没有带周期的账号。 */
export function useResetPeriods(
  subject: PublicSubject | null,
): [periods: ResetPeriods | null | undefined, readNow: () => void] {
  const [periods, readNow] = usePublicReading(subject, fetchResetPeriods, REFRESH_MS);
  const shown = periods && (!periods.enabled || !periods.vendors?.length) ? null : periods;
  return [shown, readNow];
}
