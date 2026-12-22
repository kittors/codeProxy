import type { HTMLAttributes, ReactNode } from "react";

export type StatusTagTone = "neutral" | "ok" | "warn" | "bad" | "need" | "run";

export interface StatusTagProps extends HTMLAttributes<HTMLSpanElement> {
  /** Satin 状态圆点语义色：中性 / 正常(绿) / 警告(琥珀) / 错误(红) / 待处理(主色) / 运行中(脉冲) */
  tone?: StatusTagTone;
  /** 是否展示 6px 语义小圆点（默认开启，对齐 Satin 官方 .sn-tag） */
  dot?: boolean;
  children: ReactNode;
}

const TONE_CLASS: Record<StatusTagTone, string> = {
  neutral: "",
  ok: "sn-ok",
  warn: "sn-warn",
  bad: "sn-bad",
  need: "sn-need",
  run: "sn-run",
};

/**
 * Satin 统一状态胶囊（`.sn-tag`）：
 * 唯一尺寸（高 20px、左右 8px、12/16、500、full 圆角、6px 圆点）；
 * 正常态为中性底 + 绿点，提醒/异常为浅语义底，停用为中性底 + 灰点。
 */
export function StatusTag({
  tone = "neutral",
  dot = true,
  className,
  children,
  ...props
}: StatusTagProps) {
  return (
    <span
      {...props}
      className={[
        "sn-tag",
        TONE_CLASS[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {dot ? <i aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
