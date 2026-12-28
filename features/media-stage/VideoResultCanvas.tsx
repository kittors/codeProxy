import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon as SatinIcon } from "satin-ui/react";
import type { DotFieldHandle } from "./DotField";
import { parseRatio, type Insets } from "./geometry";
import { StageFrame, type CanvasState } from "./StageFrame";
import { clock, Timeline, type TimelineHandle } from "./Timeline";

/** 上面留给角标、下面留给时间轴：哪样都不压在画面上，也就不用等人动鼠标才显示。 */
const INSET: Insets = { top: 40, right: 20, bottom: 56, left: 20 };

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/**
 * 生视频的结果画布，生视频页的「测试生成」和模型目录的「测试」共用。
 *
 * 和生图同一块画布、同一张点阵。等的时候一条光带来回扫，底下按秒数标好的时间轴跟着走；
 * 片子到了从光带的位置长出来，那条时间轴原地变成进度条。画布多大由 className 定，横的竖的
 * 都完整缩在里面，弹窗不会被撑开。
 *
 * 上游不报进度，所以这里只有阶段和已经等了多久，没有百分比。
 */
export function VideoResultCanvas({
  testIdPrefix,
  state,
  src,
  downloadName,
  shape,
  shapeLabel,
  seconds,
  idleText,
  statusText,
  statusDetail,
  elapsedLabel,
  errorMessage,
  className,
}: {
  testIdPrefix: string;
  state: CanvasState;
  /** 成品地址；调用方已经确认是可以打开的网址。 */
  src: string | null;
  downloadName?: string;
  /** The requested shape, "16:9". */
  shape?: string | null;
  shapeLabel?: string;
  /** How long a clip was asked for; the ruler is drawn to this. */
  seconds: number;
  idleText: string;
  statusText?: string;
  statusDetail?: string;
  elapsedLabel?: string | null;
  errorMessage?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const field = useRef<DotFieldHandle | null>(null);
  const timeline = useRef<TimelineHandle | null>(null);
  const video = useRef<FullscreenVideo | null>(null);

  // 和这个地址绑在一起：换了一段片子，尺寸、进度、放过没有都重新算。
  const blank = {
    src,
    size: null,
    length: 0,
    at: 0,
    playing: false,
    touched: false,
    broken: false,
  };
  const [kept, setClip] = useState<{
    src: string | null;
    size: { w: number; h: number } | null;
    length: number;
    at: number;
    playing: boolean;
    /** 放过一次以后，画面中间的大按钮就不用一直在。 */
    touched: boolean;
    broken: boolean;
  }>(blank);
  const clip = kept.src === src ? kept : blank;
  const patch = (next: Partial<typeof clip>) =>
    setClip((before) => ({ ...(before.src === src ? before : blank), ...next }));
  const [muted, setMuted] = useState(false);
  const [forming, setForming] = useState(false);
  const [reveal, setReveal] = useState<{ src: string | null; how: "develop" | "fade" } | null>(
    null,
  );
  const how = reveal && reveal.src === src ? reveal.how : null;

  const fresh = useRef(false);
  useEffect(() => {
    if (state !== "ready") fresh.current = state === "generating";
  }, [state]);

  const shown: CanvasState = state === "ready" && clip.broken ? "error" : state;
  const ready = shown === "ready" && src !== null;
  const requested = parseRatio(shape);
  const ratio = clip.size ? clip.size.w / clip.size.h : requested;
  const { size } = clip;
  const subject = useMemo(() => (ready && how ? size : null), [ready, how, size]);
  const length = ready && clip.length > 0 ? clip.length : seconds;

  // 播放头每一帧都跟手，不等 timeupdate（一秒只有四次，会一跳一跳）。
  useEffect(() => {
    if (!clip.playing || typeof requestAnimationFrame !== "function") return undefined;
    let frame = 0;
    const follow = () => {
      const element = video.current;
      if (element && element.duration > 0)
        timeline.current?.setAt(element.currentTime / element.duration);
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [clip.playing]);

  const handleReady = (element: HTMLVideoElement) => {
    if (how !== null) return;
    const natural = { w: element.videoWidth, h: element.videoHeight };
    const develops = fresh.current && natural.w > 0;
    fresh.current = false;
    if (develops) field.current?.develop(element, natural);
    setReveal({ src, how: develops ? "develop" : "fade" });
  };

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play()?.catch(() => undefined);
    else element.pause();
  };

  const seek = (to: number) => {
    if (video.current) video.current.currentTime = to;
    patch({ at: to });
  };

  const enlarge = () => {
    const element = video.current;
    if (!element) return;
    if (element.requestFullscreen) void element.requestFullscreen().catch(() => undefined);
    else element.webkitEnterFullscreen?.();
  };

  return (
    <StageFrame
      testIdPrefix={testIdPrefix}
      state={shown}
      glyph="video"
      motion="scan"
      mode={
        shown === "generating" || (ready && how === null)
          ? "busy"
          : shown === "idle"
            ? "idle"
            : "still"
      }
      forming={forming}
      onForming={setForming}
      onScan={shown === "generating" ? (at) => timeline.current?.setAt(at) : undefined}
      ratio={ratio}
      inset={INSET}
      subject={subject}
      fieldRef={field}
      idleText={idleText}
      statusText={statusText}
      statusDetail={statusDetail}
      elapsedLabel={elapsedLabel}
      errorMessage={clip.broken ? t("media_stage.video_load_failed") : errorMessage}
      errorAction={
        clip.broken && src ? (
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="sn-link shrink-0 text-xs leading-6"
          >
            {t("media_stage.open_original")}
          </a>
        ) : null
      }
      meta={
        size ? (
          <span data-testid={`${testIdPrefix}-pixel-size`}>{`${size.w} × ${size.h}`}</span>
        ) : null
      }
      spec={ready || shown === "error" || !requested ? null : (shapeLabel ?? shape)}
      className={className}
    >
      {ready ? (
        <div className="ms-slide absolute inset-0 z-10 flex items-center justify-center">
          <div
            className="relative flex max-h-full max-w-full"
            data-playing={clip.playing || undefined}
          >
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- generated clip has no track */}
            <video
              ref={video}
              key={src}
              src={src}
              playsInline
              preload="auto"
              muted={muted}
              data-reveal={how ?? "wait"}
              onClick={toggle}
              onLoadedMetadata={(event) => {
                const { videoWidth: w, videoHeight: h, duration } = event.currentTarget;
                patch({
                  size: w > 0 ? { w, h } : null,
                  length: Number.isFinite(duration) ? duration : 0,
                });
              }}
              onLoadedData={(event) => handleReady(event.currentTarget)}
              onPlay={() => patch({ playing: true, touched: true })}
              onPause={(event) => patch({ playing: false, at: event.currentTarget.currentTime })}
              onTimeUpdate={(event) => patch({ at: event.currentTarget.currentTime })}
              onEnded={() => patch({ playing: false, at: 0, touched: false })}
              onError={() => patch({ broken: true })}
              className="ms-media max-h-full max-w-full cursor-pointer rounded-lg object-contain"
            />
            {how && !clip.touched && !forming ? (
              <button
                type="button"
                onClick={toggle}
                aria-label={t("media_stage.play")}
                className="ms-play"
              >
                <SatinIcon name="play" size={24} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="ms-dock" hidden={shown === "error"}>
        {ready ? (
          <button
            type="button"
            onClick={toggle}
            aria-label={t(clip.playing ? "media_stage.pause" : "media_stage.play")}
            className="ms-round ms-enter"
          >
            <SatinIcon name={clip.playing ? "pause" : "play"} size={16} />
          </button>
        ) : null}
        <span className="ms-clock">{clock(ready ? clip.at : 0)}</span>
        <Timeline
          ref={timeline}
          seconds={length}
          phase={ready ? "playing" : shown === "generating" ? "scanning" : "ruler"}
          at={clip.at}
          onSeek={seek}
        />
        <span className="ms-clock">{clock(length)}</span>
        {ready && src ? (
          <span className="ms-enter flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => setMuted((value) => !value)}
              aria-label={t(muted ? "media_stage.unmute" : "media_stage.mute")}
              className="ms-round"
              data-off={muted || undefined}
            >
              <SatinIcon name="volume-2" size={16} />
            </button>
            <button
              type="button"
              onClick={enlarge}
              aria-label={t("media_stage.fullscreen")}
              className="ms-round"
            >
              <SatinIcon name="maximize-2" size={16} />
            </button>
            {/* 别的站点上的文件，浏览器不理 download，会直接打开；所以一律开新标签，不把面板顶掉。 */}
            <a
              href={src}
              download={downloadName ?? true}
              target="_blank"
              rel="noreferrer"
              aria-label={t("media_stage.download_video")}
              className="ms-round"
            >
              <SatinIcon name="download" size={16} />
            </a>
          </span>
        ) : null}
      </div>
    </StageFrame>
  );
}
