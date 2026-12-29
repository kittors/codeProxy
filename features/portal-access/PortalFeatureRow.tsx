import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DialogIcon } from "@code-proxy/ui";
import {
  Activity,
  CalendarClock,
  EyeOff,
  Gauge,
  KeyRound,
  MessageSquareText,
  RefreshCw,
  Wallet,
} from "@code-proxy/ui/icons";
import type { KnownPortalFeature } from "./model";

const FEATURE_ICON: Record<KnownPortalFeature, ReactNode> = {
  "service-status": <Activity />,
  "account-pools": <Gauge />,
  "reset-periods": <CalendarClock />,
  "quota-resets": <RefreshCw />,
  "manage-keys": <KeyRound />,
  "sensitive-words": <MessageSquareText />,
  "privacy-masking": <EyeOff />,
  billing: <Wallet />,
};

/** 说明文字的 id，开关用它做 aria-describedby。 */
export const portalFeatureDescId = (scope: string, id: KnownPortalFeature) =>
  `${scope}-portal-${id}`;

/**
 * 一项门户功能：图标、名字、用户会看到什么，右边是开关或结果。
 * 门户设置、额度模板和用户的「门户功能」三处共用，名字和说明只写一份。
 */
export function PortalFeatureRow({
  id,
  scope,
  nested = false,
  brief = false,
  badge,
  notes,
  control,
}: {
  id: KnownPortalFeature;
  scope: string;
  /** 是上一项的一部分：往里缩一格。 */
  nested?: boolean;
  /** 只要名字，不写用户会看到什么：查某个用户时，要看的是能不能用、为什么。 */
  brief?: boolean;
  badge?: ReactNode;
  notes?: ReactNode;
  control: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <li
      data-portal-feature={id}
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 py-3 ${nested ? "pl-5 sm:pl-11" : ""}`}
    >
      <DialogIcon size="sm">{FEATURE_ICON[id]}</DialogIcon>
      <div className="min-w-0">
        <p className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 font-medium text-sn-label">
          {t(`portal_features.name.${id}`)}
          {badge}
        </p>
        {brief ? null : (
          <p
            id={portalFeatureDescId(scope, id)}
            className="mt-0.5 max-w-prose text-xs leading-5 text-sn-label3"
          >
            {t(`portal_features.desc.${id}`)}
          </p>
        )}
        {notes}
      </div>
      <div className="flex min-h-8 items-center">{control}</div>
    </li>
  );
}
