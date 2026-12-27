import { fetchQuotaResets, type QuotaResets } from "./quotaResetsApi";
import { usePublicReading, type PublicSubject } from "./usePublicReading";

/** 账号池每十几分钟才读一次额度，公开页面一刻钟读一次。 */
const REFRESH_MS = 3 * 60_000;

/** 当前查询对象能看到的 Codex 额度重置情况。undefined 是还没读到，null 是没有或不给看。 */
export function useQuotaResets(
  subject: PublicSubject | null,
): [resets: QuotaResets | null | undefined, readNow: () => void] {
  const [resets, readNow] = usePublicReading(subject, fetchQuotaResets, REFRESH_MS);
  return [resets && !resets.enabled ? null : resets, readNow];
}
