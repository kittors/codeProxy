import { useRef, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Check, ShieldCheck, SlidersHorizontal } from "@code-proxy/ui/icons";
import { isPricingEmpty, type ModelRoute, type ModelRule, type Pricing, type QuotaMatrix } from "@code-proxy/api-client";
import { HUE_SOLID, HUE_TILE, cn } from "@code-proxy/ui";
import { summarizePolicy } from "../model/policySummary";
import { RateTag } from "./RateTag";

export interface PickableProfile {
  id: string;
  name: string;
  "quota-limits": QuotaMatrix;
  "model-rules": ModelRule[];
  /** Key 权限模板没有路由。 */
  "model-routes"?: ModelRoute[];
  pricing?: Pricing;
}

/**
 * 选择权限模板：每个模板一行，写明它限了什么、有几条规则 / 路由、多少账号在用——
 * 下拉框只给名字，选之前不知道选的是什么。语义是 radiogroup，方向键移动并选中。
 *
 * 给了 own 时，最前面多一项「不用模板」（id 为空串）。
 */
export function ProfilePicker({
  profiles,
  value,
  onChange,
  boundCounts,
  own,
  ariaLabel,
  disabled = false,
}: {
  profiles: readonly PickableProfile[];
  value: string;
  onChange: (id: string) => void;
  /** 每个模板绑定的账号数。 */
  boundCounts?: ReadonlyMap<string, number>;
  own?: { name: string; hint: string };
  ariaLabel: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const buttonsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const options = [
    ...(own ? [{ id: "", name: own.name, hint: own.hint, pricing: undefined }] : []),
    ...profiles.map((profile) => ({
      id: profile.id,
      name: profile.name,
      pricing: profile.pricing,
      hint: summarizePolicy(t, {
        limits: profile["quota-limits"],
        rules: profile["model-rules"],
        routes: profile["model-routes"],
      }),
    })),
  ];
  const selectedIndex = options.findIndex((option) => option.id === value);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    const backward = event.key === "ArrowUp" || event.key === "ArrowLeft";
    if ((!forward && !backward) || disabled || options.length === 0) return;
    event.preventDefault();
    const base = selectedIndex < 0 ? (forward ? -1 : 0) : selectedIndex;
    const next = options[(base + (forward ? 1 : -1) + options.length) % options.length];
    onChange(next.id);
    buttonsRef.current[next.id]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={ariaLabel} className="space-y-1.5" onKeyDown={onKeyDown}>
      {options.map((profile, index) => {
        const selected = profile.id === value;
        const count = boundCounts?.get(profile.id);
        const Icon = profile.id ? ShieldCheck : SlidersHorizontal;
        return (
          <button
            key={profile.id}
            ref={(node) => {
              buttonsRef.current[profile.id] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (selectedIndex < 0 && index === 0) ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(profile.id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors",
              selected
                ? "border-sn-line-control bg-sn-hover"
                : "border-sn-line bg-sn-raised hover:bg-sn-hover",
              disabled ? "cursor-not-allowed opacity-60" : null,
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                selected ? "bg-sn-accent text-sn-on-primary" : "bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]",
                selected ? HUE_SOLID.violet : HUE_TILE.violet,
              )}
            >
              <Icon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-sn-label">{profile.name}</span>
                {/* own 是在挑 Key 模板：它的倍率从原价算起，定成 1 倍和没定（跟账号一样）是两回事。 */}
                <RateTag pricing={profile.pricing} explicit={Boolean(own) && !isPricingEmpty(profile.pricing)} />
              </span>
              <span className="mt-0.5 block truncate text-xs text-sn-label3">{profile.hint}</span>
            </span>
            {typeof count === "number" ? (
              <span className="shrink-0 text-2xs tabular-nums text-sn-label3">
                {t("access_policy.bound_accounts", { count })}
              </span>
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                selected ? "bg-sn-accent text-sn-on-primary" : "bg-sn-label/[0.06] text-transparent dark:bg-white/[0.08]",
              )}
            >
              <Check size={12} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
