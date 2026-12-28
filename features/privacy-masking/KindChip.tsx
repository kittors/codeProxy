import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatInteger } from "@code-proxy/domain";
import { Tag, type TagTone } from "@code-proxy/ui";
import { KNOWN_KINDS, kindStyle, maskCategory, type MaskCategory } from "./maskKinds";
import "./masking.css";

// 脱敏类目色是产品特色：天蓝和琥珀直接映射到 Tag 语义色，紫色和青绿通过覆写类完整保留。
const CATEGORY_TAG_PROPS: Record<MaskCategory, { tone: TagTone; className?: string }> = {
  secret: {
    tone: "neutral",
    className: "!bg-violet-500/10 !text-violet-700 dark:!bg-violet-400/15 dark:!text-violet-200",
  },
  personal: { tone: "info" },
  word: { tone: "warn" },
  rule: {
    tone: "neutral",
    className: "!bg-teal-500/10 !text-teal-700 dark:!bg-teal-400/15 dark:!text-teal-200",
  },
};

/** 内置类型的名字有译文；用户规则的类型名原样显示。 */
export function useKindLabel() {
  const { t } = useTranslation();
  return (kind: string) => (KNOWN_KINDS.includes(kind) ? t(`privacy_masking.kind.${kind}`) : kind);
}

/**
 * 类型标签：类目色的圆点、类型名，可带「×N」。
 *
 * 放进定宽的列里（请求列表的标签列、按值排行的类型列）时不能把列撑破：最宽不超过父容器，放不下时
 * 只截类型名（俄文「Имя пользователя」这类长名），圆点和计数总在，悬停看全名。
 */
export function KindChip({ kind, count }: { kind: string; count?: number }) {
  const label = useKindLabel();
  const style = kindStyle(kind);
  const tagProps = CATEGORY_TAG_PROPS[maskCategory(kind)];
  const name = label(kind);
  return (
    <Tag
      title={name}
      tone={tagProps.tone}
      className={["max-w-full min-w-0", tagProps.className].filter(Boolean).join(" ")}
    >
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${style.dot}`} />
      <span className="truncate">{name}</span>
      {count !== undefined ? <span className="shrink-0 tabular-nums opacity-80">×{formatInteger(count)}</span> : null}
    </Tag>
  );
}

/** 只有类目色圆点。 */
export function KindDot({ kind }: { kind: string }) {
  return <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${kindStyle(kind).dot}`} />;
}

/** 正文里的一个值：和流向图上的标签同一种小片，`masked` 是已经换成占位符的样子。 */
export function MaskValue({
  kind,
  masked = false,
  dim = false,
  children,
}: {
  kind: string;
  masked?: boolean;
  dim?: boolean;
  children: ReactNode;
}) {
  return (
    <mark
      className="pm-value"
      data-masked={masked ? "" : undefined}
      data-dim={dim ? "" : undefined}
      style={{ "--c": kindStyle(kind).stroke } as CSSProperties}
    >
      {children}
    </mark>
  );
}
