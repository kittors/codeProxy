import type { ComponentProps, ReactNode } from "react";
import type { ECBasicOption } from "echarts/types/dist/shared";
import { Icon } from "satin-ui/react";
import { Card, EChart, Skeleton, type Hue } from "@code-proxy/ui";

type SatinIconName = ComponentProps<typeof Icon>["name"];

/**
 * 仪表盘指标卡（对齐 Satin `.sn-panel` + `.sn-stat` + no-icon-box 规范）：
 * 克制裸矢量图标 + 标签 + 等宽数字主值 + 说明 + 底部趋势微图，去掉旧版花哨彩色底块。
 */
export function DashboardKpiCard({
  title,
  value,
  hint,
  icon,
  option,
  pending = false,
}: {
  title: string;
  value: ReactNode;
  hint: ReactNode;
  icon: SatinIconName;
  /** 保留类型参数供调用方语义标记，视觉严格遵循 Satin 单色图标规范。 */
  hue?: Hue;
  option: ECBasicOption;
  /** 还没有数据：数值、说明、走势都先画占位，不拿 0 冒充。 */
  pending?: boolean;
}) {
  return (
    <Card className="h-full" bodyClassName="mt-0 flex h-full min-w-0 flex-col">
      <div className="flex items-center gap-2">
        <Icon name={icon} size={16} className="shrink-0 text-sn-label3" aria-hidden="true" />
        <span className="min-w-0 truncate text-xs font-medium text-sn-label2">{title}</span>
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-sn-label tabular-nums">
        {pending ? (
          <span className="flex h-8 items-center">
            <Skeleton data-dashboard-kpi-skeleton="true" className="h-5 w-24" />
          </span>
        ) : (
          value
        )}
      </div>
      <div className="mt-2 text-xs text-sn-label3 tabular-nums">
        {pending ? (
          <span className="flex h-4 items-center">
            <Skeleton className="h-2 w-36 opacity-60" rounded="sm" />
          </span>
        ) : (
          hint
        )}
      </div>
      <div className="mt-auto pt-3">
        {pending ? (
          <span className="flex h-10 items-end">
            <Skeleton className="h-6 w-full [mask-image:linear-gradient(#000,transparent)]" />
          </span>
        ) : (
          <EChart option={option} className="h-10" overflowVisible />
        )}
      </div>
    </Card>
  );
}
