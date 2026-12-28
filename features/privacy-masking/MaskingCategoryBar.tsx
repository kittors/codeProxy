import { useTranslation } from "react-i18next";
import type { MaskSummary } from "@code-proxy/api-client";
import { formatCompact } from "./format";
import { CATEGORY_STYLE, maskCategory, type MaskCategory } from "./maskKinds";

const ORDER: MaskCategory[] = ["secret", "personal", "word", "rule"];

/**
 * 遮掉的是哪几类、各占多少：一条分段的细条，下面是名字和处数。它也是流向图的图例——指着哪一类，
 * 图上就只亮那一类的标签。
 */
export function MaskingCategoryBar({
  kinds,
  onPoint,
}: {
  kinds: MaskSummary["kinds"];
  onPoint: (category: MaskCategory | null) => void;
}) {
  const { t } = useTranslation();
  const counts = new Map<MaskCategory, number>();
  for (const kind of kinds) {
    const category = maskCategory(kind.kind);
    counts.set(category, (counts.get(category) ?? 0) + kind.places);
  }
  const parts = ORDER.filter((category) => (counts.get(category) ?? 0) > 0);
  if (parts.length === 0) return null;
  return (
    <div className="pm-kinds" onPointerLeave={() => onPoint(null)}>
      <div className="pm-kinds-bar" aria-hidden="true">
        {parts.map((category) => (
          <i
            key={category}
            style={{ flexGrow: counts.get(category), background: CATEGORY_STYLE[category].stroke }}
            onPointerEnter={() => onPoint(category)}
          />
        ))}
      </div>
      <ul>
        {parts.map((category) => (
          <li key={category} onPointerEnter={() => onPoint(category)}>
            <i style={{ background: CATEGORY_STYLE[category].stroke }} aria-hidden="true" />
            {t(`privacy_masking.facet.${category}`)}
            <b>{formatCompact(counts.get(category) ?? 0)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
