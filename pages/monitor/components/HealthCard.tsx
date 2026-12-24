import { useTranslation } from "react-i18next";
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  HeartPulse,
  type SatinIconComponent,
} from "@code-proxy/ui/icons";
import { AnimatedNumber, Card, StatusTag, type StatusTagTone } from "@code-proxy/ui";
import { MeterRing, meterTone, type MeterTone } from "@features/monitor-widgets/monitorVisuals";
import type {
  MonitorCheckLevel,
  MonitorHealthLevel,
  MonitorHealthReport,
} from "../model/monitorHealth";
import { MonitorCardTitle } from "./MonitorCardTitle";

/**
 * 档位的标签、环色与柔光。告警琥珀、告急红在两种风格下一样；健康 / 良好在多彩风格下是绿色
 * 标签、绿色渐变环，卡片顶上一层同色柔光，让它在一排白卡片里成为视觉起点；简约风格下是中性
 * 标签、强调色环、没有柔光。空闲是灰环。
 */
const LEVEL_STYLE: Record<MonitorHealthLevel, { statusTone: StatusTagTone; ring: MeterTone; glow: string }> = {
  healthy: {
    statusTone: "ok",
    ring: meterTone("normal", "emerald"),
    glow: "bg-[radial-gradient(70%_100%_at_50%_0%,rgb(16_185_129/0.13),transparent)]",
  },
  good: {
    statusTone: "ok",
    ring: meterTone("normal", "emerald"),
    glow: "bg-[radial-gradient(70%_100%_at_50%_0%,rgb(16_185_129/0.1),transparent)]",
  },
  warning: {
    statusTone: "warn",
    ring: meterTone("warn"),
    glow: "bg-[radial-gradient(70%_100%_at_50%_0%,rgb(245_158_11/0.15),transparent)]",
  },
  critical: {
    statusTone: "bad",
    ring: meterTone("critical"),
    glow: "bg-[radial-gradient(70%_100%_at_50%_0%,rgb(244_63_94/0.15),transparent)]",
  },
  idle: { statusTone: "neutral", ring: meterTone("normal", "sky"), glow: "" },
};

const CHECK_ICON: Record<MonitorCheckLevel, { icon: SatinIconComponent; className: string }> = {
  ok: { icon: CircleCheck, className: "text-emerald-600 dark:text-emerald-300" },
  warn: { icon: CircleAlert, className: "text-amber-600 dark:text-amber-300" },
  critical: { icon: CircleX, className: "text-rose-600 dark:text-rose-300" },
  unknown: { icon: CircleDashed, className: "text-sn-label-off" },
};

/**
 * 健康评分：环形图 + 逐项诊断。环与诊断用同一套语义（正常绿 / 强调色、琥珀留意、红告急）。
 * 没有流量时不打分，显示「空闲」。
 */
export function HealthCard({
  report,
  loading,
  legacy = false,
}: {
  report: MonitorHealthReport;
  loading: boolean;
  /** 旧后端：渠道与耗时检查缺数据是因为接口不存在，而不是上一周期没有数据。 */
  legacy?: boolean;
}) {
  const { t } = useTranslation();
  const style = LEVEL_STYLE[report.level];

  return (
    <Card
      loading={loading}
      title={
        <span className="relative z-[1]">
          <MonitorCardTitle icon={HeartPulse} hue="emerald" label={t("monitor_center.health.title")} />
        </span>
      }
      actions={
        <StatusTag tone={style.statusTone} className="relative z-[1]">
          {t(`monitor_center.health.level_${report.level}`)}
        </StatusTag>
      }
      className="h-full overflow-hidden"
      bodyClassName="flex flex-1 flex-col gap-4"
    >
      {style.glow ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 hidden h-40 colorful:block ${style.glow}`}
        />
      ) : null}
      <div className="relative flex justify-center">
        <MeterRing
          value={report.score ?? 0}
          tone={style.ring}
          className="size-32"
          strokeWidth={11}
        >
          {report.score !== null ? (
            <>
              <AnimatedNumber
                value={report.score}
                format={(value) => String(Math.round(value))}
                className="text-4xl font-semibold tracking-tight tabular-nums text-sn-label"
              />
              <span className="mt-0.5 text-2xs font-medium text-sn-label3">/ 100</span>
            </>
          ) : (
            <span className="text-sm font-medium text-sn-label3">
              {t("monitor_center.health.level_idle")}
            </span>
          )}
        </MeterRing>
      </div>
      <ul className="relative space-y-2">
        {report.checks.length === 0 ? (
          <li className="text-center text-xs text-sn-label3">{t("monitor_center.health.idle_hint")}</li>
        ) : (
          report.checks.map((check) => {
            const { icon: Icon, className } = CHECK_ICON[check.level];
            return (
              <li key={check.key} className="flex items-start gap-2 text-xs leading-5">
                <span className="flex h-5 shrink-0 items-center" aria-hidden="true">
                  <Icon size={16} className={className} />
                </span>
                <span className="min-w-0 text-sn-label2">
                  <span className="font-medium text-sn-label">
                    {t(`monitor_center.health.check_${check.key}`)}
                  </span>
                  <span className="mx-1 text-sn-label-off">·</span>
                  {legacy && check.level === "unknown"
                    ? t("monitor_center.needs_upgrade")
                    : t(`monitor_center.health.${check.key}_${check.level}`, check.values)}
                </span>
              </li>
            );
          })
        )}
      </ul>
    </Card>
  );
}
