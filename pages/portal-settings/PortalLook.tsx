import { useId } from "react";
import { useTranslation } from "react-i18next";
import { PORTAL_APPEARANCE_CHOICES, type PortalAppearance } from "@code-proxy/api-client";
import { Button, Callout, SectionHeader, Skeleton } from "@code-proxy/ui";
import { LookSample } from "./LookSamples";
import type { PortalLookSettings } from "./usePortalLookSettings";
import "./portal-look.css";

const QUESTIONS = {
  account: ["keys_view", "density", "text_size", "width"],
  // 查询页没有「我的 Key」那一页，不用选怎么摆。
  key: ["density", "text_size", "width"],
} as const;

/** 「外观」：长什么样，几件事各选一个，选了就生效，旁边的画面当场变。门户和 Key 查询页各选各的。 */
export function PortalLook({
  canWrite,
  settings,
  onChoose,
}: {
  canWrite: boolean;
  settings: PortalLookSettings;
  onChoose: (question: keyof PortalAppearance) => void;
}) {
  const { t } = useTranslation();
  const { audience, look, error, choose, reload } = settings;
  return (
    <section>
      <SectionHeader
        title={t("portal_settings.look.title")}
        description={t(`portal_settings.look.desc_${audience}`)}
      />
      {error && !look ? (
        <Callout
          className="mt-3"
          tone="danger"
          role="alert"
          actions={
            <Button size="sm" onClick={() => reload()}>
              {t("common.retry")}
            </Button>
          }
        >
          {error}
        </Callout>
      ) : (
        <div className="mt-5 grid gap-7" aria-busy={!look || undefined}>
          {QUESTIONS[audience].map((question) => (
            <LookQuestion
              key={question}
              question={question}
              value={look?.[question]}
              disabled={!canWrite}
              onChoose={(choice) => {
                onChoose(question);
                choose({ [question]: choice });
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function LookQuestion<Question extends keyof PortalAppearance>({
  question,
  value,
  disabled,
  onChoose,
}: {
  question: Question;
  value?: PortalAppearance[Question];
  disabled: boolean;
  onChoose: (choice: PortalAppearance[Question]) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const choices = PORTAL_APPEARANCE_CHOICES[question];
  return (
    <fieldset className="min-w-0" aria-describedby={`${id}-hint`} disabled={disabled}>
      <legend className="text-sm leading-5 font-medium text-sn-label">
        {t(`portal_settings.look.${question}.title`)}
      </legend>
      <p id={`${id}-hint`} className="mt-0.5 text-xs leading-5 text-pretty text-sn-label3">
        {t(`portal_settings.look.${question}.hint`)}
      </p>
      <div className="pl-choices" data-count={choices.length}>
        {choices.map((choice) => (
          <label key={choice} className="pl-choice">
            {value ? (
              <input
                type="radio"
                name={id}
                value={choice}
                checked={value === choice}
                onChange={() => onChoose(choice)}
              />
            ) : null}
            <span className="pl-frame">
              {value ? (
                <LookSample {...({ question, choice } as Parameters<typeof LookSample>[0])} />
              ) : (
                <Skeleton className="block aspect-[8/5] w-full" rounded="lg" />
              )}
            </span>
            <span className="pl-name">{t(`portal_settings.look.${question}.${choice}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
