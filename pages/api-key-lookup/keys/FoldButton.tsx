import { useTranslation } from "react-i18next";
import { Button } from "@code-proxy/ui";

/** 收起、展开。图标是三张牌：铺开时叠成一摞，叠着时散成三行，画的是点下去会变成什么样。 */
export function FoldButton({ folded, onClick }: { folded: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  const hint = t(folded ? "portal_desk.keys.unfold_hint" : "portal_desk.keys.fold_hint");
  return (
    <Button
      size="sm"
      variant="ghost"
      className="dk-fold"
      aria-label={hint}
      title={hint}
      aria-pressed={folded}
      data-testid="portal-keys-fold"
      onClick={onClick}
    >
      <svg
        className="dk-fold-mark"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        aria-hidden="true"
        data-folded={folded ? "" : undefined}
      >
        <rect x="2" y="1.75" width="12" height="3" rx="1.25" />
        <rect x="2" y="6.5" width="12" height="3" rx="1.25" />
        <rect x="2" y="11.25" width="12" height="3" rx="1.25" />
      </svg>
      <span>{t(folded ? "portal_desk.keys.unfold" : "portal_desk.keys.fold")}</span>
    </Button>
  );
}
