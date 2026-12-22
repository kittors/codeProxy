import { useId, type ChangeEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { RoutingConfigSupport } from "@code-proxy/api-client/endpoints/routing-config";
import { TextInput } from "@code-proxy/ui";
import { DEFAULT_STICKY_MAX_REQUESTS, type RoutingSticky } from "@features/visual-config-editor";
import { InfoTooltip } from "./fields";
import type { StreamGuardsDraft } from "./streamGuards";

/** Typed text is only accepted while it matches the pattern. */
const acceptMatching =
  (pattern: RegExp, apply: (value: string) => void) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.currentTarget.value;
    if (pattern.test(value)) apply(value);
  };

/** 并排字段：标签行固定 24px（与 InfoTooltip 同高），说明放在控件下方 4px，保证两列控件顶边齐平。 */
function AlignedLimitField({
  label,
  hint,
  tooltip,
  children,
}: {
  label: string;
  hint?: string;
  tooltip?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex min-w-0 flex-col content-start">
      <div className="flex min-h-6 items-center gap-1">
        <label htmlFor={id} className="text-sm leading-5 font-medium text-sn-label">
          {label}
        </label>
        {tooltip ? <InfoTooltip content={tooltip} /> : null}
      </div>
      <div className="mt-1">{children({ id, describedBy: hint ? hintId : undefined })}</div>
      {hint ? (
        <p id={hintId} className="mt-1 text-xs leading-4 text-sn-label3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Session-sticky limits, shown while sticky scheduling is on. */
export function StickyLimitFields({
  sticky,
  disabled,
  onChange,
}: {
  sticky: RoutingSticky;
  disabled?: boolean;
  onChange: (patch: Partial<RoutingSticky>) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <AlignedLimitField
        label={t("channel_groups_page.sticky_max_requests_label")}
        hint={t("channel_groups_page.sticky_max_requests_hint")}
      >
        {({ id, describedBy }) => (
          <TextInput
            id={id}
            value={sticky.maxRequests}
            onChange={acceptMatching(/^\d*$/, (maxRequests) => onChange({ maxRequests }))}
            placeholder={String(DEFAULT_STICKY_MAX_REQUESTS)}
            inputMode="numeric"
            aria-label={t("channel_groups_page.sticky_max_requests_label")}
            aria-describedby={describedBy}
            disabled={disabled}
          />
        )}
      </AlignedLimitField>
      <AlignedLimitField
        label={t("channel_groups_page.sticky_release_label")}
        hint={t("channel_groups_page.sticky_release_hint")}
      >
        {({ id, describedBy }) => (
          <TextInput
            id={id}
            value={sticky.releaseAtLoad}
            onChange={acceptMatching(/^\d*\.?\d*$/, (releaseAtLoad) => onChange({ releaseAtLoad }))}
            placeholder="0.8"
            inputMode="decimal"
            aria-label={t("channel_groups_page.sticky_release_label")}
            aria-describedby={describedBy}
            disabled={disabled}
          />
        )}
      </AlignedLimitField>
    </div>
  );
}

/**
 * The first-token timeout and the busy-wait cap. Each appears only when the
 * backend advertises it: the panel updates on its own schedule, and an older
 * backend would neither store nor enforce a value typed here.
 */
export function StreamGuardFields({
  draft,
  support,
  disabled,
  onChange,
}: {
  draft: StreamGuardsDraft;
  support: RoutingConfigSupport;
  disabled?: boolean;
  onChange: (patch: Partial<StreamGuardsDraft>) => void;
}) {
  const { t } = useTranslation();
  if (!support.channelGroupFirstTokenTimeout && !support.channelGroupBusyWait) return null;
  const scope = t("channel_groups_page.stream_guards_scope_tooltip");
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      {support.channelGroupFirstTokenTimeout ? (
        <AlignedLimitField
          label={t("channel_groups_page.first_token_timeout_label")}
          tooltip={scope}
          hint={t("channel_groups_page.first_token_timeout_hint")}
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              value={draft.firstTokenTimeout}
              onChange={acceptMatching(/^\d*$/, (firstTokenTimeout) => onChange({ firstTokenTimeout }))}
              placeholder={t("channel_groups_page.first_token_timeout_placeholder")}
              inputMode="numeric"
              aria-label={t("channel_groups_page.first_token_timeout_label")}
              aria-describedby={describedBy}
              disabled={disabled}
            />
          )}
        </AlignedLimitField>
      ) : null}
      {support.channelGroupBusyWait ? (
        <AlignedLimitField
          label={t("channel_groups_page.busy_wait_label")}
          tooltip={scope}
          hint={t("channel_groups_page.busy_wait_hint")}
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              value={draft.busyWaitMax}
              onChange={acceptMatching(/^\d*$/, (busyWaitMax) => onChange({ busyWaitMax }))}
              placeholder={t("channel_groups_page.busy_wait_placeholder")}
              inputMode="numeric"
              aria-label={t("channel_groups_page.busy_wait_label")}
              aria-describedby={describedBy}
              disabled={disabled}
            />
          )}
        </AlignedLimitField>
      ) : null}
    </div>
  );
}
