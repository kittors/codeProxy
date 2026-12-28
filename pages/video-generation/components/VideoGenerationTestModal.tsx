import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard } from "@code-proxy/ui/icons";
import { useTranslation } from "react-i18next";
import {
  videoGenerationApi,
  type VideoGenerationModel,
  type VideoGenerationTestResponse,
} from "@code-proxy/api-client";
import { safeExternalHref } from "@code-proxy/domain";
import {
  Button,
  Callout,
  FormField,
  Modal,
  rules,
  SegmentedControl,
  Select,
  Textarea,
  TextInput,
  useFormValidation,
  type Rule,
} from "@code-proxy/ui";
import { useElapsedLabel, VideoResultCanvas, type CanvasState } from "@features/media-stage";
import { VIDEO_ASPECT_RATIOS, VIDEO_RESOLUTIONS, type VideoEndpointDoc } from "./apiDocs";

const FORM_ID = "video-generation-test-form";
const TASK_POLL_INTERVAL_MS = 2000;
const DEFAULT_DURATION = "6";

type VideoMode = VideoEndpointDoc["mode"];

type TestState = {
  running: boolean;
  phase: string;
  result: VideoGenerationTestResponse | null;
  error: string | null;
};

const emptyTestState: TestState = { running: false, phase: "", result: null, error: null };

/** 源图：网址，或服务端同样接受的 data URI（rules.url 不认没有主机名的 data:）。 */
const IMAGE_SOURCE: Rule<string> = (value) =>
  /^data:image\//i.test(value.trim()) ? null : rules.url()(value);

/**
 * 测试视频生成。
 *
 * 和测试生图同一个布局：左边是全部输入，右边是结果画布，画布多大由布局定，横的竖的片子都完整
 * 缩在里面。画布先按选的比例标出画幅、按秒数画好时间轴，片子出来后那条时间轴就是进度条。
 *
 * 先选「文生视频 / 图生视频」（与页面上的文档页签联动），再选模型、写提示词；图生视频才出现源图地址。
 * 提示词、源图、时长都就地校验，回车或 ⌘/Ctrl + Enter 提交。生成是异步的：提交后按任务 ID 轮询，
 * 关闭弹窗不会中断，重新打开还能看到进度和结果。
 */
export function VideoGenerationTestModal({
  open,
  models,
  mode,
  onModeChange,
  onClose,
}: {
  open: boolean;
  models: VideoGenerationModel[];
  mode: VideoMode;
  onModeChange: (mode: VideoMode) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement | null>(null);
  const pollTimer = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const pollGenRef = useRef(0);
  const [test, setTest] = useState<TestState>(emptyTestState);
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [aspectRatio, setAspectRatio] = useState(VIDEO_ASPECT_RATIOS[0]);
  const [resolution, setResolution] = useState(VIDEO_RESOLUTIONS[1]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pollGenRef.current += 1;
      if (pollTimer.current !== null) {
        window.clearTimeout(pollTimer.current);
        pollTimer.current = null;
      }
    };
  }, []);

  // 目录到达前没有可选模型；到达后默认第一个，用户选过的不覆盖。
  const activeModel = model || models[0]?.id || "";
  const selectedModel = useMemo(
    () => models.find((entry) => entry.id === activeModel),
    [activeModel, models],
  );
  const maxDuration = selectedModel?.max_duration_seconds || 15;
  // A model the tenant has no credential for cannot be generated with. Saying so
  // here — instead of letting the request fail with "auth_not_found" — is the
  // difference between an actionable message and a dead end. `available` is
  // undefined on an older server, which must not disable a working page.
  const canGenerate = models.length > 0 && selectedModel?.available !== false;
  const imageMode = mode === "image";

  const validation = useFormValidation(
    { prompt, imageUrl, duration },
    {
      prompt: [rules.required()],
      // 文生视频不发送源图，所以只在图生视频时校验。
      imageUrl: imageMode ? [rules.required(), IMAGE_SOURCE] : [],
      duration: [rules.required(), rules.integer({ min: 1, max: maxDuration })],
    },
  );
  const { reset } = validation;
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  const elapsedLabel = useElapsedLabel(test.running);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const seconds = Math.min(Math.max(Math.round(Number(duration)) || 0, 1), maxDuration);
  const wanted = { shape: aspectRatio, label: `${aspectRatio} · ${resolution}`, seconds };
  // 生成中改了左边的选项是给下一次用的，画布上还是这一次要的。
  const [requested, setRequested] = useState(wanted);
  const framed = test.running ? requested : wanted;

  const pollTask = useCallback(
    (taskId: string, gen: number) => {
      void videoGenerationApi
        .getTestTask(taskId)
        .then((task) => {
          if (!mountedRef.current || pollGenRef.current !== gen) return;
          if (task.status === "succeeded") {
            setTest({ running: false, phase: "", result: task.result ?? null, error: null });
            return;
          }
          if (task.status === "failed") {
            const message =
              task.error?.body?.error?.message ?? t("video_generation.test_failed_generic");
            setTest({ running: false, phase: "", result: null, error: message });
            return;
          }
          setTest((current) => ({ ...current, phase: task.phase ?? task.status }));
          pollTimer.current = window.setTimeout(() => pollTask(taskId, gen), TASK_POLL_INTERVAL_MS);
        })
        .catch((error: unknown) => {
          if (!mountedRef.current || pollGenRef.current !== gen) return;
          setTest({
            running: false,
            phase: "",
            result: null,
            error: error instanceof Error ? error.message : String(error),
          });
        });
    },
    [t],
  );

  const submit = () => {
    if (test.running || !canGenerate || !activeModel) return;
    if (!validation.validate()) {
      validation.focusFirstInvalid(formRef.current);
      return;
    }
    if (pollTimer.current !== null) {
      window.clearTimeout(pollTimer.current);
      pollTimer.current = null;
    }
    const gen = ++pollGenRef.current;
    setRequested(wanted);
    // 窄屏上下排时结果在表单下方：开始生成就把它带进视野。宽屏两栏时本来就在，不会滚动。
    window.requestAnimationFrame(() =>
      resultRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }),
    );
    setTest({ running: true, phase: "queued", result: null, error: null });
    void videoGenerationApi
      .startTestTask({
        model: activeModel,
        prompt,
        duration: Number(duration.trim()),
        aspect_ratio: aspectRatio,
        resolution,
        ...(imageMode && imageUrl.trim() ? { image: imageUrl.trim() } : {}),
      })
      .then((task) => {
        if (!mountedRef.current || pollGenRef.current !== gen) return;
        pollTask(task.task_id, gen);
      })
      .catch((error: unknown) => {
        if (!mountedRef.current || pollGenRef.current !== gen) return;
        setTest({
          running: false,
          phase: "",
          result: null,
          error: error instanceof Error ? error.message : String(error),
        });
      });
  };

  const modelOptions = useMemo(
    () =>
      models.map((entry) => {
        const base = entry.display_name ? `${entry.display_name} · ${entry.id}` : entry.id;
        return {
          value: entry.id,
          label:
            entry.available === false
              ? `${base} (${t("video_generation.unavailable_suffix")})`
              : base,
        };
      }),
    [models, t],
  );

  const clipUrl = safeExternalHref(test.result?.video?.url) ?? null;
  const state: CanvasState = test.running
    ? "generating"
    : test.error
      ? "error"
      : test.result
        ? clipUrl
          ? "ready"
          : "error"
        : "idle";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("video_generation.test_title")}
      description={t("video_generation.test_modal_desc")}
      icon={<Clapperboard />}
      size="xl"
      onSubmitShortcut={submit}
      footerStart={t("video_generation.test_shortcut")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={test.running}
            disabled={!canGenerate}
          >
            {test.running ? t("video_generation.test_running") : t("video_generation.test_submit")}
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
        id={FORM_ID}
        noValidate
        // 宽屏左右两栏；左栏定宽，右栏的画布随行高拉伸，最低一档由画布自己保证。
        className="grid gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex min-w-0 flex-col gap-4">
          {models.length > 0 && !canGenerate ? (
            <Callout tone="warning">{t("video_generation.no_channel_hint")}</Callout>
          ) : null}

          <SegmentedControl
            ariaLabel={t("video_generation.field_mode")}
            value={mode}
            onChange={onModeChange}
            options={[
              { value: "text", label: t("video_generation.text_to_video_title") },
              { value: "image", label: t("video_generation.image_to_video_title") },
            ]}
            className="self-start"
          />
          <FormField label={t("video_generation.field_model")} reserveMeta={false}>
            <Select value={activeModel} onChange={setModel} options={modelOptions} />
          </FormField>

          <FormField
            label={t("video_generation.field_prompt")}
            required
            description={imageMode ? t("video_generation.param_image_prompt_desc") : undefined}
            error={validation.error("prompt")}
            reserveMeta={false}
          >
            <Textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              {...validation.bind("prompt")}
              rows={5}
              // 拖高输入框会把右侧画布一起拉长；cn 不合并冲突类，要用 ! 盖过自带的 resize-y。
              className="!resize-none"
              placeholder={t("video_generation.field_prompt_placeholder")}
            />
          </FormField>

          {imageMode ? (
            <FormField
              label={t("video_generation.field_image_url")}
              required
              description={t("video_generation.field_image_url_hint")}
              error={validation.error("imageUrl")}
              reserveMeta={false}
            >
              <TextInput
                // TextInput 没有 aria-label 时会拿 placeholder 当名称，盖掉可见标签；这里显式写回标签。
                aria-label={t("video_generation.field_image_url")}
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                {...validation.bind("imageUrl")}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://example.com/still.png"
              />
            </FormField>
          ) : null}

          <div className="grid grid-cols-3 items-start gap-2">
            <FormField
              label={t("video_generation.field_duration")}
              error={validation.error("duration")}
              reserveMeta={false}
              className="min-w-0"
            >
              <TextInput
                type="number"
                inputMode="numeric"
                min={1}
                max={maxDuration}
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                {...validation.bind("duration")}
                endAdornment={
                  <span className="text-xs tabular-nums text-sn-label3">/ {maxDuration}</span>
                }
                className="tabular-nums"
              />
            </FormField>
            <FormField
              label={t("video_generation.field_aspect_ratio")}
              reserveMeta={false}
              className="min-w-0"
            >
              <Select
                value={aspectRatio}
                onChange={setAspectRatio}
                options={VIDEO_ASPECT_RATIOS.map((value) => ({ value, label: value }))}
              />
            </FormField>
            <FormField
              label={t("video_generation.field_resolution")}
              reserveMeta={false}
              className="min-w-0"
            >
              <Select
                value={resolution}
                onChange={setResolution}
                options={VIDEO_RESOLUTIONS.map((value) => ({ value, label: value }))}
              />
            </FormField>
          </div>
        </div>

        <div ref={resultRef} className="flex min-h-0 min-w-0 flex-col">
          <VideoResultCanvas
            testIdPrefix="video-generation"
            state={state}
            src={clipUrl}
            downloadName={`${activeModel || "video"}.mp4`}
            shape={framed.shape}
            shapeLabel={framed.label}
            seconds={framed.seconds}
            idleText={t(
              imageMode ? "video_generation.idle_hint_image" : "video_generation.idle_hint",
            )}
            statusText={t(
              test.phase === "queued"
                ? "video_generation.status_queued"
                : "video_generation.status_generating",
            )}
            statusDetail={t("video_generation.test_running_hint")}
            elapsedLabel={elapsedLabel}
            errorMessage={test.error ?? t("video_generation.test_no_video")}
            // 窄屏上下排时给定高度；宽屏占满右栏，最低一档保证结果有地方放。
            className="h-[clamp(280px,44vh,380px)] lg:h-auto lg:min-h-[432px] lg:flex-1"
          />
        </div>
      </form>
    </Modal>
  );
}
