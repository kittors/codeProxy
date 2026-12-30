import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Callout, copyTextToClipboard, EmptyState, SectionLoader, Select } from "@code-proxy/ui";
import { Check, Copy } from "@code-proxy/ui/icons";
import { maskKey, type TutorialValues } from "../model/fill";
import { tutorialImageUrl, useTutorialLanguage, type PublicTutorials } from "../model/useTutorials";
import { TutorialArticle } from "./TutorialArticle";
import { TutorialMark } from "./TutorialMark";

/** 读的人名下的一把 Key。明文只有正在用的那把才有，见 TutorialReader 的 current。 */
export interface TutorialKey {
  id: string;
  name: string;
}

/** 一个值，点一下就复制；屏幕上写的可以和复制到的不一样（Key 只露头尾）。 */
function CopyValue({ label, value, shown = value }: { label: string; value: string; shown?: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="tu-value"
      data-done={copied ? "" : undefined}
      aria-label={t("tutorials.copy_value", { label })}
      onClick={() => {
        void copyTextToClipboard(value).then((ok) => {
          if (!ok) return;
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      <small>{label}</small>
      <code>{shown}</code>
      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
    </button>
  );
}

/**
 * 门户和 Key 查询页里的「使用教程」。命令、配置和一键导入都替读的人填好了：地址是当前站点，Key 是他正在
 * 用的那把（有几把就让他换），模型取他能用的。
 */
export function TutorialReader({
  source: { tutorials, failed, reload },
  baseUrl,
  keys,
  current: mine,
  onPickKey,
  model,
  onOpenKeys,
}: {
  source: PublicTutorials;
  baseUrl: string;
  keys: readonly TutorialKey[];
  /** 正在用的那把和它的明文；还在取时是 null。 */
  current: { id: string; key: string } | null;
  /** 换一把。明文要问后端要，取到了 current 才变。 */
  onPickKey?: (id: string) => void;
  /** 他能用的一个模型；还不知道就不传。 */
  model?: string;
  /** 一把 Key 都没有时，去建一把。 */
  onOpenKeys?: () => void;
}) {
  const { t } = useTranslation();
  const language = useTutorialLanguage();
  const [pickedTutorial, setPickedTutorial] = useState("");
  const current = tutorials?.find((item) => item.id === pickedTutorial) ?? tutorials?.[0];

  const secret = mine?.key;
  const context = useMemo(() => {
    const values: TutorialValues = {
      baseUrl,
      siteUrl: new URL(baseUrl).origin,
      siteName: new URL(baseUrl).host,
      key: secret ?? t("tutorials.your_key"),
      model: model ?? t("tutorials.a_model"),
    };
    return { values, hasKey: Boolean(secret), imageUrl: tutorialImageUrl(language) };
  }, [baseUrl, language, model, secret, t]);

  return (
    <section data-testid="tutorial-reader">
      <header className="dk-head">
        <h3 className="dk-title">{t("tutorials.portal_title")}</h3>
        <p className="dk-dim text-sm">{t("tutorials.portal_hint")}</p>
      </header>

      {failed ? (
        <Callout tone="danger" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("tutorials.load_failed")}</span>
            <Button size="sm" onClick={reload}>
              {t("common.retry")}
            </Button>
          </div>
        </Callout>
      ) : null}

      {tutorials === null ? (
        failed ? null : (
          <SectionLoader text={t("tutorials.loading")} />
        )
      ) : !current ? (
        <EmptyState fill scene="folder" title={t("tutorials.none")} description={t("tutorials.none_hint")} />
      ) : (
        <>
          {tutorials.length > 1 ? (
            <div role="group" aria-label={t("tutorials.choose")} className="tu-picks">
              {tutorials.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === current.id}
                  onClick={() => setPickedTutorial(item.id)}
                >
                  <span className="tu-pick-mark">
                    <TutorialMark id={item.id} />
                  </span>
                  <span>
                    <b>{item.title}</b>
                    {item.summary ? <small>{item.summary}</small> : null}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="tu-mine">
            <p>{t(keys.length ? "tutorials.filled" : "tutorials.no_key")}</p>
            <div>
              {keys.length > 1 && onPickKey ? (
                <Select
                  fullWidth={false}
                  value={mine?.id ?? ""}
                  onChange={onPickKey}
                  aria-label={t("tutorials.which_key")}
                  options={keys.map((item) => ({ value: item.id, label: item.name }))}
                />
              ) : null}
              <CopyValue label={t("tutorials.address")} value={baseUrl} />
              {mine ? (
                <CopyValue label={t("tutorials.key")} value={mine.key} shown={maskKey(mine.key)} />
              ) : onOpenKeys && !keys.length ? (
                <Button variant="primary" onClick={onOpenKeys}>
                  {t("tutorials.create_key")}
                </Button>
              ) : null}
            </div>
          </div>

          <TutorialArticle
            key={current.id}
            {...(tutorials.length > 1 ? {} : { title: current.title, summary: current.summary })}
            body={current.body}
            context={context}
          />
        </>
      )}
    </section>
  );
}
