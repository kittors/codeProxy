import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { KnownPortalFeature } from "./model";

/** 说明文字的 id，开关用它做 aria-describedby。 */
export const portalFeatureDescId = (scope: string, id: KnownPortalFeature) =>
  `${scope}-portal-${id}`;

/** 一项门户功能：名字和一句说明在左，开关在右。长什么样看旁边的画面，这里不再配图标。 */
export function PortalFeatureRow({
  id,
  scope,
  badge,
  notes,
  control,
  onLook,
}: {
  id: KnownPortalFeature;
  scope: string;
  badge?: ReactNode;
  notes?: ReactNode;
  control: ReactNode;
  /** 指针或焦点落到这一行：画面里把它描出来。 */
  onLook?: (id: KnownPortalFeature | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      data-portal-feature={id}
      className="-mx-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 rounded-xl px-3 py-2 transition-colors hover:bg-sn-hover"
      onPointerEnter={() => onLook?.(id)}
      onPointerLeave={() => onLook?.(null)}
      onFocus={() => onLook?.(id)}
      onBlur={() => onLook?.(null)}
    >
      <div className="min-w-0">
        <p className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 font-medium text-sn-label">
          {t(`portal_features.name.${id}`)}
          {badge}
        </p>
        <p
          id={portalFeatureDescId(scope, id)}
          className="mt-0.5 text-xs leading-5 text-pretty text-sn-label3"
        >
          {t(`portal_features.desc.${id}`)}
        </p>
        {notes}
      </div>
      <div className="flex min-h-5 items-center">{control}</div>
    </div>
  );
}
