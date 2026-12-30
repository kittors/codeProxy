import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "@code-proxy/ui/icons";

/** 额度旁边的加号：看到快用完，就在这里加。不能加的（没有权限、旧后端）只显示额度。 */
export function WithAddQuota({ onAdd, children }: { onAdd?: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  if (!onAdd) return children;
  const label = t("quota_grant.action");
  return (
    <div className="flex w-full min-w-0 items-center gap-2">
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        data-grid-stop=""
        title={label}
        aria-label={label}
        onClick={onAdd}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-sn-label/[0.05] text-sn-label2 transition-[background-color,color,scale] duration-150 hover:bg-sn-accent hover:text-sn-on-primary focus-visible:bg-sn-accent focus-visible:text-sn-on-primary active:scale-90 motion-reduce:transition-none dark:bg-white/[0.08]"
      >
        <Plus size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
