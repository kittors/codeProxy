import { useTranslation } from "react-i18next";
import type { PortalAudience, TutorialSelection } from "@code-proxy/api-client";
import { StatusTag, Surface, ToggleSwitch } from "@code-proxy/ui";
import { TutorialMark } from "@features/tutorials";
import { AUDIENCES, type TutorialEntry } from "./library";

/** 所有教程，一行一篇。右边两列说它在哪个页面显示，拨一下就生效；从上到下就是用户看到的顺序。 */
export function TutorialList({
  entries,
  selection,
  max,
  current,
  canWrite,
  onPick,
  onShow,
}: {
  entries: readonly TutorialEntry[];
  selection: TutorialSelection;
  max: number;
  current: string;
  canWrite: boolean;
  onPick: (id: string) => void;
  onShow: (id: string, audience: PortalAudience, on: boolean) => void;
}) {
  const { t } = useTranslation();
  const columns = "grid grid-cols-[minmax(0,1fr)_4rem_4.5rem] items-center gap-2";
  return (
    <Surface className="p-2">
      <div className={`${columns} px-3 pt-2 pb-1 text-xs text-sn-label3`}>
        <span>{t("tutorials_page.shown_on")}</span>
        {AUDIENCES.map((audience) => (
          <span key={audience} className="text-center">
            {t(`tutorials_page.audience.${audience}`)}
          </span>
        ))}
      </div>
      <ul className="space-y-1">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={`${columns} relative rounded-lg px-3 py-3 transition-colors ${
              entry.id === current ? "bg-sn-selected" : "hover:bg-sn-hover"
            }`}
          >
            <button
              type="button"
              aria-current={entry.id === current || undefined}
              onClick={() => onPick(entry.id)}
              className="flex min-w-0 items-start gap-3 text-left after:absolute after:inset-0 after:rounded-lg"
            >
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-sn-subtle text-sn-label2">
                <TutorialMark id={entry.id} size={20} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <b className="truncate text-sm font-medium text-sn-label">{entry.title}</b>
                  {entry.builtin ? <StatusTag dot={false}>{t("tutorials_page.builtin")}</StatusTag> : null}
                </span>
                <span className="mt-0.5 line-clamp-2 text-xs leading-5 text-sn-label3">{entry.summary}</span>
              </span>
            </button>
            {AUDIENCES.map((audience) => {
              const on = selection[audience].includes(entry.id);
              return (
                <span key={audience} className="relative z-10 grid place-items-center">
                  <ToggleSwitch
                    checked={on}
                    disabled={!canWrite || (!on && selection[audience].length >= max)}
                    ariaLabel={t("tutorials_page.show_on", {
                      title: entry.title,
                      page: t(`tutorials_page.audience.${audience}`),
                    })}
                    onCheckedChange={(next) => onShow(entry.id, audience, next)}
                  />
                </span>
              );
            })}
          </li>
        ))}
      </ul>
      {AUDIENCES.filter((audience) => selection[audience].length === 0).map((audience) => (
        <p key={audience} className="px-3 pt-2 pb-1 text-xs leading-5 text-sn-label3">
          {t(`tutorials_page.nothing_on.${audience}`)}
        </p>
      ))}
    </Surface>
  );
}
