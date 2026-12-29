import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { groupPortalFeatures, type KnownPortalFeature } from "./model";
import { PortalFeatureNote } from "./PortalFeatureNote";
import { PortalFeatureRow } from "./PortalFeatureRow";

interface Item {
  id: string;
  requires?: string;
}

/**
 * 门户功能的开关清单，按用户在哪一页看到它们分组。
 *
 * 归在别的功能下面的（账号池剩余归服务状态），上一级没开时整个收起，只在上一级写一句打开后还能选什么；
 * 以前是灰着摆在那里，每一行各写一遍「要先打开」，看着像坏了。
 */
export function PortalFeatureList({
  items,
  scope,
  isOn,
  badge,
  notes,
  control,
  onLook,
}: {
  items: readonly Item[];
  scope: string;
  isOn: (id: string) => boolean;
  badge?: (id: KnownPortalFeature) => ReactNode;
  notes?: (id: KnownPortalFeature) => ReactNode;
  control: (id: KnownPortalFeature) => ReactNode;
  onLook?: (id: KnownPortalFeature | null) => void;
}) {
  const { t } = useTranslation();
  const known = groupPortalFeatures(items);

  return (
    <div className="space-y-6">
      {known.map((group) => {
        const present = new Set(group.features.map(({ id }) => id as string));
        const partOf = (parent: string) =>
          group.features.filter(({ item }) => item.requires === parent);

        const branch = (id: KnownPortalFeature, nested: boolean): ReactNode => {
          const parts = partOf(id);
          const open = isOn(id);
          return (
            <li key={id}>
              <PortalFeatureRow
                id={id}
                scope={scope}
                badge={badge?.(id)}
                notes={
                  <>
                    {parts.length > 0 && !open ? (
                      <PortalFeatureNote>
                        {t("portal_features.opens", {
                          names: parts
                            .map((part) => t(`portal_features.name.${part.id}`))
                            .join(t("portal_features.separator")),
                        })}
                      </PortalFeatureNote>
                    ) : null}
                    {notes?.(id)}
                  </>
                }
                control={control(id)}
                onLook={onLook}
              />
              {parts.length > 0 ? (
                <div
                  inert={!open}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                    open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  {/* 行底色往左右各探出 12px，裁高度的盒子也让出同样的宽度。 */}
                  <div className="-mx-3 min-h-0 overflow-hidden px-3">
                    <ul className={nested ? undefined : "ml-1 border-l-2 border-sn-line pl-4"}>
                      {parts.map((part) => branch(part.id, true))}
                    </ul>
                  </div>
                </div>
              ) : null}
            </li>
          );
        };

        return (
          <section key={group.id} aria-labelledby={`${scope}-portal-group-${group.id}`}>
            <h4
              id={`${scope}-portal-group-${group.id}`}
              className="mb-1 text-xs leading-5 font-medium text-sn-label3"
            >
              {t(`portal_features.group.${group.id}`)}
            </h4>
            <ul>
              {group.features
                .filter(({ item }) => !item.requires || !present.has(item.requires))
                .map(({ id }) => branch(id, false))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
