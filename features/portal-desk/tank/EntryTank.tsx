import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type FormEventHandler,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { Swap } from "../shell/Swap";
import type { RouterMood } from "./RouterFace";
import { WaterTank, type WaterTankHandle } from "./WaterTank";
import "../styles/entry.css";

/** 水面离箱顶多少像素：空着的时候，和字打满的时候。 */
const LOW = 132;
const HIGH = 74;
const FULL_AT = 24;
/** 指定了水位时，水面离字底至少这么多，但不低到输入框上。 */
const CLEAR = 16;
const LOWEST = 156;

/**
 * 还没登录、还没输入 Key 时的水箱：输入框和按钮浮在水里，机器人睡在水面上。查到之后同一箱水
 * 亮出额度——从入口到结果看到的是同一件东西。
 *
 * 每打一个字水面就涨一点、溅一下：输入框是密码类型，用它让人知道字确实打进去了。
 * 指针移过来机器人就醒，输入时盯着看，出错时皱眉，水也晃一下。
 */
export function EntryTank({
  title,
  hint,
  error,
  busy,
  filled,
  headId = "",
  head,
  level,
  mood,
  tankRef,
  formRef,
  onSubmit,
  testId,
  children,
}: {
  title: string;
  hint: ReactNode;
  error?: ReactNode;
  busy: boolean;
  /** 已输入的长度。 */
  filled: number;
  /** 水箱上写的是哪一步的话：变了就换一段，不变就原地更新。 */
  headId?: string;
  /** 代替 title 和 hint；submerged 为 true 的是水下那份。 */
  head?: (submerged: boolean) => ReactNode;
  /** 水面涨到哪里，不给就跟着已输入的长度走：0 是空着，1 是字打满，更大就漫过水箱上的字。 */
  level?: number;
  /** 不给就看状态：出错皱眉，输入时盯着看。 */
  mood?: RouterMood;
  tankRef?: Ref<WaterTankHandle>;
  formRef?: RefObject<HTMLFormElement | null>;
  onSubmit: () => void;
  testId?: string;
  children: ReactNode;
}) {
  const tank = useRef<WaterTankHandle | null>(null);
  const [near, setNear] = useState(false);
  const [focused, setFocused] = useState(false);
  const shownMood: RouterMood = mood ?? (error
    ? "worried"
    : busy || filled > 0
      ? "reading"
      : near || focused
        ? "calm"
        : "asleep");
  const rise = level ?? Math.min(1, filled / FULL_AT);

  useImperativeHandle(tankRef, () => ({ splash: (at, force) => tank.current?.splash(at, force) }));

  // 字多时会折行，手机上、俄语里尤其常见。水面停在字上就看不清，所以按字实际有多高往下让。
  const words = useRef<HTMLSpanElement | null>(null);
  const [wordsBottom, setWordsBottom] = useState(0);
  const settles = level !== undefined && level <= 1;
  useEffect(() => {
    const node = words.current;
    if (!node || !settles || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      const box = node.closest(".dk-tank");
      if (box) setWordsBottom(node.getBoundingClientRect().bottom - box.getBoundingClientRect().top);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [settles]);
  const surface = LOW - (LOW - HIGH) * rise;
  const clear = settles ? Math.min(LOWEST, Math.max(surface, wordsBottom + CLEAR)) : surface;

  const typed = useRef(filled);
  useEffect(() => {
    if (typed.current === filled) return;
    const grew = filled > typed.current;
    typed.current = filled;
    tank.current?.splash(0.12 + ((filled * 0.047) % 0.6), grew ? 2.6 : -1.4);
  }, [filled]);

  const failed = Boolean(error);
  useEffect(() => {
    if (failed) tank.current?.splash(0.5, 7);
  }, [failed]);

  const submit: FormEventHandler = (event) => {
    event.preventDefault();
    tank.current?.splash(0.5, 6);
    onSubmit();
  };

  return (
    <form
      ref={formRef}
      className="dk-entry-tank"
      noValidate
      data-busy={busy ? "" : undefined}
      data-error={failed ? "" : undefined}
      data-testid={testId}
      onSubmit={submit}
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <WaterTank
        ref={tank}
        level={0.5}
        top={busy && !settles ? HIGH - 14 : clear}
        mood={shownMood}
        busy={busy}
        overlay={<div className="dk-entry-panel">{children}</div>}
      >
        {(submerged) => (
          <Swap
            id={error ? "error" : `head-${headId}`}
            className="dk-entry-words"
            ref={submerged ? undefined : words}
          >
            {error ? (
              <span role={submerged ? undefined : "alert"} className="dk-entry-error">
                {error}
              </span>
            ) : head ? (
              head(submerged)
            ) : (
              <span className="dk-entry-head">
                <span className="dk-entry-title">{title}</span>
                <span className="dk-tank-sub">{hint}</span>
              </span>
            )}
          </Swap>
        )}
      </WaterTank>
    </form>
  );
}
