import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "@code-proxy/ui/icons";
import { MaskValue } from "./KindChip";

const VALUE = "Qx7mP2vL9kR4";
const PLACEHOLDER = "{{SECRET_n5t7zt53}}";

/**
 * 「脱敏是怎么工作的」：头卡最下面的一行，点它或点流向图中间的玻璃都会展开。同一个密码走
 * 一遍三步——你写的、上游收到的、回复里换回来的，样子和图上的标签一样。最后一句交代脱敏发生在
 * 哪：挡得住上游厂商和中转渠道，挡不住 CliRelay 自己。
 */
export function MaskingExplainer({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const bodyId = useId();
  const plain = <MaskValue kind="SECRET">{VALUE}</MaskValue>;
  const steps: Array<{ key: string; label: string; text: ReactNode }> = [
    { key: "sent", label: t("privacy_masking.explain.sent"), text: <>DB_PASSWORD={plain}</> },
    {
      key: "upstream",
      label: t("privacy_masking.explain.upstream"),
      text: (
        <>
          DB_PASSWORD=
          <MaskValue kind="SECRET" masked>
            {PLACEHOLDER}
          </MaskValue>
        </>
      ),
    },
    { key: "back", label: t("privacy_masking.explain.back"), text: <>psql -W {plain}</> },
  ];

  return (
    <div className="pm-explain" data-open={open ? "" : undefined}>
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <b>{t("privacy_masking.explain.title")}</b>
        <span>{t("privacy_masking.explain.subtitle")}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id={bodyId} className="pm-explain-body" inert={!open}>
        <div>
          <ol>
            {steps.map((step) => (
              <li key={step.key}>
                <p>{step.label}</p>
                <code>{step.text}</code>
              </li>
            ))}
          </ol>
          <p>{t("privacy_masking.explain.where")}</p>
        </div>
      </div>
    </div>
  );
}
