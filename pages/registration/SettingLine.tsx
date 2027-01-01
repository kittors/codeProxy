import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { TextInput, ToggleSwitch } from "@code-proxy/ui";

const ROW = "-mx-3 rounded-xl px-3 py-2 transition-colors hover:bg-sn-hover";
const NAME = "text-sm leading-5 font-medium text-sn-label";
const DESC = "mt-0.5 text-xs leading-5 text-pretty text-sn-label3";

/** 一个开关：名字和一句说明在左，开关在右，还差什么写在说明下面。 */
export function SwitchLine({
  label,
  description,
  checked,
  disabled,
  onChange,
  children,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={`${ROW} grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4`}>
      <div className="min-w-0">
        <p className={NAME}>{label}</p>
        <p id={id} className={DESC}>
          {description}
        </p>
        {children}
      </div>
      <div className="flex min-h-5 items-center">
        <ToggleSwitch
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
          ariaLabel={label}
          aria-describedby={id}
        />
      </div>
    </div>
  );
}

/** 在别处改的一项：这里只说现在是什么样，后面跟着去改的入口。 */
export function TextLine({ label, to, action, children }: { label: string; to: string; action: string; children: ReactNode }) {
  return (
    <div className={ROW}>
      <p className={NAME}>{label}</p>
      <p className={DESC}>
        {children}{" "}
        <Link to={to} className="sn-link">
          {action}
        </Link>
      </p>
    </div>
  );
}

/** 要填、要选的一项：名字和说明在上，控件在下。 */
export function FieldLine({
  label,
  description,
  htmlFor,
  error,
  children,
}: {
  label: string;
  description: string;
  htmlFor?: string;
  error?: string;
  children: ReactNode;
}) {
  const Name = htmlFor ? "label" : "p";
  return (
    <div className={ROW}>
      <Name {...(htmlFor ? { htmlFor } : {})} className={`block ${NAME}`}>
        {label}
      </Name>
      <p className={DESC}>{description}</p>
      <div className="mt-2">{children}</div>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs leading-5 text-sn-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** 一行提示，后面跟着去处理它的入口。 */
export function LineNote({
  tone = "muted",
  to,
  action,
  children,
}: {
  tone?: "muted" | "warn";
  to?: string;
  action?: string;
  children?: ReactNode;
}) {
  return (
    <p className={`mt-1 text-xs leading-5 ${tone === "warn" ? "text-amber-700 dark:text-amber-300" : "text-sn-label2"}`}>
      {children}
      {to && action ? (
        <>
          {children ? " " : null}
          <Link to={to} className="sn-link">
            {action}
          </Link>
        </>
      ) : null}
    </p>
  );
}

/** 填完离开或按回车才存的输入框；按 Esc 恢复成存着的样子。没存上（onCommit 给 false）时留着刚填的，好接着改。 */
export function CommitInput({
  id,
  value,
  disabled,
  invalid,
  prefix,
  placeholder,
  numeric = false,
  className,
  onEdit,
  onCommit,
}: {
  id: string;
  value: string;
  disabled?: boolean;
  invalid?: boolean;
  prefix?: string;
  placeholder?: string;
  numeric?: boolean;
  className?: string;
  /** 又开始改，或者按 Esc 不改了：上一次的报错该收起来。 */
  onEdit: () => void;
  onCommit: (value: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = async () => {
    if (draft === null) return;
    const next = draft.trim();
    const settled = next === value || (await onCommit(next));
    // 存的时候又接着打字了，别把新打的清掉。
    if (settled) setDraft((current) => (current === draft ? null : current));
  };
  return (
    <TextInput
      id={id}
      value={draft ?? value}
      disabled={disabled}
      invalid={invalid}
      placeholder={placeholder}
      className={className}
      inputMode={numeric ? "decimal" : undefined}
      autoComplete="off"
      spellCheck={false}
      startAdornment={prefix ? <span className="text-sm text-sn-label3">{prefix}</span> : undefined}
      onChange={(event) => {
        setDraft(event.target.value);
        onEdit();
      }}
      onBlur={() => void commit()}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          void commit();
        } else if (event.key === "Escape" && draft !== null) {
          event.stopPropagation();
          setDraft(null);
          onEdit();
        }
      }}
    />
  );
}
