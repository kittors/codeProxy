import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "@code-proxy/ui/icons";
import { ImagePreviewOverlay } from "@code-proxy/ui";
import type { ModelTestImage, ModelTestResult } from "@code-proxy/api-client";
import { safeExternalHref } from "@code-proxy/domain";
import {
  ImageResultCanvas,
  useElapsedLabel,
  VideoResultCanvas,
  type CanvasState,
} from "@features/media-stage";
import { ModelTestInspector } from "./ModelTestInspector";
import { ModelTestOutput, ProvenanceWarning, imageSource, sanitizeImageFormat } from "./ModelTestOutput";
import { formatBytes } from "./modelTestModes";

/**
 * 媒体模型（生图、生视频）测试弹窗的右栏。
 *
 * 结果画布固定大小，图片完整缩放在里面，弹窗不随结果变形；画布下面是这张图的尺寸、格式、体积
 * 与出处，再下面是请求与元数据面板。以前结果接在表单下方的半宽小卡片里，一出图就得往下翻，
 * 竖长图只是一条细线。生视频用同一块画布，等待时的时间轴就是播放时的进度条。文本模型不走
 * 这里，结果仍接在表单下方。
 */
export function ModelTestMediaPane({
  video,
  running,
  phase,
  result,
  error,
  durationBadge,
  shape,
  shapeLabel,
  expected,
  seconds,
  className,
}: {
  /** The model makes clips rather than pictures. */
  video: boolean;
  running: boolean;
  phase: string | null;
  result: ModelTestResult | null;
  error: string | null;
  durationBadge: ReactNode;
  /** The shape the form asks for, "16:9" or "1024x1536"; empty when it is left to the model. */
  shape: string;
  shapeLabel: string;
  /** How many images the form asks for. */
  expected: number;
  /** How long a clip the form asks for. */
  seconds: number;
  /** Size of the result canvas, decided by the dialog layout. */
  className?: string;
}) {
  const { t } = useTranslation();
  const payload = result?.result;
  const images = useMemo<ModelTestImage[]>(
    () => (payload?.kind === "image" ? (payload.images ?? []) : []),
    [payload],
  );
  const canvasImages = useMemo(
    () =>
      images.map((image) => ({
        src: imageSource(image),
        format: image.format,
        downloadName: `model-test.${sanitizeImageFormat(image.format)}`,
        alt: t("models_page.test_preview_image"),
      })),
    [images, t],
  );
  // 选中哪张跟着这一批结果走：换了一批，从第一张开始。
  const [selection, setSelection] = useState<{ images: ModelTestImage[]; index: number }>({
    images,
    index: 0,
  });
  const activeIndex = selection.images === images ? selection.index : 0;
  const setActiveIndex = (index: number) => setSelection({ images, index });
  const [previewOpen, setPreviewOpen] = useState(false);

  const succeeded = Boolean(result && !error && (payload || result.content));
  // A shape-less answer is shown as it came back; the canvas is for pictures and clips.
  const showRawOutput = succeeded && payload?.kind !== "image" && payload?.kind !== "video";
  const clipUrl = payload?.kind === "video" ? (safeExternalHref(payload.video?.url) ?? null) : null;
  const nothing =
    succeeded && !showRawOutput && images.length === 0 && !clipUrl
      ? t(video ? "models_page.test_no_video_returned" : "models_page.test_no_image_returned")
      : null;

  const state: CanvasState = running
    ? "generating"
    : error || nothing
      ? "error"
      : images.length > 0 || clipUrl
        ? "ready"
        : "idle";
  const elapsedLabel = useElapsedLabel(running);
  // 生成中改了左边的选项是给下一次用的，画布上还是这一次要的。
  const wanted = { shape, shapeLabel, expected, seconds };
  const [requested, setRequested] = useState(wanted);
  const [wasRunning, setWasRunning] = useState(running);
  if (wasRunning !== running) {
    setWasRunning(running);
    if (running) setRequested(wanted);
  }
  const framed = running ? requested : wanted;
  const canvas = {
    state,
    idleText: t(video ? "models_page.test_result_idle_video" : "models_page.test_result_idle_image"),
    statusText: phase
      ? t("models_page.test_running_phase", { phase })
      : t("models_page.test_running"),
    errorMessage: error ?? nothing ?? undefined,
    // 跑完以后用时写在画布下面那一行。
    elapsedLabel: running ? elapsedLabel : null,
    shape: framed.shape,
    shapeLabel: framed.shapeLabel,
    className,
  };

  const activeImage = images[activeIndex];

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3" data-testid="model-test-media-pane">
      {showRawOutput && result ? (
        <div data-testid="model-test-success" className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
              {t("models_page.test_response")}
            </span>
            {durationBadge}
          </div>
          <ModelTestOutput result={result} />
        </div>
      ) : (
        <div
          data-testid={succeeded ? "model-test-success" : error ? "model-test-error" : undefined}
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <div data-testid={images.length > 0 ? "model-test-images" : undefined} className="flex min-h-0 flex-1 flex-col gap-2">
            {video ? (
              <VideoResultCanvas
                {...canvas}
                testIdPrefix="model-test-video"
                src={clipUrl}
                downloadName="model-test.mp4"
                seconds={framed.seconds}
              />
            ) : (
              <ImageResultCanvas
                {...canvas}
                testIdPrefix="model-test-image"
                images={canvasImages}
                activeIndex={activeIndex}
                onActiveIndexChange={setActiveIndex}
                onPreview={() => setPreviewOpen(true)}
                expected={framed.expected}
              />
            )}
            {activeImage ? (
              <ImageCaption image={activeImage} durationBadge={durationBadge} />
            ) : (
              // 视频和失败也报耗时：卡了多久才失败，本身就是排查线索。
              durationBadge && !running ? <div>{durationBadge}</div> : null
            )}
          </div>
        </div>
      )}

      {result ? <ProvenanceWarning result={result} /> : null}
      {/* A failed probe still shows what was sent, which is usually the fastest route to the cause. */}
      {result ? <ModelTestInspector result={result} /> : null}

      <ImagePreviewOverlay
        open={previewOpen && images.length > 0}
        imageSrc={activeImage ? imageSource(activeImage) : null}
        imageAlt=""
        title={t("models_page.test_preview_image")}
        images={images.map((image, index) => ({
          src: imageSource(image),
          alt: "",
          downloadName: `model-test-${index + 1}.${image.format || "png"}`,
        }))}
        activeIndex={activeIndex}
        onActiveIndexChange={setActiveIndex}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}

/**
 * 当前这张图的说明：服务端报的尺寸、格式、体积和耗时，以及文件自带的出处。
 * 出处放在这里而不是元数据面板里：gpt-image-2.5 的请求被 2.0 出图，只有这一行看得出来。
 */
function ImageCaption({ image, durationBadge }: { image: ModelTestImage; durationBadge: ReactNode }) {
  const { t } = useTranslation();
  const dimensions = image.width && image.height ? `${image.width}×${image.height}` : "";
  const meta = [dimensions, image.format?.toUpperCase(), formatBytes(image.bytes)]
    .filter(Boolean)
    .join(" · ");
  const generator = [image.c2pa?.generator, image.c2pa?.generator_version].filter(Boolean).join(" ");

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span className="truncate text-xs tabular-nums text-sn-label3">{meta}</span>
        <span className="flex shrink-0 items-center gap-2">
          {durationBadge}
        </span>
      </div>
      {image.c2pa?.present && generator ? (
        <p className="flex items-center gap-1 text-xs text-sn-label2">
          <ShieldCheck size={12} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <span className="truncate">
            {t("models_page.test_provenance_generator")}: {generator}
          </span>
        </p>
      ) : null}
      {image.revised_prompt ? (
        <p className="line-clamp-2 text-xs text-sn-label3">
          {t("models_page.test_revised_prompt")}: {image.revised_prompt}
        </p>
      ) : null}
    </div>
  );
}
