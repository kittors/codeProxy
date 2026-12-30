import { apiClient } from "../client/client";
import type { ConfigCapabilities } from "./payload-rules";
import { serviceStatusSettingsApi } from "./service-status";

/** 门户里能开关的部分（后端 internal/portalaccess），按用户看到它们的顺序。 */
export type PortalFeature =
  | "models"
  | "setup-guide"
  | "today-usage"
  | "requests-left"
  | "balance"
  | "request-costs"
  | "service-status"
  | "account-pools"
  | "reset-periods"
  | "quota-resets"
  | "manage-keys"
  | "key-limits"
  | "key-templates"
  | "privacy-masking"
  | "billing";

/** 用户自己的敏感词：总开关和逐个用户的例外都在「内容审核」那边，只在说明时和上面几项排在一起。 */
export const SENSITIVE_WORDS_FEATURE = "sensitive-words";

/** 两种门户：登录的门户用户，和拿一把 Key 直接查的人。功能和外观各有一套。 */
export type PortalAudience = "account" | "key";

/** 后端可能比面板新，会有上面没列出的功能。 */
export type PortalFeatureId = PortalFeature | typeof SENSITIVE_WORDS_FEATURE | (string & {});

/** 充值还差的第一步：没开通、没有收款方式、没有在售套餐、没给用户分配套餐。 */
export type BillingMissingStep = "switch" | "channel" | "plan" | "binding";

/** 一项功能对所有人的开关。 */
export interface PortalFeatureSwitch {
  id: PortalFeatureId;
  default: boolean;
  /** 它是哪一项的一部分：那一项关着，这一项开了也看不到。 */
  requires?: string;
}

export interface PortalFeatureAccess extends PortalFeatureSwitch {
  /** Key 查询页的开关；查询页没有的功能不带，旧后端（没有 portal-keys）全都不带。 */
  key_default?: boolean;
  /** 租户还没在别处启用它，打开了也看不到东西。 */
  ready: boolean;
  /** 具体差哪一步；旧后端没有。 */
  missing?: BillingMissingStep;
  /** 单独设置了这一项的模板。 */
  exceptions: Record<string, boolean>;
  /** 单独设置了这一项的用户数和 Key 数；没有就不带。 */
  accounts?: number;
  keys?: number;
}

export interface PortalAccess {
  features: PortalFeatureAccess[];
  profiles: { id: string; name: string; accounts: number }[];
  /** 没绑模板的门户账号数，它们一律按默认。 */
  unbound_accounts: number;
}

/** 只写改了的部分；模板那一项写 null 是去掉例外、改回跟随默认。 */
export interface PortalAccessChange {
  default?: Record<string, boolean>;
  key_default?: Record<string, boolean>;
  profiles?: Record<string, Record<string, boolean | null>>;
}

export const portalAccessApi = {
  get: () => apiClient.get<PortalAccess>("/portal-access"),
  update: (change: PortalAccessChange) => apiClient.put<PortalAccess>("/portal-access", change),
};

type SwitchCapabilities = Pick<
  ConfigCapabilities,
  "portalFeatures" | "portalAccess" | "serviceStatus"
>;

const defaultOf = (features: readonly PortalFeatureAccess[], id: PortalFeature) =>
  features.find((feature) => feature.id === id)?.default ?? false;

/**
 * 门户功能对所有人的开关，新旧后端一个样子。
 *
 * 旧后端的「服务状态」有两道开关：/service-status 决定公不公开，/portal-access 决定给不给用户，两道都
 * 开着用户才看得到；「账号池还剩多少」只在前一处。这里读的时候并成一个，写的时候拆开。
 */
export const portalSwitchesApi = {
  async get(capabilities: SwitchCapabilities): Promise<PortalFeatureAccess[]> {
    if (capabilities.portalFeatures) return (await portalAccessApi.get()).features;
    const [status, features] = await Promise.all([
      capabilities.serviceStatus ? serviceStatusSettingsApi.get() : null,
      capabilities.portalAccess
        ? portalAccessApi.get().then((access) => access.features)
        : ([] as PortalFeatureAccess[]),
    ]);
    if (!status) return features;
    const shown = features.find((feature) => feature.id === "service-status");
    return [
      {
        id: "service-status",
        default: status.enabled && (shown?.default ?? true),
        ready: true,
        exceptions: shown?.exceptions ?? {},
      },
      {
        id: "account-pools",
        default: status.show_pools,
        requires: "service-status",
        ready: true,
        exceptions: {},
      },
      ...features.filter((feature) => feature.id !== "service-status"),
    ];
  },

  async set(
    capabilities: SwitchCapabilities,
    id: string,
    on: boolean,
    audience: PortalAudience = "account",
  ): Promise<PortalFeatureAccess[]> {
    if (audience === "key") return (await portalAccessApi.update({ key_default: { [id]: on } })).features;
    const viaStatus =
      !capabilities.portalFeatures && (id === "service-status" || id === "account-pools");
    if (!viaStatus) {
      const { features } = await portalAccessApi.update({ default: { [id]: on } });
      return capabilities.portalFeatures ? features : this.get(capabilities);
    }
    if (id === "account-pools") {
      await serviceStatusSettingsApi.update({ show_pools: on });
    } else {
      // 关只关公开那一道，模板的例外都跟着不显示；开的时候另一道可能是关着的，一起打开。
      if (on && capabilities.portalAccess) {
        const { features } = await portalAccessApi.get();
        if (!defaultOf(features, "service-status")) {
          await portalAccessApi.update({ default: { "service-status": true } });
        }
      }
      await serviceStatusSettingsApi.update({ enabled: on });
    }
    return this.get(capabilities);
  },
};

/**
 * 决定一项功能的那一层。用户：门户设置、额度模板、这个用户自己；Key：门户设置里 Key 查询页那一套（keys）、
 * 这把 Key 自己。越往后越优先。旧后端的 Key 跟着它的用户，会是 account、profile 或 tenant。
 */
export type PortalAccessSource = "tenant" | "profile" | "account" | "keys" | "key";

/** 某个用户（或拿某把 Key 查用量的人）能不能用一项功能，由谁决定。 */
export interface SubjectPortalFeature {
  id: PortalFeatureId;
  allowed: boolean;
  source: PortalAccessSource;
  /** 因为它所属的那一项关着才看不到；source 说的是那一项由谁决定。 */
  blocked_by?: string;
  /** 给了，但还差这一步才看得到东西。 */
  missing?: BillingMissingStep;
  /** 单独给这个用户 / 这把 Key 设的；没有就是跟着上一层。 */
  own?: boolean;
  /** 不单独设时是什么、由谁决定。只有能单独设置的后端才带（config 能力 portal-subjects）。 */
  inherited?: boolean;
  inherited_from?: PortalAccessSource;
  /** 它是哪一项的一部分。 */
  requires?: string;
}

export interface SubjectPortalAccess {
  features: SubjectPortalFeature[];
  /** 绑定的额度模板，没绑是空字符串。 */
  profile_id: string;
  profile_name: string;
  /** Key 归哪个用户；没有归属就不带。 */
  account_id?: string;
  account_name?: string;
}

/** 只写改了的那几项；null 是不再单独设、改回跟着上一层。 */
export type SubjectPortalChange = Record<string, boolean | null>;

const subjectPortalAccessApi = (path: string) => {
  const url = (id: string) => `/${path}/${encodeURIComponent(id)}/portal-access`;
  return {
    get: (id: string) => apiClient.get<SubjectPortalAccess>(url(id)),
    update: (id: string, features: SubjectPortalChange) =>
      apiClient.put<SubjectPortalAccess>(url(id), { features }),
  };
};

export const endUserPortalAccessApi = subjectPortalAccessApi("end-users");
export const apiKeyPortalAccessApi = subjectPortalAccessApi("api-key-entries");
