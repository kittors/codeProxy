import { hasVendorIcon, VendorIcon } from "@code-proxy/assets";
import { Cpu } from "../icons";
import { cn } from "../utils/selectStyles";

export type ModelIconSize = 12 | 14 | 16 | 20 | 24;

export interface ModelIconProps {
  modelId: string;
  size?: ModelIconSize;
  /** 当图标放置在恒定深色容器内时传 "dark"，确保单色图标可见。 */
  surface?: "auto" | "dark";
  className?: string;
}

/**
 * 统一的模型/厂商图标：已知厂商绘制官方 SVG 图标，未识别的名称统一使用中性 Cpu 图标占位，
 * 避免留空或退化为字母。
 */
export function ModelIcon({ modelId, size = 16, surface = "auto", className }: ModelIconProps) {
  const known = hasVendorIcon(modelId);
  return (
    <span
      data-testid="model-icon"
      data-vendor={known ? "known" : "fallback"}
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        !known && "text-sn-label3",
        className,
      )}
    >
      {known ? <VendorIcon modelId={modelId} size={size} surface={surface} /> : <Cpu size={size} />}
    </span>
  );
}
