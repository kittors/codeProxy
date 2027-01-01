import { portalUrl } from "@features/portal-links";

const withQuery = (params: Record<string, string>): string => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString();
  return query ? `${portalUrl()}?${query}` : portalUrl();
};

/** 发给用户的注册地址，打开就在填邮箱那一步。业务租户的要带上它的标识，不带就注册到系统租户去了。 */
export const signupUrl = (tenantSlug: string): string => withQuery({ signup: "1", tenant: tenantSlug });

/** 带着邀请码的注册地址，打开时码已经填好。 */
export const inviteUrl = (code: string, tenantSlug: string): string =>
  withQuery({ invite: code, tenant: tenantSlug });
