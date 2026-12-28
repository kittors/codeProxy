import {
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Icon as SatinIcon } from "satin-ui/react";
import { DotField, type DotFieldHandle } from "./DotField";
import type { FieldMode, FieldMotion } from "./dotEngine";
import type { Insets } from "./geometry";
import type { StageGlyph } from "./glyphs";
import "./media-stage.css";

export type CanvasState = "idle" | "generating" | "ready" | "error";

/**
 * 生图、生视频共用的画布外壳：一张点阵，加上四周的角标。
 *
 * 画布多大只由调用方的 className 决定，从不跟着内容走。成品上下各让出一条，角标和按钮都在
 * 那里，不压在画面上。左上角一直是「现在怎么样」：生成中是
 * 阶段和计时，出来以后是真实尺寸和用时；右上角是选的画幅，出多张时换成第几张。
 */
export function StageFrame({
  testIdPrefix,
  state,
  glyph,
  motion,
  mode,
  forming,
  onForming,
  onScan,
  ratio,
  inset,
  subject,
  fieldRef,
  idleText,
  statusText,
  statusDetail,
  elapsedLabel,
  errorMessage,
  errorAction,
  meta,
  spec,
  children,
  className,
}: {
  testIdPrefix: string;
  state: CanvasState;
  glyph: StageGlyph;
  motion: FieldMotion;
  /** 点阵在做什么：成品到了但还没显示出来时，光还要继续走。 */
  mode: FieldMode;
  forming: boolean;
  onForming: (forming: boolean) => void;
  onScan?: (at: number) => void;
  ratio: number | null;
  inset: Insets;
  subject: { w: number; h: number } | null;
  fieldRef: RefObject<DotFieldHandle | null>;
  idleText: string;
  statusText?: string;
  /** 只给读屏的补充说明。 */
  statusDetail?: string;
  elapsedLabel?: string | null;
  errorMessage?: string;
  errorAction?: ReactNode;
  /** 出来以后左上角写什么（真实尺寸、格式）。 */
  meta?: ReactNode;
  /** 右上角。 */
  spec?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const words = useRef<HTMLSpanElement | null>(null);
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const playful = state === "idle" || state === "generating";
  const elapsed = elapsedLabel ? (
    <span className="ms-elapsed" aria-live="off">
      {elapsedLabel}
    </span>
  ) : null;

  return (
    <div
      data-testid={`${testIdPrefix}-stage`}
      data-state={state}
      data-forming={forming || undefined}
      aria-live="polite"
      onPointerMove={playful ? (event) => fieldRef.current?.movePointer(...at(event)) : undefined}
      onPointerLeave={() => fieldRef.current?.leavePointer()}
      onPointerDown={playful ? (event) => fieldRef.current?.ripple(...at(event)) : undefined}
      className={[
        "ms-stage relative isolate overflow-hidden rounded-xl bg-sn-subtle",
        className ?? "",
      ].join(" ")}
      style={
        {
          "--ms-top": `${inset.top}px`,
          "--ms-bottom": `${inset.bottom}px`,
          "--ms-side": `${inset.left}px`,
        } as CSSProperties
      }
    >
      <DotField
        ref={fieldRef}
        mode={mode}
        motion={motion}
        glyph={glyph}
        ratio={ratio}
        inset={inset}
        subject={subject}
        quietRef={words}
        quietKey={state === "idle" ? idleText : ""}
        onForming={onForming}
        onScan={onScan}
      />

      {children}

      {state === "idle" ? (
        <p className="ms-idle">
          <span ref={words}>{idleText}</span>
        </p>
      ) : null}

      {state === "error" ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="sn-banner sn-bad max-h-full max-w-md overflow-auto text-left !items-start !px-3 !py-3">
            <span className="sn-ic mt-0.5 shrink-0" aria-hidden="true">
              <SatinIcon name="circle-alert" size={16} />
            </span>
            <p className="sn-msg min-w-0 !py-0 break-words leading-6">{errorMessage}</p>
            {errorAction}
          </div>
        </div>
      ) : null}

      {state === "generating" ? (
        <div className="ms-chip ms-chip-start">
          <span className="ms-spinner" aria-hidden="true">
            {Array.from({ length: 9 }, (_, index) => (
              <i key={index} />
            ))}
          </span>
          {/* 换一句就重新淡入一次，不是硬切。 */}
          <span key={statusText} className="ms-swap">
            {statusText}
          </span>
          {statusDetail ? <span className="sr-only">{statusDetail}</span> : null}
          {elapsed}
        </div>
      ) : state === "ready" && (meta || elapsed) ? (
        <div className="ms-chip ms-chip-start ms-swap">
          {meta}
          {elapsed}
        </div>
      ) : state === "error" && elapsed ? (
        <div className="ms-chip ms-chip-start">{elapsed}</div>
      ) : null}

      {spec ? <div className="ms-chip ms-chip-end">{spec}</div> : null}
    </div>
  );
}
