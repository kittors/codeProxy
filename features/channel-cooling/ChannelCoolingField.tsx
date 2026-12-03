import { useTranslation } from "react-i18next";
import { Select } from "@code-proxy/ui";
import type { CoolingMode } from "./coolingMode";

interface ChannelCoolingFieldProps {
  value: CoolingMode;
  onChange: (mode: CoolingMode) => void;
  /** 说明文字讲的是渠道还是账号。 */
  scope: "channel" | "account";
  /** section：供应商弹窗里的一组字段；field：账号详情里的一个字段，标题小一号。 */
  variant?: "section" | "field";
  /** stacked（默认）：垂直堆叠；inline：左标题说明、右定宽下拉，适合设置行流式布局。 */
  layout?: "stacked" | "inline";
}

/**
 * 429/5xx 冷却开关：跟随全局、关闭、开启三选一。供应商渠道和 OAuth 账号共用。
 */
export function ChannelCoolingField({
  value,
  onChange,
  scope,
  variant = "section",
  layout = "stacked",
}: ChannelCoolingFieldProps) {
  const { t } = useTranslation();
  const label = t("channel_cooling.label");
  const hint = t(scope === "account" ? "channel_cooling.hint_account" : "channel_cooling.hint_channel");
  const selectControl = (
    <Select
      value={value}
      onChange={(next) => onChange(next as CoolingMode)}
      options={[
        { value: "", label: t("channel_cooling.inherit") },
        { value: "off", label: t("channel_cooling.off") },
        { value: "on", label: t("channel_cooling.on") },
      ]}
      aria-label={label}
      className="w-full"
    />
  );

  if (layout === "inline") {
    return (
      <div className="grid grid-cols-1 items-center gap-x-8 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <p className="text-sm font-medium text-sn-label">{label}</p>
          <p className="mt-0.5 text-xs leading-5 text-sn-label3">{hint}</p>
        </div>
        <div className="min-w-0 sm:w-full">{selectControl}</div>
      </div>
    );
  }

  return (
    <div className="grid items-center gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(13rem,18rem)]">
      <div className="min-w-0">
        <p
          className={
            variant === "section"
              ? "text-sm font-semibold text-sn-label"
              : "text-xs font-semibold text-sn-label2"
          }
        >
          {label}
        </p>
        <p className="mt-1 text-xs leading-5 text-sn-label3">{hint}</p>
      </div>
      <div className="min-w-0 sm:w-full sm:justify-self-end">{selectControl}</div>
    </div>
  );
}
