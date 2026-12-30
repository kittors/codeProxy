import { apiClient } from "../client/client";
import { isRecord } from "../client/response";
import { normalizeQuotaMatrix, type QuotaMatrix } from "./access-policy";

/** 上限（0 是不限）和已经用掉多少。 */
export interface QuotaStanding {
  limits: QuotaMatrix;
  used: QuotaMatrix;
}

/** 要加额度的那一个现在怎么样。有归属的 Key 还带上它的账号：请求要同时过得了两边。 */
export interface QuotaGrantStanding extends QuotaStanding {
  account?: QuotaStanding & { id: string; name: string };
}

export interface QuotaGrantSubject {
  kind: "account" | "key";
  id: string;
}

/** 要加多少，不是加完是多少：上限由后端按当时存着的值算，两个人同时加都算数。 */
export interface QuotaGrant {
  cost?: number;
  requests?: number;
  tokens?: number;
}

const urlOf = ({ kind, id }: QuotaGrantSubject) =>
  `/${kind === "key" ? "api-key-entries" : "end-users"}/${encodeURIComponent(id)}/quota-grants`;

const readStanding = (raw: Record<string, unknown>): QuotaStanding => ({
  limits: normalizeQuotaMatrix(raw.limits),
  used: normalizeQuotaMatrix(raw.used),
});

const read = (raw: unknown): QuotaGrantStanding => {
  const record = isRecord(raw) ? raw : {};
  const { account } = record;
  return {
    ...readStanding(record),
    ...(isRecord(account)
      ? { account: { id: String(account.id ?? ""), name: String(account.name ?? ""), ...readStanding(account) } }
      : {}),
  };
};

/**
 * 再给多少总额度（花费、请求次数、Token）。只在后端声明 quota-grants 时可用。
 *
 * 加在绑着模板的用户身上，也是在模板给的之外多给；有归属的 Key 加的时候，账号的总额度一起加。
 */
export const quotaGrantsApi = {
  get: async (subject: QuotaGrantSubject) => read(await apiClient.get<unknown>(urlOf(subject))),
  add: async (subject: QuotaGrantSubject, grant: QuotaGrant) =>
    read(await apiClient.post<unknown>(urlOf(subject), grant)),
};
