import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { useTranslation } from "react-i18next";

export interface TimelineHandle {
  /** 0–1。一帧一次，不经过 React。 */
  setAt: (at: number) => void;
}

/** 刻度太密就看不出是秒：最多这么多格，再长就几秒一格。 */
const MAX_TICKS = 16;

export const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/**
 * 一条按秒标了刻度的时间轴。
 *
 * 等的时候它是一把尺：选了几秒就几格，播放头跟着画布上的光带来回走。片子出来以后，同一条、
 * 同一个位置就是进度条，可以拖，方向键也能走。
 */
export function Timeline({
  seconds,
  phase,
  at = 0,
  onSeek,
  ref,
}: {
  /** 一共多长。 */
  seconds: number;
  phase: "ruler" | "scanning" | "playing";
  /** 播到第几秒；只在 playing 时用。 */
  at?: number;
  onSeek?: (seconds: number) => void;
  ref?: Ref<TimelineHandle>;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement | null>(null);
  const write = (value: number) => root.current?.style.setProperty("--ms-at", value.toFixed(4));
  useImperativeHandle(ref, () => ({ setAt: write }), []);

  useEffect(() => {
    if (phase === "playing") write(seconds > 0 ? at / seconds : 0);
    if (phase === "ruler") write(0);
  }, [phase, at, seconds]);

  const ticks = useMemo(() => {
    const total = Math.max(1, Math.round(seconds));
    const step = [1, 2, 5, 10, 30, 60].find((value) => total / value <= MAX_TICKS) ?? 120;
    const marks: number[] = [];
    for (let mark = 0; mark < total; mark += step) marks.push(mark / total);
    return [...marks, 1];
  }, [seconds]);

  return (
    <div ref={root} className="ms-timeline" data-phase={phase}>
      <span className="ms-rail" aria-hidden="true">
        <i className="ms-played" />
        <i className="ms-head" />
      </span>
      <span className="ms-ticks" aria-hidden="true">
        {ticks.map((mark, index) => (
          <i key={index} style={{ left: `${mark * 100}%` }} />
        ))}
      </span>
      {phase === "playing" ? (
        <input
          type="range"
          min={0}
          max={Math.max(seconds, 0.1)}
          step={0.05}
          value={Math.min(at, seconds)}
          onChange={(event) => onSeek?.(Number(event.target.value))}
          aria-label={t("media_stage.seek")}
          aria-valuetext={`${clock(at)} / ${clock(seconds)}`}
          className="ms-seek"
        />
      ) : null}
    </div>
  );
}
