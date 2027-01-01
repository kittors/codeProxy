import { useTranslation } from "react-i18next";
import { Swap } from "@features/portal-desk";

/**
 * 按钮上的「复制」和「已复制」。两句长短不一，都先占着位置（invites.css 里的 ::before、::after），
 * 换的时候旁边的图标和链接不会被推来推去。
 */
export function CopyWord({ copied, idle }: { copied: boolean; idle: string }) {
  const { t } = useTranslation();
  const done = t("portal_desk.start.copied");
  return (
    <span className="dk-inv-word" data-idle={idle} data-done={done} aria-live="polite">
      <Swap id={copied ? "done" : "idle"}>{copied ? done : idle}</Swap>
    </span>
  );
}
