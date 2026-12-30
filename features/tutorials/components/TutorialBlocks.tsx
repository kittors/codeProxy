import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePreviewOverlay } from "@code-proxy/ui";
import { ArrowDownToLine, ArrowUpRight, Plus } from "@code-proxy/ui/icons";
import { Markdown } from "satin-ui/react/markdown";
import "satin-ui/css/md.css";
import { fillTutorial, magpieImportLink, type TutorialValues } from "../model/fill";
import type { TutorialBlock } from "../model/parse";
import { TutorialCode } from "./TutorialCode";
import { TutorialMark } from "./TutorialMark";

export interface TutorialContext {
  values: TutorialValues;
  /** 读的人还没有能用的 Key：复制和导入出来的都缺一样。 */
  hasKey: boolean;
  /** 正文里写的图片地址换成能打开的。 */
  imageUrl: (src: string) => string | null;
}

/** 几个系统的写法放在一起时，先给看自己这一种。伪装的 UA 骗得过 userAgentData，骗不过 platform。 */
const ownTab = (labels: readonly string[]) => {
  const platform = navigator.platform.toLowerCase();
  const own = platform.startsWith("win") ? /windows/i : platform.includes("linux") ? /linux/i : /mac/i;
  return Math.max(0, labels.findIndex((label) => own.test(label)));
};

function TutorialTabs({
  tabs,
  context,
}: {
  tabs: Extract<TutorialBlock, { type: "tabs" }>["tabs"];
  context: TutorialContext;
}) {
  const id = useId();
  const [picked, setPicked] = useState(() => ownTab(tabs.map((tab) => tab.label)));
  const active = Math.min(picked, tabs.length - 1);
  return (
    <div className="tu-tabs">
      <div role="tablist" className="tu-tablist">
        {tabs.map((tab, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            id={`${id}-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setPicked(index)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const next = (index + step + tabs.length) % tabs.length;
              setPicked(next);
              document.getElementById(`${id}-${next}`)?.focus();
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`} className="tu-flow" key={active}>
        <TutorialBlocks blocks={tabs[active].blocks} context={context} />
      </div>
    </div>
  );
}

function TutorialImage({ src, alt, url }: { src: string; alt: string; url: string | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <p className="tu-missing" role="note">
        {t("tutorials.image_missing", { name: alt || src })}
      </p>
    );
  }
  return (
    <figure className="tu-figure">
      <button type="button" onClick={() => setOpen(true)} aria-label={t("tutorials.zoom", { name: alt })}>
        <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} />
      </button>
      {alt ? <figcaption>{alt}</figcaption> : null}
      <ImagePreviewOverlay open={open} imageSrc={url} imageAlt={alt} title={alt} onClose={() => setOpen(false)} />
    </figure>
  );
}

const isFile = (href: string) => /\.(dmg|exe|msi|deb|rpm|appimage|zip|pkg)([?#]|$)/i.test(href);

function TutorialBlockView({ block, context }: { block: TutorialBlock; context: TutorialContext }) {
  const { t } = useTranslation();
  const { values, hasKey, imageUrl } = context;
  switch (block.type) {
    case "text":
      return <Markdown className="tu-text" source={fillTutorial(block.text, values)} allowLiveHtml={false} />;
    case "code":
      return <TutorialCode {...block} values={values} />;
    case "image":
      return <TutorialImage src={block.src} alt={fillTutorial(block.alt, values, true)} url={imageUrl(block.src)} />;
    case "tabs":
      return <TutorialTabs tabs={block.tabs} context={context} />;
    case "links":
      return (
        <ul className="tu-links">
          {block.items.map((item, index) => (
            <li key={index}>
              <a href={fillTutorial(item.href, values)} target="_blank" rel="noreferrer noopener">
                <span>
                  <b>{item.label}</b>
                  {item.note ? <small>{fillTutorial(item.note, values, true)}</small> : null}
                </span>
                {isFile(item.href) ? (
                  <ArrowDownToLine size={20} aria-hidden="true" />
                ) : (
                  <ArrowUpRight size={20} aria-hidden="true" />
                )}
              </a>
            </li>
          ))}
        </ul>
      );
    case "import":
      return hasKey ? (
        <a className="tu-import" href={magpieImportLink(values)}>
          <TutorialMark id="builtin:magpie" size={24} />
          <span>
            <b>{t("tutorials.import_magpie")}</b>
            <small>{t("tutorials.import_magpie_hint")}</small>
          </span>
          <Plus size={20} aria-hidden="true" />
        </a>
      ) : (
        <p className="tu-missing" role="note">
          {t("tutorials.import_needs_key")}
        </p>
      );
  }
}

export function TutorialBlocks({ blocks, context }: { blocks: readonly TutorialBlock[]; context: TutorialContext }) {
  return blocks.map((block, index) => <TutorialBlockView key={index} block={block} context={context} />);
}
