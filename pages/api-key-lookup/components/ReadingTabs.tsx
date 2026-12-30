import { lazy, Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { EndUser, EndUserAPIKey } from "@code-proxy/api-client";
import { SkeletonSection, useToast } from "@code-proxy/ui";
import { PortalModels, type PublicModels } from "@features/portal-models";
import { resolveApiBaseUrl } from "../apiBaseUrl";
import { publicSubjectOf } from "../portalGrants";
import type { ApiKeyLookupTab } from "../tabs";
import { ModelsNeedKey } from "./ModelsNeedKey";

const TutorialTab = lazy(() => import("@features/tutorials").then((m) => ({ default: m.TutorialTab })));

/** 只看不改的两页：可用模型和使用教程。两页都要一把能用的 Key，一页拿它去问模型，一页拿它填命令。 */
export function ReadingTabs({
  tab,
  account: { user, pending, keys },
  queried,
  models,
  onPickKey,
  onOpenKeys,
}: {
  tab: ApiKeyLookupTab;
  /** pending：登录还在恢复，别急着说没有 Key。 */
  account: { user: EndUser | null; pending: boolean; keys: readonly EndUserAPIKey[] };
  /** 正在用的那把和它的明文：登录的人是他名下的一把，没登录的是查询的那把。 */
  queried: { id: string; name: string; key: string } | null;
  models: PublicModels;
  onPickKey: (id: string) => Promise<void>;
  onOpenKeys: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const queriedKey = queried?.key ?? "";
  const subject = useMemo(() => publicSubjectOf(user, queriedKey), [queriedKey, user]);
  const ids = useMemo(() => models.models.map((model) => model.id), [models.models]);

  if (tab === "models") {
    if (queried) return <PortalModels source={models} />;
    // 模型列表要用一把可用的 Key 去问；用量和请求记录不用。
    return user && !pending ? <ModelsNeedKey onOpenKeys={onOpenKeys} /> : null;
  }
  if (tab !== "guide") return null;
  return (
    <Suspense fallback={<SkeletonSection />}>
      <TutorialTab
        subject={subject}
        baseUrl={resolveApiBaseUrl()}
        keys={user ? keys.filter((item) => !item.disabled) : queried ? [queried] : []}
        current={queried}
        onPickKey={(id) => {
          onPickKey(id).catch(() => notify({ type: "error", message: t("tutorials.key_failed") }));
        }}
        models={ids}
        onOpenKeys={user ? onOpenKeys : undefined}
      />
    </Suspense>
  );
}
