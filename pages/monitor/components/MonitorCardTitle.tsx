import type { SatinIconComponent } from "@code-proxy/ui/icons";
import type { ReactNode } from "react";
import { HUE_GLYPH, iconHueClass, type Hue } from "@code-proxy/ui";

/**
 * 卡片标题：线性图标 + 标题，可带一个右侧的小注（比如「最近 60 分钟」）。
 *
 * 图标着色为多彩时，图标默认按全站「图标 → 色相」注册表着色（同一个图标到哪儿都是同一种
 * 颜色）；卡片讲的是某个指标时传 `hue`，用该指标的身份色（耗时靛蓝、实时流量请求蓝……），
 * 和卡片里的图表对得上。单色时是中性的弱化墨色。
 */
export function MonitorCardTitle({
  icon: Icon,
  hue,
  label,
  note,
}: {
  icon: SatinIconComponent;
  hue?: Hue;
  label: string;
  note?: ReactNode;
}) {
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
      {/* 图标不参与基线：否则它把标题顶高，右边的小注就落在标题基线下面几像素。 */}
      <span className="flex min-w-0 items-baseline gap-2">
        <Icon
          size={16}
          className={`shrink-0 self-center text-sn-label3 ${hue ? HUE_GLYPH[hue] : iconHueClass(Icon)}`}
          aria-hidden="true"
        />
        <span>{label}</span>
      </span>
      {note ? <span className="text-xs leading-4 font-normal text-sn-label3">{note}</span> : null}
    </span>
  );
}

/** 一行写完的「现在没有」：用在平时就常常是空的地方，不值得为它占一大块。 */
export function MonitorQuietLine({
  icon: Icon,
  title,
  description,
}: {
  icon: SatinIconComponent;
  title: string;
  description?: string;
}) {
  return (
    <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-5">
      <span className="flex items-baseline gap-2 font-medium text-sn-label2">
        <Icon size={14} className="shrink-0 self-center text-sn-label3" aria-hidden="true" />
        {title}
      </span>
      {description ? <span className="text-sn-label3">{description}</span> : null}
    </p>
  );
}
