import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type Ref,
} from "react";
import { Swap } from "@features/portal-desk";
import { CODE_LENGTH, type CodeState } from "./useSignup";

const SLOTS = Array.from({ length: CODE_LENGTH }, (_, index) => index);

/** 输入法可能给全角数字；邮件里整段复制过来时，只要里面那六位。 */
export function digitsOf(raw: string): string {
  const text = raw.normalize("NFKC");
  return (text.match(/(?<!\d)\d{6}(?!\d)/)?.[0] ?? text.replace(/\D+/g, "")).slice(0, CODE_LENGTH);
}

/**
 * 六格验证码。看着是六个格子，其实是盖在上面的一个透明输入框：手机短信和邮件的自动填充、粘贴、
 * 读屏、左右键和退格都是系统自己的，不用六个框互相接力。格子只负责把它的内容画出来。
 */
export function CodeCells({
  value,
  state,
  label,
  describedBy,
  inputRef,
  onChange,
}: {
  value: string;
  state: CodeState;
  label: string;
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [caret, setCaret] = useState<number | null>(null);

  const setRefs = (node: HTMLInputElement | null) => {
    input.current = node;
    if (typeof inputRef === "function") inputRef(node);
    else if (inputRef) inputRef.current = node;
  };

  /** 光标落在已有数字上时选中那一位，接着打就是替换它，不会把后面的挤出去。 */
  const settle = () => {
    const node = input.current;
    if (!node || document.activeElement !== node) {
      setCaret(null);
      return;
    }
    const at = Math.min(node.selectionStart ?? node.value.length, CODE_LENGTH - 1);
    if (node.selectionStart === node.selectionEnd && at < node.value.length && node.value.length < CODE_LENGTH + 1) {
      if (node.selectionStart === at) node.setSelectionRange(at, at + 1);
    }
    setCaret(at);
  };
  useEffect(() => {
    document.addEventListener("selectionchange", settle);
    return () => document.removeEventListener("selectionchange", settle);
  }, []);

  // 光标不在框里时按下粘贴，也认：复制完切回来直接粘就行。
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      const digits = digitsOf(event.clipboardData?.getData("text") ?? "");
      if (digits.length !== CODE_LENGTH) return;
      event.preventDefault();
      input.current?.focus();
      change.current(digits);
    };
    // 去邮箱看完码再切回来，光标还在等着。
    const onReturn = () => {
      if (document.visibilityState === "visible" && document.activeElement === document.body) input.current?.focus();
    };
    document.addEventListener("paste", onPaste);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  /** 点第几格，光标就到第几格；点空格子落在第一个没填的上。 */
  const point = (event: ReactMouseEvent<HTMLDivElement>) => {
    const node = input.current;
    if (!node) return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * CODE_LENGTH);
    const at = Math.max(0, Math.min(index, node.value.length));
    node.focus();
    node.setSelectionRange(at, Math.min(at + 1, node.value.length));
    settle();
  };

  const active = caret === null || state === "checking" || state === "ok" ? -1 : Math.min(caret, value.length);
  return (
    <div className="dk-code" data-state={state} onMouseDown={point}>
      {SLOTS.map((index) => (
        <span
          key={index}
          className="dk-code-cell"
          data-active={index === active ? "" : undefined}
          data-filled={value[index] ? "" : undefined}
          style={{ "--i": index } as CSSProperties}
          aria-hidden="true"
        >
          <Swap id={value[index] ? `${index}-${value[index]}` : "empty"} className="dk-code-digit">
            {value[index] ?? ""}
          </Swap>
        </span>
      ))}
      <input
        ref={setRefs}
        className="dk-code-input"
        value={value}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={state === "bad" ? true : undefined}
        onFocus={settle}
        onBlur={() => setCaret(null)}
        onPaste={(event) => {
          const digits = digitsOf(event.clipboardData.getData("text"));
          if (!digits) return;
          event.preventDefault();
          onChange(digits);
        }}
        onChange={(event) => {
          // 刚输错、数字还没清掉时接着打：旧的六位作废，新打的算第一位。
          const raw = event.target.value.normalize("NFKC").replace(/\D+/g, "");
          onChange(state === "bad" ? raw.replace(value, "").slice(0, CODE_LENGTH) : raw.slice(0, CODE_LENGTH));
        }}
      />
    </div>
  );
}
