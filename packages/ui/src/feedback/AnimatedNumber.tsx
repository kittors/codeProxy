import { NumberFlow, type NumberFlowEffect } from "./NumberFlow";

/**
 * 基于 Satin `<NumberFlow />` 的逐位滚动数字展示（保留原组件名与签名兼容存量调用）：
 * - 只滚动发生变化的数位（增大向上、减小向下，个位起 30ms 级联）；
 * - 位数增减时新位平滑展开、旧位平滑收起，逗号/小数点/单位稳住不乱跳；
 * - 尊重系统减少动态效果设置，并保留完整的 `aria-label` 与读屏文本。
 */
export function AnimatedNumber({
  value,
  format,
  style = "roll",
  className,
}: {
  value: number;
  format: (value: number) => string;
  /** 保留兼容旧调用签名；Satin NumberFlow 由位差自动计算物理节奏。 */
  durationMs?: number;
  style?: NumberFlowEffect;
  className?: string;
}) {
  return <NumberFlow value={value} format={format} effect={style} className={className} />;
}
