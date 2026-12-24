import type { ReactNode } from "react";
import { Tag, type TagTone } from "@code-proxy/ui";

// 请求详情里的小标签：统一委托 Tag 组件渲染，保留语义淡底色。
const TAG_TONE = {
  neutral: "neutral",
  info: "info",
  warning: "warn",
  success: "ok",
  danger: "bad",
} as const satisfies Record<string, TagTone>;

export type DetailBadgeTone = keyof typeof TAG_TONE;

export function DetailBadge({ tone, children }: { tone: DetailBadgeTone; children: ReactNode }) {
  return <Tag tone={TAG_TONE[tone]}>{children}</Tag>;
}
