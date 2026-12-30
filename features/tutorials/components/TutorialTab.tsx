import { useMemo, type ComponentProps } from "react";
import { usePublicTutorials } from "../model/useTutorials";
import { TutorialReader } from "./TutorialReader";

const CHAT_GPT = /^gpt-(\d+)(?:\.(\d+))?(?!.*(?:image|audio|realtime|transcribe|tts))/i;

/** 替读的人填哪个模型：Codex 配 GPT 最合适，取版本最高的；没有 GPT 就用能用的第一个。画图、语音的不能写代码。 */
export function guideModel(models: readonly string[]): string | undefined {
  const versions = models.flatMap((id) => {
    const [, major, minor = "0"] = CHAT_GPT.exec(id) ?? [];
    return major ? [{ id, version: Number(major) * 1000 + Number(minor) }] : [];
  });
  return versions.sort((a, b) => b.version - a.version)[0]?.id ?? models[0];
}

/** 门户和 Key 查询页里「使用教程」那一页：按谁在看去取他能看的教程。 */
export function TutorialTab({
  subject,
  models,
  ...reader
}: {
  subject: { apiKey: string; portal: boolean } | null;
  models: readonly string[];
} & Omit<ComponentProps<typeof TutorialReader>, "source" | "model">) {
  const source = usePublicTutorials(subject, true);
  const model = useMemo(() => guideModel(models), [models]);
  return <TutorialReader source={source} model={model} {...reader} />;
}
