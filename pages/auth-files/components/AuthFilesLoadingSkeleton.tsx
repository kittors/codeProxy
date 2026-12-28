import { EntityCardSkeleton, SkeletonGroup, entityCardGridClass } from "@code-proxy/ui";
import { QuotaBarSkeletonList } from "@features/quota-preview/QuotaBar";
import type { AuthFilesCardColumns } from "@code-proxy/domain";

/**
 * First paint of the accounts list, before any account is known.
 *
 * Same grid, same card, same two quota bars as a real account card, so the
 * page fills in instead of redrawing when the data lands. The table view needs
 * nothing here: DataGrid draws its own loading rows.
 *
 * Only for a cold list: once accounts are on screen, a background refresh
 * updates them in place instead of replacing the page with grey.
 */
export function AuthFilesLoadingSkeleton({
  cardColumns,
  dense,
  cards,
  label,
}: {
  cardColumns: AuthFilesCardColumns;
  dense: boolean;
  /** How many placeholder cards to draw; normally one screenful. */
  cards: number;
  label?: string;
}) {
  const safeCards = Math.max(1, Math.min(24, Math.round(cards)));
  return (
    <SkeletonGroup
      label={label}
      className={`${entityCardGridClass({ columns: cardColumns, dense })} py-4 sm:py-5`}
    >
      {Array.from({ length: safeCards }, (_, index) => (
        <EntityCardSkeleton key={index} dense={dense} testId="auth-files-card-skeleton" headerRows={2}>
          <QuotaBarSkeletonList rows={2} compact={dense} />
        </EntityCardSkeleton>
      ))}
    </SkeletonGroup>
  );
}
