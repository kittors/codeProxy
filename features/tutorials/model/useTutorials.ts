import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PublicTutorial } from "@code-proxy/api-client";
import { fetchPublicTutorials, publicTutorialImageUrl } from "@features/portal-desk/data/publicUsageApi";
import { builtinImage, isBuiltinTutorial, loadBuiltinTutorial, type TutorialText } from "../builtin";
import { languageOf, type Language } from "./language";

export interface ReadableTutorial extends TutorialText {
  id: string;
}

/** 自带的补上内容；这个面板还没有的（后端更新）就不列。 */
export async function readTutorials(
  items: readonly PublicTutorial[],
  language: Language,
): Promise<ReadableTutorial[]> {
  const read = await Promise.all(
    items.map(async (item): Promise<ReadableTutorial | null> => {
      if (isBuiltinTutorial(item.id)) return { id: item.id, ...(await loadBuiltinTutorial(item.id, language)) };
      if (!item.title || !item.body) return null;
      return { id: item.id, title: item.title, summary: item.summary ?? "", body: item.body };
    }),
  );
  return read.filter((item): item is ReadableTutorial => item !== null);
}

/** 正文里的图片地址：自带的、传上去的、写了完整网址的三种，别的一律不认。 */
export const tutorialImageUrl =
  (language: Language) =>
  (src: string): string | null => {
    if (src.startsWith("builtin:")) return builtinImage(src, language);
    if (src.startsWith("image:")) return publicTutorialImageUrl(src.slice("image:".length));
    return /^https?:\/\//i.test(src) ? src : null;
  };

export const useTutorialLanguage = (): Language => languageOf(useTranslation().i18n.resolvedLanguage);

export interface PublicTutorials {
  /** 还没读到是 null。 */
  tutorials: ReadableTutorial[] | null;
  failed: boolean;
  reload: () => void;
}

/** 管理员给这个页面选的教程。看着这一页（active）才去读，换语言时自带的那几篇跟着换。 */
export function usePublicTutorials(
  subject: { apiKey: string; portal: boolean } | null,
  active: boolean,
): PublicTutorials {
  const language = useTutorialLanguage();
  const [tutorials, setTutorials] = useState<ReadableTutorial[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const apiKey = subject?.apiKey ?? "";
  const portal = subject?.portal ?? false;
  const known = subject !== null;

  useEffect(() => setTutorials(null), [apiKey, portal]);
  useEffect(() => {
    if (!active || !known) return;
    const controller = new AbortController();
    setFailed(false);
    fetchPublicTutorials({ apiKey, portalAccount: portal, signal: controller.signal })
      .then((answer) => readTutorials(answer.enabled ? answer.items : [], language))
      .then((next) => {
        if (!controller.signal.aborted) setTutorials(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [active, apiKey, known, language, portal, round]);

  return { tutorials, failed, reload: () => setRound((value) => value + 1) };
}
