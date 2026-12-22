import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
} from "react";
import {
  numberFlow,
  reduced as satinReducedMotion,
  type NumberFlowHandle,
  type NumberFlowStyle,
} from "satin-ui";

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

const defaultNumberFormat = (value: number) => Number(value).toLocaleString();

export type NumberFlowEffect = NumberFlowStyle;

export interface NumberFlowProps {
  /** 真实底层数值，用于精确判断增大（向上滚）或减小（向下滚）方向。 */
  value: number;
  /** 数值格式化函数，适配 50.1K / 98.9% / 7.19B / $2,741.88 / 50,059 / 时长 / 速率等。 */
  format?: (value: number) => string;
  /** Satin 四种动效风格：主 KPI / 汇总 / 监控 / 金额 / Token / 分页默认 roll，小角标/徽标推荐 fade。 */
  effect?: NumberFlowEffect;
  /** 可选覆盖减少动态效果判断；省略时默认跟随系统 prefers-reduced-motion 与 .sn-reduce-motion。 */
  reduced?: boolean;
  /** 附加到 `.sn-nf` 根节点的类名（避免传入 block/flex/grid 覆盖 `.sn-nf` 的 inline-flex）。 */
  className?: string;
  /** 附加到 `.sn-nf` 根节点的行内样式。 */
  style?: CSSProperties;
  /** 覆盖自动生成的 `aria-label`（默认同步为格式化后的完整字符串）。 */
  ariaLabel?: string;
  "data-testid"?: string;
}

/**
 * 基于 Satin 原件 `numberFlow` 引擎的 React 统一原语：
 * - 单一 `.sn-nf` 根节点直挂 Satin 引擎，零多余外层包裹、零重复 aria-label、React 19 重渲染不丢节点；
 * - 首次挂载 `instant: true` 直显不乱滚；后续依据真实底层 `value` 增减决定向上/向下滚，从个位起每 30ms 连锁反应；
 * - 仅在 `value` 未变但 `format` 输出规则变化（如切语言/币种）时无动画同步刷新，绝不打断正常滚动动画；
 * - 卸载时调用 `destroy()` 彻底回收定时器、动态挂载的 SVG `<filter>` 及进行中的 WAAPI 动画。
 */
export function NumberFlow({
  value,
  format = defaultNumberFormat,
  effect = "roll",
  reduced,
  className,
  style,
  ariaLabel,
  "data-testid": testId,
}: NumberFlowProps) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const formattedLabel = format(safeValue);
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const handleRef = useRef<NumberFlowHandle | null>(null);
  const formatRef = useRef(format);
  formatRef.current = format;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const latestValueRef = useRef(safeValue);
  latestValueRef.current = safeValue;
  const latestEffectRef = useRef(effect);
  latestEffectRef.current = effect;
  const lastValueRef = useRef(safeValue);
  const lastFormattedRef = useRef(formattedLabel);
  const lastEffectRef = useRef(effect);

  useIsomorphicLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const mountValue = latestValueRef.current;
    const mountEffect = latestEffectRef.current;
    const handle = numberFlow(el, {
      value: mountValue,
      format: (v: number) => formatRef.current(v),
      style: mountEffect,
      reduced: () =>
        reducedRef.current !== undefined ? reducedRef.current : satinReducedMotion(),
    });
    handleRef.current = handle;
    lastValueRef.current = mountValue;
    lastFormattedRef.current = formatRef.current(mountValue);
    lastEffectRef.current = mountEffect;
    return () => {
      handle.destroy();
      handleRef.current = null;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    const handle = handleRef.current;
    const el = hostRef.current;
    if (!handle || !el) return;

    if (lastEffectRef.current !== effect) {
      lastEffectRef.current = effect;
      handle.setStyle(effect);
    }

    if (lastValueRef.current !== safeValue) {
      lastValueRef.current = safeValue;
      lastFormattedRef.current = formattedLabel;
      handle.set(safeValue);
    } else if (lastFormattedRef.current !== formattedLabel) {
      lastFormattedRef.current = formattedLabel;
      handle.set(safeValue, { instant: true });
    }

    if (ariaLabel !== undefined) {
      el.setAttribute("aria-label", ariaLabel);
    }
  }, [ariaLabel, effect, formattedLabel, safeValue]);

  const mergedClassName = className ? `sn-nf ${className}` : "sn-nf";

  return (
    <span
      ref={hostRef}
      className={mergedClassName}
      style={style}
      data-nf-style={effect}
      data-testid={testId}
      aria-label={ariaLabel ?? formattedLabel}
    />
  );
}

export interface NumberFlowToken {
  value: number;
  format?: (value: number) => string;
  effect?: NumberFlowEffect;
  className?: string;
}

export interface NumberFlowTextProps {
  /**
   * 含 `{{key}}` 占位符的已本地化模板（例如由 `t(key, { count: "{{count}}" })` 生成），
   * 保证中/英/俄不同语序下每个动态数字都能接入 `<NumberFlow>` 且保留静态文本不动。
   */
  template: string;
  tokens: Record<string, NumberFlowToken>;
  effect?: NumberFlowEffect;
  className?: string;
  "aria-live"?: "off" | "polite" | "assertive";
  "data-testid"?: string;
}

const TOKEN_SPLIT_RE = /(\{\{[a-zA-Z0-9_]+\}\})/g;

/**
 * 多语言句内动态数字渲染器：把 i18n 句中的 `{{key}}` 替换为真实底层数值驱动的 `<NumberFlow>`，
 * 外层统一维护完整可读 `aria-label`（兼顾读屏与语序无关的动画稳定）。
 */
export function NumberFlowText({
  template,
  tokens,
  effect = "roll",
  className,
  "aria-live": ariaLive,
  "data-testid": testId,
}: NumberFlowTextProps) {
  const parts = template.split(TOKEN_SPLIT_RE);
  const readableText = parts
    .map((part) => {
      if (part.startsWith("{{") && part.endsWith("}}")) {
        const key = part.slice(2, -2);
        const token = tokens[key];
        if (token) {
          const safe = Number.isFinite(token.value) ? token.value : 0;
          return (token.format ?? defaultNumberFormat)(safe);
        }
      }
      return part;
    })
    .join("");

  return (
    <span
      className={["inline-flex items-baseline whitespace-nowrap tabular-nums", className]
        .filter(Boolean)
        .join(" ")}
      aria-live={ariaLive}
      data-flow-text={readableText}
      data-testid={testId}
    >
      {parts.map((part, index) => {
        if (part.startsWith("{{") && part.endsWith("}}")) {
          const key = part.slice(2, -2);
          const token = tokens[key];
          if (token) {
            return (
              <NumberFlow
                key={`${key}-${index}`}
                value={token.value}
                format={token.format}
                effect={token.effect ?? effect}
                className={token.className}
              />
            );
          }
        }
        if (!part) return null;
        return (
          <Fragment key={`txt-${index}`}>
            <span className="whitespace-pre">{part}</span>
          </Fragment>
        );
      })}
    </span>
  );
}
