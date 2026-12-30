import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import "@features/portal-desk/styles/tokens.css";
import { fillTutorial } from "../model/fill";
import { parseTutorial } from "../model/parse";
import { TutorialBlocks, type TutorialContext } from "./TutorialBlocks";
import "../tutorials.css";

/**
 * 一篇教程：一步一步往下走，宽的时候旁边有一列步骤可以跳。门户、Key 查询页和后台的预览用的是同一个，
 * 所以颜色都取门户那套变量，在哪儿画都一样。
 */
export function TutorialArticle({
  title = "",
  summary = "",
  body,
  context,
}: {
  /** 上面已经写过标题时不传。 */
  title?: string;
  summary?: string;
  body: string;
  context: TutorialContext;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLElement | null>(null);
  const steps = useMemo(() => parseTutorial(body), [body]);
  const named = steps.filter((step) => step.title);
  const [active, setActive] = useState(0);

  // 正在看哪一步：标题过了屏幕上方三分之一就算到了它。
  useEffect(() => {
    const sections = root.current?.querySelectorAll<HTMLElement>("[data-step]");
    if (!sections?.length || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<number, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(Number((entry.target as HTMLElement).dataset.step), entry.isIntersecting);
        const first = [...seen].filter(([, on]) => on).map(([index]) => index);
        if (first.length) setActive(Math.min(...first));
      },
      { rootMargin: "-12% 0px -62% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [steps]);

  let number = 0;
  return (
    <article ref={root} className="tu dk-tokens" data-testid="tutorial-article">
      <div className="tu-grid">
        <div className="tu-main">
          {title ? (
            <header className="tu-head">
              <h4>{title}</h4>
              {summary ? <p>{fillTutorial(summary, context.values, true)}</p> : null}
            </header>
          ) : null}
          {steps.map((step, index) => {
            if (!step.title) {
              return (
                <div key={index} className="tu-flow tu-intro">
                  <TutorialBlocks blocks={step.blocks} context={context} />
                </div>
              );
            }
            const at = number++;
            return (
              <section key={index} className="tu-step" data-step={at}>
                <span className="tu-number" aria-hidden="true">
                  {at + 1}
                </span>
                <h5>{fillTutorial(step.title, context.values, true)}</h5>
                <div className="tu-flow">
                  <TutorialBlocks blocks={step.blocks} context={context} />
                </div>
              </section>
            );
          })}
        </div>
        {named.length > 2 ? (
          <nav className="tu-rail" aria-label={t("tutorials.steps")}>
            <ol>
              {named.map((step, index) => (
                <li key={index}>
                  <button
                    type="button"
                    aria-current={index === active ? "step" : undefined}
                    onClick={() =>
                      root.current
                        ?.querySelector(`[data-step="${index}"]`)
                        ?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    <span aria-hidden="true">{index + 1}</span>
                    {fillTutorial(step.title, context.values, true)}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
      </div>
    </article>
  );
}
