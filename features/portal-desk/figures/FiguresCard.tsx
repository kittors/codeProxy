import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatCompactNumber, formatInteger } from "@code-proxy/domain";
import { NumberFlow, Skeleton } from "@code-proxy/ui";
import type { PublicUsageSummaryResponse } from "../data/types";
import { describeReset } from "../shell/deskTime";
import { formatLeft, formatSpent } from "../tank/quotaFormat";
import { buildFigures, type Figure, type FigureLeft } from "./figures";
import "../styles/figures.css";

function Cell({
  id,
  label,
  out,
  notes,
  children,
}: {
  id: Figure["id"];
  label: string;
  /** 用完了：数字变红。 */
  out?: boolean;
  notes: ReactNode[];
  children: ReactNode;
}) {
  return (
    <div data-figure={id} data-out={out ? "" : undefined} data-testid={`portal-figure-${id}`}>
      <dt>{label}</dt>
      <dd>{children}</dd>
      <dd className="dk-figure-notes">
        {notes.map((note, index) => (note ? <span key={index}>{note}</span> : null))}
      </dd>
    </div>
  );
}

/**
 * 自己的三个数：今天用了多少、还可以请求几次、还剩多少钱。每一个给不给看都由管理员定，不给看的不占
 * 位置，一个都不给就整张不出现。金额和 Key 的额度是同一种口径，后端给的就是要显示的数。
 */
export function FiguresCard({
  summary,
  loading,
  now,
}: {
  summary: PublicUsageSummaryResponse | null;
  /** 第一次读，还不知道有哪几个数：先占住位置。 */
  loading: boolean;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  if (loading && !summary) return <Skeleton className="dk-figures-wait block" />;
  const figures = buildFigures(summary);
  if (figures.length === 0) return null;
  const language = i18n.resolvedLanguage;

  const amount = (value: FigureLeft) => (
    <>
      <NumberFlow value={value.left} format={(next) => formatLeft(value.unit, next)} />
      {value.unit === "usd" ? null : <small>{t(`portal_desk.unit.${value.unit}`)}</small>}
    </>
  );
  /** 这个数是哪道额度的、什么时候恢复、是不是和别人一起用。 */
  const source = (value: FigureLeft) => [
    t(`portal_desk.figures.from.${value.period}`),
    describeReset({ ...value, exactReset: value.resetsAtMs !== undefined }, now, language, t),
    value.shared ? t("portal_desk.figures.shared") : null,
  ];

  return (
    <dl className="dk-card dk-figures" data-testid="portal-figures">
      {figures.map((figure) => {
        const label = t(`portal_desk.figures.${figure.id}`);
        if (figure.id === "today-usage") {
          const requests = formatInteger(figure.requests);
          return (
            <Cell
              key={figure.id}
              id={figure.id}
              label={label}
              notes={[
                t("portal_desk.day_requests", { requests }),
                figure.tokens === undefined
                  ? null
                  : t("portal_desk.day_tokens", { tokens: formatCompactNumber(figure.tokens) }),
              ]}
            >
              <NumberFlow value={figure.cost} format={(value) => formatSpent("usd", value)} />
            </Cell>
          );
        }
        const { left } = figure;
        if (!left) {
          return (
            <Cell key={figure.id} id={figure.id} label={label} notes={[]}>
              {t(`portal_desk.figures.unlimited.${figure.id}`)}
            </Cell>
          );
        }
        const also = figure.id === "balance" ? figure.also : null;
        return (
          <Cell
            key={figure.id}
            id={figure.id}
            label={label}
            out={left.left <= 0}
            notes={
              also
                ? [
                    t("portal_desk.figures.also", {
                      period: t(`portal_desk.left_title.${also.period}`),
                      value: formatLeft(also.unit, also.left),
                    }),
                    left.shared ? t("portal_desk.figures.shared") : null,
                  ]
                : source(left)
            }
          >
            {amount(left)}
          </Cell>
        );
      })}
    </dl>
  );
}
