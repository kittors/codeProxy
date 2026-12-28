import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon as SatinIcon } from "satin-ui/react";
import type { DotFieldHandle } from "./DotField";
import { parseRatio, type Insets } from "./geometry";
import { StageFrame, type CanvasState } from "./StageFrame";
import { useRoomyStage } from "./useRoomyStage";

/** One generated image as the canvas shows it. */
export interface CanvasImage {
  src: string;
  alt: string;
  /** Encoding the server reported, e.g. "jpeg"; shown next to the pixel size. */
  format?: string;
  /** Turns on the download button, and names the file. */
  downloadName?: string;
}

/** 上下各留一条放角标和按钮，都不压在图上；两条一样高，图正好在画布正中间。 */
const EVEN: Insets = { top: 40, right: 20, bottom: 40, left: 20 };
/** 出多张时底下留一排缩略图的位置。 */
const WITH_STRIP: Insets = { ...EVEN, bottom: 64 };

/**
 * 测试生图弹窗里的结果画布，生图页的「测试生成」和模型目录的「测试」共用。
 *
 * 画布的尺寸只由调用方给的 className 决定，从不跟着图片走：8:1 的横幅、1:8 的长条都按比例
 * 缩进画布、居中显示，弹窗不会被结果撑开、挤压或变形。选了比例，点阵上先把画幅标出来，成品
 * 正好落在里面；要几张，底下就先留几个位置。
 *
 * 图片加载后读出真实像素标在图上：比例和分辨率档位只是请求，上游实际出多大以这里为准。
 */
export function ImageResultCanvas({
  testIdPrefix,
  state,
  images,
  activeIndex,
  onActiveIndexChange,
  onPreview,
  idleText,
  statusText,
  statusDetail,
  errorMessage,
  elapsedLabel,
  shape,
  shapeLabel,
  expected = 1,
  glyph = "image",
  className,
}: {
  /** Prefix of the data-testid hooks, e.g. "image-generation" gives "image-generation-stage". */
  testIdPrefix: string;
  state: CanvasState;
  images: CanvasImage[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onPreview: () => void;
  idleText: string;
  statusText?: string;
  statusDetail?: string;
  errorMessage?: string;
  elapsedLabel?: string | null;
  /** The requested shape, "16:9" or "1024x1536". Anything else means no fixed frame. */
  shape?: string | null;
  /** What the corner says about the requested shape. */
  shapeLabel?: string;
  /** How many images were asked for; that many places wait in the strip. */
  expected?: number;
  glyph?: "image" | "video";
  /** Size of the canvas box. The content never changes it. */
  className?: string;
}) {
  const { t } = useTranslation();
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const field = useRef<DotFieldHandle | null>(null);
  const track = useRef<HTMLDivElement | null>(null);
  const roomy = useRoomyStage(track);
  const activeImage = state === "ready" ? (images[activeIndex] ?? null) : null;
  const multiple = activeImage !== null && images.length > 1;
  const places = state === "ready" ? images.length : state === "generating" ? expected : 1;
  const strip = places > 1 && roomy;
  const inset = strip ? WITH_STRIP : EVEN;

  // 记录和它所属的那一批结果绑在一起：换了一批图，旧记录自然作废，不用 effect 清空。
  const [measured, setMeasured] = useState<{
    images: CanvasImage[];
    sizes: Record<number, { w: number; h: number }>;
    reveal: "develop" | "fade" | null;
  }>(() => ({ images, sizes: {}, reveal: null }));
  const current = measured.images === images ? measured : null;
  const size = activeImage ? current?.sizes[activeIndex] : undefined;
  const reveal = current?.reveal ?? null;
  const [forming, setForming] = useState(false);

  // 只有刚生成出来的那一次才「长」出来；重新打开、翻页都直接显示。
  const fresh = useRef(false);
  useEffect(() => {
    if (state !== "ready") fresh.current = state === "generating";
  }, [state]);

  const handleLoad = (index: number, image: HTMLImageElement) => {
    const natural = { w: image.naturalWidth, h: image.naturalHeight };
    const first = reveal === null && index === activeIndex;
    const develops = first && fresh.current && natural.w > 0;
    if (develops) {
      fresh.current = false;
      field.current?.develop(image, natural);
    }
    setMeasured((before) => {
      const kept = before.images === images ? before : null;
      return {
        images,
        sizes: natural.w > 0 ? { ...kept?.sizes, [index]: natural } : (kept?.sizes ?? {}),
        reveal: kept?.reveal ?? (first ? (develops ? "develop" : "fade") : null),
      };
    });
  };

  const showImageAt = (index: number) => {
    onActiveIndexChange(Math.min(Math.max(index, 0), Math.max(images.length - 1, 0)));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipeRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || !multiple) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2) return;
    showImageAt(activeIndex + (deltaX < 0 ? 1 : -1));
  };

  const requested = parseRatio(shape);
  const ratio = size ? size.w / size.h : requested;
  const subject = useMemo(() => (size && reveal ? { w: size.w, h: size.h } : null), [size, reveal]);
  const waiting = state === "generating" || (state === "ready" && reveal === null);

  return (
    <StageFrame
      testIdPrefix={testIdPrefix}
      state={state}
      glyph={glyph}
      motion={glyph === "video" ? "scan" : "drift"}
      mode={waiting ? "busy" : state === "idle" ? "idle" : "still"}
      forming={forming}
      onForming={setForming}
      ratio={ratio}
      inset={inset}
      subject={subject}
      fieldRef={field}
      idleText={idleText}
      statusText={statusText}
      statusDetail={statusDetail}
      elapsedLabel={elapsedLabel}
      errorMessage={errorMessage}
      meta={
        size ? (
          <span data-testid={`${testIdPrefix}-pixel-size`}>
            {`${size.w} × ${size.h}`}
            {activeImage?.format ? ` · ${activeImage.format.toUpperCase()}` : ""}
          </span>
        ) : null
      }
      spec={
        multiple ? (
          <span data-testid={`${testIdPrefix}-counter`}>
            {activeIndex + 1}/{images.length}
          </span>
        ) : activeImage || state === "error" || !requested ? null : (
          (shapeLabel ?? shape)
        )
      }
      className={className}
    >
      <div
        ref={track}
        className="absolute inset-0 z-10"
        hidden={!activeImage}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        {activeImage ? (
          <div
            data-testid={`${testIdPrefix}-carousel-track`}
            className="flex h-full w-full transition-transform duration-500 ease-sn-open motion-reduce:transition-none"
            style={{ transform: `translateX(${activeIndex === 0 ? 0 : -activeIndex * 100}%)` }}
          >
            {images.map((image, index) => (
              <div
                key={`canvas-image-${index}`}
                aria-hidden={index !== activeIndex}
                className="ms-slide flex h-full w-full shrink-0 items-center justify-center"
              >
                <img
                  src={image.src}
                  alt={image.alt}
                  draggable={false}
                  data-reveal={reveal ?? "wait"}
                  onClick={onPreview}
                  onLoad={(event) => handleLoad(index, event.currentTarget)}
                  className="ms-media max-h-full max-w-full cursor-zoom-in select-none rounded-lg object-contain"
                />
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {multiple
        ? (
            [
              ["prev", -1, "left-3", "chevron-left"],
              ["next", 1, "right-3", "chevron-right"],
            ] as const
          ).map(([key, step, side, iconName]) => (
            <button
              key={key}
              type="button"
              onClick={() => showImageAt(activeIndex + step)}
              disabled={step < 0 ? activeIndex <= 0 : activeIndex >= images.length - 1}
              aria-label={t(
                key === "prev" ? "image_generation.prev_image" : "image_generation.next_image",
              )}
              className={`ms-round ms-turn ${side}`}
            >
              <SatinIcon name={iconName} size={16} />
            </button>
          ))
        : null}

      {strip ? (
        <div className="ms-strip" data-testid={`${testIdPrefix}-strip`}>
          {Array.from({ length: places }, (_, index) => {
            const image = state === "ready" ? images[index] : undefined;
            return image ? (
              <button
                key={index}
                type="button"
                className="ms-thumb"
                style={{ "--ms-order": index } as CSSProperties}
                aria-current={index === activeIndex}
                aria-label={t("media_stage.show_image", { index: index + 1 })}
                onClick={() => showImageAt(index)}
              >
                <img src={image.src} alt="" draggable={false} />
              </button>
            ) : (
              <span
                key={index}
                className="ms-thumb"
                style={{ "--ms-order": index } as CSSProperties}
                aria-hidden="true"
              />
            );
          })}
        </div>
      ) : null}

      {activeImage ? (
        <div className="ms-actions">
          <button
            type="button"
            onClick={onPreview}
            aria-label={t("image_generation.open_preview")}
            title={t("image_generation.open_preview")}
            className="ms-round"
          >
            <SatinIcon name="maximize-2" size={16} />
          </button>
          {activeImage.downloadName ? (
            <a
              href={activeImage.src}
              download={activeImage.downloadName}
              aria-label={t("media_stage.download_image")}
              title={t("media_stage.download_image")}
              className="ms-round"
            >
              <SatinIcon name="download" size={16} />
            </a>
          ) : null}
        </div>
      ) : null}
    </StageFrame>
  );
}
