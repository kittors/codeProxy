import {
  NO_ACCESS_POLICY_CAPABILITIES,
  type AccessPolicyCapabilities,
  type ApiKeyPermissionProfile,
  type EndUser,
} from "@code-proxy/api-client";
import { preparePageSnapshot, readPageSnapshot } from "@code-proxy/domain";

/** 上次的账号列表，再打开时先画出来。API Key 列表带明文密钥，离开页面后不留在内存里，不放进来。 */
type EndUsersSnapshot = {
  users: EndUser[];
  capabilities: AccessPolicyCapabilities;
  profiles: ApiKeyPermissionProfile[];
};

const PAGE = "end-users";
const EMPTY: EndUsersSnapshot = {
  users: [],
  capabilities: NO_ACCESS_POLICY_CAPABILITIES,
  profiles: [],
};

export const readEndUsersSnapshot = (): EndUsersSnapshot =>
  readPageSnapshot<EndUsersSnapshot>(PAGE)?.data ?? EMPTY;

/** 发请求前调用。模板没取到（没有权限或失败）就不存，免得下次把账号显示成没有模板。 */
export const prepareEndUsersSnapshot = () => {
  const save = preparePageSnapshot<EndUsersSnapshot>(PAGE);
  return (
    list: { items: EndUser[]; capabilities: AccessPolicyCapabilities },
    profiles: { items: ApiKeyPermissionProfile[] } | null,
  ) => {
    if (!profiles) return;
    save({ users: list.items, capabilities: list.capabilities, profiles: profiles.items });
  };
};
