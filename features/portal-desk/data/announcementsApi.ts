import {
  ApiError,
  MANAGEMENT_API_PREFIX,
  portalClient,
  publicApiClient,
} from "@code-proxy/api-client";

/** 一条发给当前这个人的公告；发给了谁、还有谁看得到，响应里都没有。 */
export interface PublicAnnouncement {
  id: string;
  title?: string;
  body: string;
  level: "normal" | "important";
  published_at: string;
  ends_at?: string;
  /** 变了就是要收起过的人再看一遍。 */
  revision: string;
}

const PATH = "/announcements";

/** 现在该给这个人看的公告，重要的在前。旧后端没有这个接口，返回 null，改看服务状态里带的那一条。 */
export async function fetchAnnouncements(params: {
  apiKey: string;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<PublicAnnouncement[] | null> {
  try {
    const { items } = params.portalAccount
      ? await portalClient.post<{ items?: PublicAnnouncement[] }>(
          `${MANAGEMENT_API_PREFIX}/public${PATH}`,
          {},
          { signal: params.signal },
        )
      : await publicApiClient.post<{ items?: PublicAnnouncement[] }>(
          PATH,
          { api_key: params.apiKey },
          { signal: params.signal },
        );
    return Array.isArray(items) ? items : null;
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403, 404, 405].includes(error.status)) return null;
    throw error;
  }
}
