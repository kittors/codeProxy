import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  HeartPulse,
  type SatinIconComponent,
} from "@code-proxy/ui/icons";
import { AnimatedNumber, StatusTag, type StatusTagTone } from "@code-proxy/ui";
import type {
  MonitorCheckLevel,
  MonitorHealthLevel,
  MonitorHealthReport,
} from "../model/monitorHealth";
import { MonitorCardTitle } from "./MonitorCardTitle";

const LEVEL_TONE: Record<MonitorHealthLevel, StatusTagTone> = {
  healthy: "ok",
  good: "ok",
  warning: "warn",
  critical: "bad",
  idle: "neutral",
};

const CHECK_ICON: Record<MonitorCheckLevel, { icon: SatinIconComponent; className: string }> = {
  ok: { icon: CircleCheck, className: "text-emerald-600 dark:text-emerald-300" },
  warn: { icon: CircleAlert, className: "text-amber-600 dark:text-amber-300" },
  critical: { icon: CircleX, className: "text-rose-600 dark:text-rose-300" },
  unknown: { icon: CircleDashed, className: "text-sn-label-off" },
};

/**
 * 健康评分：一个大数字、一条刻度尺和逐项诊断。没有流量时不打分，显示「空闲」。
 * 刻度的颜色跟着档位走，和旁边的标签、诊断图标是同一套语义。
 */
export function HealthPanel({
  report,
  legacy = false,
}: {
  report: MonitorHealthReport;
  /** 旧后端：渠道与耗时检查缺数据是因为接口不存在，而不是上一周期没有数据。 */
  legacy?: boolean;
}) {
  const { t } = useTranslation();
  const level = t(`monitor_center.health.level_${report.level}`);

  return (
    <div className="mc-health" data-level={report.level}>
      <h3 className="mc-title">
        <MonitorCardTitle icon={HeartPulse} hue="emerald" label={t("monitor_center.health.title")} />
      </h3>
      <div className="mt-3 flex items-center justify-between gap-3">
        {report.score === null ? (
          <span className="text-2xl leading-9 font-semibold text-sn-label3">{level}</span>
        ) : (
          <>
            <span className="flex items-baseline gap-1.5">
              <AnimatedNumber
                value={report.score}
                format={(value) => String(Math.round(value))}
                className="text-4xl leading-9 font-semibold tracking-tight text-sn-label tabular-nums"
              />
              <span className="text-xs text-sn-label3">/ 100</span>
            </span>
            <StatusTag tone={LEVEL_TONE[report.level]}>{level}</StatusTag>
          </>
        )}
      </div>
      <ScoreScale score={report.score} />
      {report.checks.length === 0 ? (
        <p className="mt-4 text-xs text-sn-label3">{t("monitor_center.health.idle_hint")}</p>
      ) : (
        <dl className="mc-checks">
          {report.checks.map((check) => {
            const { icon: Icon, className } = CHECK_ICON[check.level];
            return (
              <div key={check.key}>
                <dt>
                  <Icon size={14} className={`shrink-0 ${className}`} aria-hidden="true" />
                  {t(`monitor_center.health.check_${check.key}`)}
                </dt>
                <dd>
                  {legacy && check.level === "unknown"
                    ? t("monitor_center.needs_upgrade")
                    : t(`monitor_center.health.${check.key}_${check.level}`, check.values)}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

const TICKS = 48;

/** 一条刻度尺：分数到哪，刻度亮到哪。首次出现时从左到右依次亮起，之后只有变化的几格换颜色。 */
function ScoreScale({ score }: { score: number | null }) {
  const lit = score === null ? 0 : Math.round((score / 100) * TICKS);
  return (
    <div className="mc-scale" aria-hidden="true">
      {Array.from({ length: TICKS }, (_, index) => (
        <span
          key={index}
          data-lit={index < lit || undefined}
          data-tip={index === lit - 1 || undefined}
          style={{ "--i": index } as CSSProperties}
        />
      ))}
    </div>
  );
}
