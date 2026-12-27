import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowRight, ArrowUp, CircleDollarSign } from "@code-proxy/ui/icons";
import { Modal, ModelIcon, OverflowTooltip } from "@code-proxy/ui";
import { formatModelPriceAmount } from "@features/model-availability";
import type { ModelPriceChange, ModelPricePoint } from "../types";

const FIELDS: Array<{ key: keyof ModelPricePoint; label: string; column: string }> = [
  { key: "input", label: "models_page.price_field_input", column: "sm:col-start-1" },
  { key: "output", label: "models_page.price_field_output", column: "sm:col-start-2" },
  { key: "cacheRead", label: "models_page.price_field_cache_read", column: "sm:col-start-1" },
  { key: "cacheWrite", label: "models_page.price_field_cache_write", column: "sm:col-start-2" },
];

/** 一项单价从多少变成多少。便宜了是绿的，贵了是橙的，箭头和百分比同时写明，不只靠颜色。 */
function PriceMove({
  label,
  before,
  after,
  className,
}: {
  label: string;
  before: number;
  after: number;
  className: string;
}) {
  const cheaper = after < before;
  const percent = before > 0 ? Math.round((Math.abs(after - before) / before) * 100) : 0;
  const Arrow = cheaper ? ArrowDown : ArrowUp;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs tabular-nums ${className}`}
    >
      <span className="text-sn-label3">{label}</span>
      {before > 0 ? (
        <>
          <span className="text-sn-label3">${formatModelPriceAmount(before)}</span>
          <ArrowRight size={12} className="text-sn-label4" aria-hidden="true" />
        </>
      ) : null}
      <span className="font-medium text-sn-label">${formatModelPriceAmount(after)}</span>
      {percent > 0 ? (
        <span
          className={`inline-flex items-center font-medium ${
            cheaper
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-amber-600 dark:text-amber-400"
          }`}
        >
          <Arrow size={12} aria-hidden="true" />
          {percent}%
        </span>
      ) : null}
    </span>
  );
}

/** 自动更新最近换掉的价格：同一次核对的放在一起，新的在前。 */
export function PriceChangesModal({
  open,
  onClose,
  changes,
}: {
  open: boolean;
  onClose: () => void;
  changes: ModelPriceChange[];
}) {
  const { t, i18n } = useTranslation();
  const checks = useMemo(() => {
    const groups: Array<{ at: string; items: ModelPriceChange[] }> = [];
    for (const change of changes) {
      const last = groups[groups.length - 1];
      if (last?.at === change.at) last.items.push(change);
      else groups.push({ at: change.at, items: [change] });
    }
    return groups;
  }, [changes]);
  const time = (at: string) => {
    const date = new Date(at);
    return Number.isNaN(date.getTime())
      ? at
      : date.toLocaleString(i18n.language, {
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("models_page.price_changes")}
      description={t("models_page.price_changes_desc")}
      icon={<CircleDollarSign />}
      size="lg"
    >
      <div className="flex flex-col gap-6">
        {checks.map((check) => (
          <section key={check.at}>
            <h3 className="mb-1 flex items-baseline justify-between gap-3 text-xs font-medium text-sn-label2">
              <span>{time(check.at)}</span>
              <span className="font-normal text-sn-label3">
                {t("models_page.price_changes_models", { count: check.items.length })}
              </span>
            </h3>
            <ul className="divide-y divide-sn-line">
              {check.items.map((change) => (
                <li
                  key={change.modelId}
                  className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ModelIcon modelId={change.modelId} size={16} />
                    <OverflowTooltip content={change.modelId} className="block min-w-0">
                      <span className="block truncate text-sm font-medium text-sn-label">
                        {change.modelId}
                      </span>
                    </OverflowTooltip>
                  </span>
                  {/* 输入、输出各占一列，缓存读写排在它们下面：同一列往下扫就是同一项。 */}
                  <span className="flex flex-wrap gap-x-4 gap-y-1 sm:grid sm:grid-cols-2">
                    {FIELDS.filter(({ key }) => change.after[key] !== change.before[key]).map(
                      ({ key, label, column }) => (
                        <PriceMove
                          key={key}
                          label={t(label)}
                          before={change.before[key]}
                          after={change.after[key]}
                          className={column}
                        />
                      ),
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
