import { fetchServiceStatus, type ServiceStatus } from "./serviceStatusApi";
import { usePublicReading, type PublicSubject } from "./usePublicReading";

/** 后端把结果缓存 30 秒，读得更勤也只会拿到同一份。 */
const REFRESH_MS = 60_000;

/** 当前查询对象能看到的服务状态。第二个返回值是「现在就读一次」，给下拉刷新用。 */
export function useServiceStatus(subject: PublicSubject | null): [status: ServiceStatus | null, readNow: () => void] {
  const [status, readNow] = usePublicReading(subject, fetchServiceStatus, REFRESH_MS);
  return [status ?? null, readNow];
}
