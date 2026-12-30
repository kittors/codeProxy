import { forwardRef, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@code-proxy/ui";
import { TutorialArticle, tutorialImageUrl, useTutorialLanguage, type TutorialContext } from "@features/tutorials";

export type PreviewDevice = "desktop" | "phone";

/** 预览里填的是示例 Key，地址用当前站点的。 */
export function usePreviewContext(): TutorialContext {
  const { t } = useTranslation();
  const language = useTutorialLanguage();
  return useMemo(
    () => ({
      values: {
        baseUrl: `${window.location.origin}/v1`,
        siteUrl: window.location.origin,
        siteName: window.location.host,
        key: "sk-0000000000000000000000000000",
        model: t("tutorials.a_model"),
      },
      hasKey: true,
      imageUrl: tutorialImageUrl(language),
    }),
    [language, t],
  );
}

export function PreviewDeviceSwitch({
  value,
  onChange,
}: {
  value: PreviewDevice;
  onChange: (value: PreviewDevice) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      ariaLabel={t("tutorials_page.preview_as")}
      value={value}
      onChange={onChange}
      options={[
        { value: "desktop", label: t("tutorials_page.desktop") },
        { value: "phone", label: t("tutorials_page.phone") },
      ]}
    />
  );
}

export const usePreviewDevice = () => useState<PreviewDevice>("desktop");

/** 用户会看到的样子，和门户用的是同一个组件。链接照样能点，只有唤起本机 magpie 的那个不真的打开。 */
export const TutorialPreview = forwardRef<
  HTMLDivElement,
  { title: string; summary: string; body: string; device: PreviewDevice; className?: string }
>(function TutorialPreview({ title, summary, body, device, className = "" }, ref) {
  const { t } = useTranslation();
  const context = usePreviewContext();
  return (
    <div
      ref={ref}
      data-testid="tutorial-preview"
      className={`dk-tokens overflow-y-auto overscroll-contain bg-(--dk-page) ${className}`}
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest('a[href^="magpie:"]')) event.preventDefault();
      }}
    >
      <div className={device === "phone" ? "mx-auto w-full max-w-96 px-4 py-6" : "px-6 py-6 sm:px-8"}>
        <TutorialArticle
          title={title || t("tutorials_page.untitled")}
          summary={summary}
          body={body}
          context={context}
        />
      </div>
    </div>
  );
});
