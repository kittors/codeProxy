import { useEffect, useRef, useState, type FormEventHandler, type ReactNode, type RefObject } from "react";
import type { RouterMood } from "./RouterFace";
import { WaterTank, type WaterTankHandle } from "./WaterTank";
import "../styles/entry.css";

/** 水面离箱顶多少像素：空着的时候，和字打满的时候。 */
const LOW = 132;
const HIGH = 74;
const FULL_AT = 24;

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
  formRef,
  onSubmit,
  testId,
  children,
}: {
  title: string;
  hint: string;
  error?: ReactNode;
  busy: boolean;
  /** 已输入的长度。 */
  filled: number;
  formRef?: RefObject<HTMLFormElement | null>;
  onSubmit: () => void;
  testId?: string;
  children: ReactNode;
}) {
  const tank = useRef<WaterTankHandle | null>(null);
  const [near, setNear] = useState(false);
  const [focused, setFocused] = useState(false);
  const mood: RouterMood = error
    ? "worried"
    : busy || filled > 0
      ? "reading"
      : near || focused
        ? "calm"
        : "asleep";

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
        top={busy ? HIGH - 14 : LOW - (LOW - HIGH) * Math.min(1, filled / FULL_AT)}
        mood={mood}
        busy={busy}
        overlay={<div className="dk-entry-panel">{children}</div>}
      >
        {(submerged) =>
          error ? (
            <div role={submerged ? undefined : "alert"} className="dk-entry-error">
              {error}
            </div>
          ) : (
            <div className="dk-entry-head">
              <p className="dk-entry-title">{title}</p>
              <p className="dk-tank-sub">{hint}</p>
            </div>
          )
        }
      </WaterTank>
    </form>
  );
}
