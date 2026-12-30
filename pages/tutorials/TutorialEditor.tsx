import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { tutorialsApi, type Tutorial, type TutorialDraft, type TutorialLimits } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  confirmDialog,
  FormField,
  PageHeader,
  SegmentedControl,
  Surface,
  TextInput,
  useToast,
} from "@code-proxy/ui";
import { ArrowLeft } from "@code-proxy/ui/icons";
import { TutorialToolbar, type Insert } from "./TutorialToolbar";
import { PreviewDeviceSwitch, TutorialPreview, usePreviewDevice } from "./TutorialPreview";
import { asBlock, captionOf, imagesIn, insertText, shrinkImage, wrapped } from "./writing";

export interface EditorSeed {
  /** 没有就是新写一篇。 */
  id?: string;
  version?: number;
  title: string;
  summary: string;
  body: string;
  basedOn?: string;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const countChars = (value: string) => [...value.trim()].length;

/** 左边写，右边是用户会看到的样子，写一个字跟着变。窄屏一次看一边。 */
export function TutorialEditor({
  seed,
  limits,
  onSave,
  onSaved,
  onClose,
  onConflict,
  isConflict,
}: {
  seed: EditorSeed;
  limits: TutorialLimits;
  onSave: (draft: TutorialDraft & { version: number }) => Promise<Tutorial>;
  onSaved: (id: string) => void;
  onClose: () => void;
  /** 被别人先改过：把现在的那一版拿回来。 */
  onConflict: () => Promise<Tutorial | null>;
  isConflict: (reason: unknown) => boolean;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [title, setTitle] = useState(seed.title);
  const [summary, setSummary] = useState(seed.summary);
  const [body, setBody] = useState(seed.body);
  const [version, setVersion] = useState(seed.version ?? 0);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [side, setSide] = useState<"write" | "preview">("write");
  const [device, setDevice] = usePreviewDevice();
  const field = useRef<HTMLTextAreaElement | null>(null);
  const preview = useRef<HTMLDivElement | null>(null);
  const dirty = title !== seed.title || summary !== seed.summary || body !== seed.body;
  const ready = countChars(title) > 0 && countChars(body) > 0;
  const tooLong =
    countChars(title) > limits.title || countChars(summary) > limits.summary || countChars(body) > limits.body;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const leave = async () => {
    const sure =
      !dirty ||
      (await confirmDialog({
        variant: "warning",
        title: t("tutorials_page.leave_title"),
        description: t("tutorials_page.leave_desc"),
        confirmText: t("tutorials_page.leave"),
      }));
    if (sure) onClose();
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || !ready || tooLong) return;
    setBusy(true);
    setProblem("");
    try {
      const saved = await onSave({ title: title.trim(), summary: summary.trim(), body, version });
      onSaved(saved.id);
    } catch (reason) {
      if (isConflict(reason)) {
        const theirs = await onConflict();
        if (theirs) setVersion(theirs.version);
        setProblem(t("tutorials_page.conflict", { name: theirs?.updated_by ?? "" }));
      } else setProblem(messageOf(reason));
      setBusy(false);
    }
  };

  const insert = useCallback(
    (what: Insert) => {
      const area = field.current;
      if (!area) return;
      const { selectionStart: start, selectionEnd: end, value } = area;
      if (what.wrap) {
        insertText(area, wrapped(value.slice(start, end), what.wrap, what.text), what.text);
      } else if (what.inline) insertText(area, what.text);
      else insertText(area, asBlock(value, start, end, what.text), what.select);
    },
    [],
  );

  const addImages = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      setSide("write");
      setUploading((count) => count + files.length);
      for (const file of files) {
        try {
          const { id } = await tutorialsApi.addImage(await shrinkImage(file));
          const caption = captionOf(file.name, t("tutorials_page.caption"));
          insert({ text: `![${caption}](image:${id})`, select: caption });
        } catch (reason) {
          notify({ type: "error", message: t("tutorials_page.image_failed", { name: file.name, reason: messageOf(reason) }) });
        } finally {
          setUploading((count) => count - 1);
        }
      }
    },
    [insert, notify, t],
  );

  /** 写到哪儿，右边跟到哪儿：按滚过的比例对。 */
  const follow = () => {
    const [from, to] = [field.current, preview.current];
    if (!from || !to) return;
    const room = from.scrollHeight - from.clientHeight;
    if (room > 0) to.scrollTop = (from.scrollTop / room) * (to.scrollHeight - to.clientHeight);
  };

  return (
    <form onSubmit={submit} className="flex flex-col">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Button variant="ghost" aria-label={t("tutorials_page.back")} onClick={() => void leave()}>
              <ArrowLeft size={16} aria-hidden="true" />
            </Button>
            {t(seed.id ? "tutorials_page.edit_title" : "tutorials_page.create_title")}
          </span>
        }
        actions={
          <div className="flex items-center gap-3">
            <div className="xl:hidden">
              <SegmentedControl
                ariaLabel={t("tutorials_page.side")}
                value={side}
                onChange={setSide}
                options={[
                  { value: "write", label: t("tutorials_page.write") },
                  { value: "preview", label: t("tutorials_page.preview") },
                ]}
              />
            </div>
            <Button type="submit" variant="primary" loading={busy} disabled={!ready || tooLong || uploading > 0 || (!dirty && Boolean(seed.id))}>
              {t("tutorials_page.save")}
            </Button>
          </div>
        }
      />
      {problem ? (
        <Callout tone="danger" role="alert" className="mb-4">
          {problem}
        </Callout>
      ) : null}
      <div className="grid gap-4 xl:h-[calc(100dvh-8rem)] xl:grid-cols-2">
        <Surface className={`flex min-h-0 min-w-0 flex-col p-4 ${side === "write" ? "" : "max-xl:hidden"}`}>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={t("tutorials_page.title")} required valueLength={countChars(title)} maxLength={limits.title}>
              <TextInput
                value={title}
                autoComplete="off"
                placeholder={t("tutorials_page.title_placeholder")}
                onChange={(event) => setTitle(event.target.value)}
              />
            </FormField>
            <FormField
              label={t("tutorials_page.summary")}
              optional
              valueLength={countChars(summary)}
              maxLength={limits.summary}
            >
              <TextInput
                value={summary}
                autoComplete="off"
                placeholder={t("tutorials_page.summary_placeholder")}
                onChange={(event) => setSummary(event.target.value)}
              />
            </FormField>
          </div>
          <TutorialToolbar uploading={uploading > 0} onInsert={insert} onImages={(files) => void addImages(files)} />
          <textarea
            ref={field}
            value={body}
            spellCheck={false}
            aria-label={t("tutorials_page.body")}
            className="min-h-96 flex-1 resize-none overscroll-contain bg-transparent font-mono text-sm leading-6 text-sn-label outline-none placeholder:text-sn-label3"
            placeholder={t("tutorials_page.body_placeholder")}
            onChange={(event) => setBody(event.target.value)}
            onScroll={follow}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "s") void submit(event as unknown as FormEvent);
            }}
            onPaste={(event) => {
              const images = imagesIn(event.clipboardData.files);
              if (!images.length) return;
              event.preventDefault();
              void addImages(images);
            }}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes("Files")) event.preventDefault();
            }}
            onDrop={(event) => {
              const images = imagesIn(event.dataTransfer.files);
              if (!images.length) return;
              event.preventDefault();
              void addImages(images);
            }}
          />
          <p className="pt-2 text-xs text-sn-label3">
            {countChars(body) > limits.body
              ? t("tutorials_page.body_too_long", { max: limits.body })
              : t("tutorials_page.body_hint")}
          </p>
        </Surface>
        <Surface
          className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${side === "preview" ? "" : "max-xl:hidden"}`}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <h3 className="text-sm font-semibold text-sn-label">{t("tutorials_page.preview")}</h3>
            <PreviewDeviceSwitch value={device} onChange={setDevice} />
          </div>
          <TutorialPreview
            ref={preview}
            title={title}
            summary={summary}
            body={body}
            device={device}
            className="min-h-0 flex-1 max-xl:max-h-[75dvh]"
          />
        </Surface>
      </div>
    </form>
  );
}
