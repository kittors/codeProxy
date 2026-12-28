import type { PortalAccess, PortalAccessChange, PortalFeature } from "@code-proxy/api-client";

/** 面板认识的功能，按这个顺序列。后端更新后多出来的先不显示，免得只有一个看不懂的编号。 */
export const PORTAL_FEATURES: readonly PortalFeature[] = [
  "quota-resets",
  "reset-periods",
  "service-status",
  "manage-keys",
  "privacy-masking",
  "billing",
];

/** 「默认」这一栏；其余都是模板 id。 */
export const DEFAULT_ROLE = "";

export interface AccessDraft {
  defaults: Record<string, boolean>;
  /** 功能 → 模板 → 单独的设置。没有就是跟着默认。 */
  exceptions: Record<string, Record<string, boolean>>;
}

export function draftOf(access: PortalAccess): AccessDraft {
  return {
    defaults: Object.fromEntries(access.features.map((feature) => [feature.id, feature.default])),
    exceptions: Object.fromEntries(
      access.features.map((feature) => [feature.id, { ...feature.exceptions }]),
    ),
  };
}

export function allowed(draft: AccessDraft, role: string, feature: string): boolean {
  const own = role === DEFAULT_ROLE ? undefined : draft.exceptions[feature]?.[role];
  return own ?? draft.defaults[feature] ?? false;
}

/** 和默认不一样。单独设成了和默认相同的值不算：看到的没有区别。 */
export const differs = (draft: AccessDraft, role: string, feature: string): boolean =>
  allowed(draft, role, feature) !== allowed(draft, DEFAULT_ROLE, feature);

/**
 * 拨一下开关。模板拨回和默认一样时去掉单独的设置，之后跟着默认走；改默认不动各模板单独的设置，
 * 这样拨过去再拨回来什么都不变。
 */
export function withAllowed(
  draft: AccessDraft,
  role: string,
  feature: string,
  on: boolean,
): AccessDraft {
  if (role === DEFAULT_ROLE) return { ...draft, defaults: { ...draft.defaults, [feature]: on } };
  const own = { ...draft.exceptions[feature] };
  if (on === allowed(draft, DEFAULT_ROLE, feature)) delete own[role];
  else own[role] = on;
  return { ...draft, exceptions: { ...draft.exceptions, [feature]: own } };
}

/** 只有改过的部分：别人同时改了另一项时不会被这里的旧值盖掉。没改返回 null。 */
export function changeBetween(saved: AccessDraft, draft: AccessDraft): PortalAccessChange | null {
  const defaults: Record<string, boolean> = {};
  const profiles: Record<string, Record<string, boolean | null>> = {};
  for (const [feature, on] of Object.entries(draft.defaults)) {
    if (on !== saved.defaults[feature]) defaults[feature] = on;
    const before = saved.exceptions[feature] ?? {};
    const after = draft.exceptions[feature] ?? {};
    for (const role of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[role] !== after[role]) (profiles[role] ??= {})[feature] = after[role] ?? null;
    }
  }
  const change: PortalAccessChange = {
    ...(Object.keys(defaults).length > 0 ? { default: defaults } : {}),
    ...(Object.keys(profiles).length > 0 ? { profiles } : {}),
  };
  return Object.keys(change).length > 0 ? change : null;
}
