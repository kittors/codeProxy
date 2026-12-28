import { useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Cpu,
  Database,
  FileText,
  HardDrive,
  HeartPulse,
  Layers,
  MemoryStick,
  Network,
  Wifi,
  Zap,
  type SatinIconComponent,
} from "@code-proxy/ui/icons";
import { formatPercent } from "@code-proxy/domain";
import { Card, NumberFlow, Skeleton, StatusTag } from "@code-proxy/ui";
import type { SystemStats } from "./useSystemStats";
import { formatBytes, formatMs, formatRate, formatUptime } from "./systemFormat";
import {
  LevelDot,
  LevelPill,
  MeterBar,
  MetricIcon,
  TickGauge,
  USAGE_LEVEL_LABEL_KEY,
  meterTone,
  usageLevel,
  usageTone,
  type MonitorHue,
  type UsageLevel,
} from "@features/monitor-widgets/monitorVisuals";

/*
 * 层级：「系统监控」是页面上的一个分区（标题 + 网格），不是一张大卡片；网格里的每个指标才是
 * 卡片，而且只有这一层——卡片里不再套淡底小块。以前这里是「大卡 → 小卡 → 淡底块 / 图标块」
 * 四层圆角叠在一起，圆角各有各的圆心，看着别扭。
 *
 * 颜色跟随「外观」（见 monitorVisuals）：多彩风格下每类指标有分类色——图标块、刻度条、渐变条；简约风格只有告警档变色。图标块的圆角与卡片同心（rounded-inner）。
 */

/* ═══════════════════════════════════════════════════════════
   Helpers
   ═══════════════════════════════════════════════════════════ */

/** Compute an overall health score (0-100) from system stats */
function computeHealthScore(s: SystemStats): number {
  // Weighted: sys CPU 30%, sys Mem 30%, proc CPU 20%, proc Mem 20%
  const cpuScore = Math.max(0, 100 - s.system_cpu_pct);
  const memScore = Math.max(0, 100 - s.system_mem_pct);
  const procCpu = Math.max(0, 100 - Math.min(s.process_cpu_pct, 100));
  const procMem = Math.max(0, 100 - s.process_mem_pct);
  return cpuScore * 0.3 + memScore * 0.3 + procCpu * 0.2 + procMem * 0.2;
}

/**
 * 健康评分分档：健康、良好是正常档（简约风格强调色、多彩风格绿），告警琥珀，风险红；
 * 环与标签同档。
 */
function healthTone(score: number): { key: string; level: UsageLevel; hue: MonitorHue } {
  if (score >= 90) return { key: "system_monitor.health_healthy", level: "normal", hue: "emerald" };
  if (score >= 70) return { key: "system_monitor.health_good", level: "normal", hue: "emerald" };
  if (score >= 50) return { key: "system_monitor.health_warning", level: "warn", hue: "amber" };
  return { key: "system_monitor.health_risk", level: "critical", hue: "rose" };
}

/** 卡片标题行：图标（多彩时是分类色图标块）+ 标签，右侧可放状态。 */
function MetricHeader({
  icon,
  hue,
  label,
  children,
}: {
  icon: SatinIconComponent;
  hue: MonitorHue;
  label: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-6 items-center justify-between gap-3 icon-hue:min-h-8">
      <span className="flex min-w-0 items-center gap-2 text-xs leading-4 font-medium text-sn-label2">
        <MetricIcon icon={icon} hue={hue} />
        <span className="truncate">{label}</span>
      </span>
      {children}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   Health hero (left panel focal point)
   ═══════════════════════════════════════════════════════════ */

function HealthScoreCard({ score }: { score: number }) {
  const { t } = useTranslation();
  const tone = healthTone(score);

  return (
    <Card className="h-full">
      <MetricHeader icon={HeartPulse} hue={tone.hue} label={t("system_monitor.health_score")}>
        <LevelPill level={tone.level}>{t(tone.key)}</LevelPill>
      </MetricHeader>
      <Reading note="/ 100">
        <NumberFlow value={score} format={formatRoundedInt} />
      </Reading>
      <TickGauge value={score} tone={meterTone(tone.level, tone.hue)} className="mt-3 h-6" />
    </Card>
  );
}

/** 卡里的大读数和跟在后面的小字。 */
function Reading({ note, children }: { note: ReactNode; children: ReactNode }) {
  return (
    <p className="mt-2 flex items-baseline gap-1.5">
      <span className="text-3xl leading-9 font-semibold tracking-tight tabular-nums text-sn-label">{children}</span>
      <span className="text-xs text-sn-label3">{note}</span>
    </p>
  );
}

/** 一行「标签 … 数值」，代替以前卡片里的淡底小块。 */
function StatLine({ label, value, marker }: { label: string; value: ReactNode; marker?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-sn-label3">
        {marker}
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold tabular-nums text-sn-label">{value}</span>
    </div>
  );
}

const formatFixedPercent = (value: number) => formatPercent(value);
const formatRoundedInt = (value: number) => String(Math.round(value));

function DiskUsageCard({ stats }: { stats: SystemStats }) {
  const { t } = useTranslation();
  const pct = Math.min(Math.max(Number(stats.disk_pct ?? 0), 0), 100);
  const level = usageLevel(pct);
  const sizes = [
    { label: t("system_monitor.disk_used"), value: stats.disk_used },
    { label: t("system_monitor.disk_free"), value: stats.disk_free },
  ];

  return (
    <Card className="h-full">
      <MetricHeader icon={HardDrive} hue="sky" label={t("system_monitor.disk")}>
        <LevelPill level={level}>{t(USAGE_LEVEL_LABEL_KEY[level])}</LevelPill>
      </MetricHeader>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <Reading note={t("system_monitor.disk_used")}>
          <NumberFlow value={pct} format={formatFixedPercent} />
        </Reading>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 pb-1 text-xs text-sn-label3">
          {sizes.map((item) => (
            <div key={item.label} className="flex items-baseline gap-1.5">
              <dt>{item.label}</dt>
              <dd className="font-medium tabular-nums text-sn-label">
                <NumberFlow value={item.value} format={formatBytes} />
              </dd>
            </div>
          ))}
          <div className="tabular-nums">
            {t("system_monitor.total_size", { size: formatBytes(stats.disk_total) })}
          </div>
        </dl>
      </div>
      <TickGauge value={pct} tone={usageTone(pct, "sky")} className="mt-3 h-6" />
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════
   Resource bar (CPU / memory)
   ═══════════════════════════════════════════════════════════ */

function ResourceBar({
  icon,
  hue,
  label,
  value,
  pct,
  detail,
}: {
  icon: SatinIconComponent;
  hue: MonitorHue;
  label: string;
  value: ReactNode;
  pct: number;
  detail?: string;
}) {
  const { t } = useTranslation();
  const level = usageLevel(pct);
  return (
    <Card bodyClassName="mt-0" className="h-full">
      <MetricHeader icon={icon} hue={hue} label={label}>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-base font-semibold tabular-nums text-sn-label">{value}</span>
          <LevelDot level={level} label={t(USAGE_LEVEL_LABEL_KEY[level])} />
        </span>
      </MetricHeader>
      <MeterBar pct={pct} tone={meterTone(level, hue)} className="mt-3 h-bar" />
      {detail ? <p className="mt-1.5 text-xs text-sn-label3">{detail}</p> : null}
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════
   Mini KPI
   ═══════════════════════════════════════════════════════════ */

function MiniKpi({
  label,
  value,
  icon,
  hue,
  sublabel,
}: {
  label: string;
  value: ReactNode;
  icon: SatinIconComponent;
  hue: MonitorHue;
  sublabel?: string;
}) {
  return (
    <Card bodyClassName="flex h-full flex-col gap-3" className="h-full">
      <MetricHeader icon={icon} hue={hue} label={label} />
      <div className="min-w-0">
        <p className="truncate text-xl font-semibold tracking-tight tabular-nums text-sn-label">{value}</p>
        {sublabel ? <p className="mt-0.5 truncate text-xs text-sn-label3">{sublabel}</p> : null}
      </div>
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════
   Network
   ═══════════════════════════════════════════════════════════ */

function NetworkCard({ stats }: { stats: SystemStats }) {
  const { t } = useTranslation();
  const rows = [
    {
      key: "up",
      icon: ArrowUpRight,
      iconTone: "text-emerald-600 dark:text-emerald-400",
      rateValue: stats.net_send_rate,
      total: t("system_monitor.up_total", { size: formatBytes(stats.net_bytes_sent) }),
    },
    {
      key: "down",
      icon: ArrowDownRight,
      iconTone: "text-sky-600 dark:text-sky-400",
      rateValue: stats.net_recv_rate,
      total: t("system_monitor.down_total", { size: formatBytes(stats.net_bytes_recv) }),
    },
  ];
  return (
    <Card bodyClassName="mt-0 flex h-full flex-col gap-3" className="h-full">
      <MetricHeader icon={Wifi} hue="emerald" label={t("system_monitor.network_traffic")} />
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        {rows.map((row) => (
          <div key={row.key} className="flex min-w-0 items-center gap-2">
            <row.icon
              size={14}
              className={`shrink-0 ${row.iconTone}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tabular-nums text-sn-label">
                <NumberFlow value={row.rateValue} format={formatRate} />
              </p>
              <p className="truncate text-xs text-sn-label3">{row.total}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-auto">
        <StatLine
          label={t("system_monitor.total_traffic")}
          value={<NumberFlow value={stats.net_bytes_sent + stats.net_bytes_recv} format={formatBytes} />}
        />
      </div>
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════
   Channel latency
   ═══════════════════════════════════════════════════════════ */

function AverageLatencyCard({
  avgLatency,
  apiKeyCount,
}: {
  avgLatency: number;
  apiKeyCount: number;
}) {
  const { t } = useTranslation();
  const tiles = [
    {
      label: t("system_monitor.latency"),
      value: <NumberFlow value={avgLatency} format={formatMs} />,
    },
    {
      label: t("system_monitor.key_count"),
      value: <NumberFlow value={apiKeyCount} format={formatRoundedInt} />,
    },
  ];

  return (
    <Card bodyClassName="mt-0 flex h-full flex-col gap-3" className="h-full">
      <MetricHeader icon={Network} hue="indigo" label={t("system_monitor.channel_avg_latency")} />
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="min-w-0">
            <div className="truncate text-xs text-sn-label3">{tile.label}</div>
            <div className="mt-1 truncate text-xl font-semibold tracking-tight tabular-nums text-sn-label">
              {tile.value}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════
   Skeleton
   ═══════════════════════════════════════════════════════════ */

function SkeletonLayout() {
  const small = (key: number) => (
    <Card key={key}>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-3 h-6 w-24" />
      <Skeleton className="mt-2 h-3 w-32" />
    </Card>
  );
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1].map((key) => (
          <Card key={key}>
            <Skeleton className="h-4 w-20" />
            <Skeleton className="mt-3 h-8 w-28" />
            <Skeleton className="mt-3 h-6 w-full" rounded="sm" />
          </Card>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map(small)}</div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[4, 5, 6, 7].map(small)}</div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   Main Section — exported
   ═══════════════════════════════════════════════════════════ */

/**
 * 右上角的数据通道状态：统一采用 Satin 原生 `.sn-tag` 状态胶囊，实时推送呈脉冲态 `.sn-run`，
 * 退回轮询时为中性灰胶囊。
 */
function LiveIndicator({ connected }: { connected: boolean }) {
  const { t } = useTranslation();
  return (
    <StatusTag tone={connected ? "run" : "neutral"}>
      {connected ? t("system_monitor.live") : t("system_monitor.polling")}
    </StatusTag>
  );
}

export function SystemMonitorSection({
  stats,
  connected = false,
  apiKeyCount = 0,
}: {
  stats?: SystemStats | null;
  connected?: boolean;
  apiKeyCount?: number;
}) {
  const { t, i18n } = useTranslation();
  const formatLocalizedUptime = useCallback(
    (seconds: number) => formatUptime(seconds, i18n.language),
    [i18n.language],
  );

  if (!stats) {
    return (
      <Card
        flat
        title={t("system_monitor.title")}
        actions={
          <StatusTag tone="run">
            {t("system_monitor.connecting")}
          </StatusTag>
        }
      >
        <SkeletonLayout />
      </Card>
    );
  }

  const health = computeHealthScore(stats);
  const logDirSizeBytes = stats.log_dir_size_bytes || stats.log_size_bytes;
  const channelLatency = stats.channel_latency ?? [];
  const latencyWeight = channelLatency.reduce((acc, item) => acc + item.count, 0);
  const averageLatency =
    latencyWeight > 0
      ? channelLatency.reduce((acc, item) => acc + item.avg_ms * item.count, 0) / latencyWeight
      : 0;
  const rawDBEngine = stats.db_engine?.trim();
  const dbEngine = (rawDBEngine || "postgres").toLowerCase();
  const dbSublabel =
    dbEngine === "postgres" || dbEngine === "postgresql"
      ? t("system_monitor.postgresql")
      : rawDBEngine;

  return (
    <Card
      flat
      title={t("system_monitor.title")}
      description={t("system_monitor.updated_at", { time: new Date().toLocaleTimeString() })}
      actions={<LiveIndicator connected={connected} />}
    >
      <div className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <HealthScoreCard score={health} />
          <DiskUsageCard stats={stats} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ResourceBar
            icon={Cpu}
            hue="sky"
            label={t("system_monitor.system_cpu")}
            value={<NumberFlow value={Number(stats.system_cpu_pct ?? 0)} format={formatFixedPercent} />}
            pct={Number(stats.system_cpu_pct ?? 0)}
          />
          <ResourceBar
            icon={MemoryStick}
            hue="violet"
            label={t("system_monitor.system_memory")}
            value={<NumberFlow value={Number(stats.system_mem_pct ?? 0)} format={formatFixedPercent} />}
            pct={Number(stats.system_mem_pct ?? 0)}
            detail={`${formatBytes(stats.system_mem_used ?? 0)} / ${formatBytes(stats.system_mem_total ?? 0)}`}
          />
          <ResourceBar
            icon={Cpu}
            hue="sky"
            label={t("system_monitor.service_cpu")}
            value={<NumberFlow value={Number(stats.process_cpu_pct ?? 0)} format={formatFixedPercent} />}
            pct={Math.min(Number(stats.process_cpu_pct ?? 0), 100)}
          />
          <ResourceBar
            icon={MemoryStick}
            hue="violet"
            label={t("system_monitor.service_memory")}
            value={<NumberFlow value={Number(stats.process_mem_pct ?? 0)} format={formatFixedPercent} />}
            pct={Number(stats.process_mem_pct ?? 0)}
            detail={formatBytes(stats.process_mem_bytes ?? 0)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MiniKpi
            label={t("system_monitor.uptime")}
            value={<NumberFlow value={stats.uptime_seconds} format={formatLocalizedUptime} />}
            icon={Clock}
            hue="emerald"
            sublabel={t("system_monitor.started", {
              time: new Date(stats.start_time).toLocaleString(),
            })}
          />
          <MiniKpi
            label={t("system_monitor.goroutines")}
            value={<NumberFlow value={stats.go_routines} format={formatRoundedInt} />}
            icon={Zap}
            hue="violet"
            sublabel={t("system_monitor.heap", { size: formatBytes(stats.go_heap_bytes) })}
          />
          <MiniKpi
            label={t("system_monitor.database")}
            value={<NumberFlow value={stats.db_size_bytes} format={formatBytes} />}
            icon={Database}
            hue="sky"
            sublabel={dbSublabel}
          />
          <MiniKpi
            label={t("system_monitor.log_storage")}
            value={<NumberFlow value={stats.log_content_store_bytes} format={formatBytes} />}
            icon={FileText}
            hue="amber"
            sublabel={t("system_monitor.request_log_content")}
          />
        </div>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <NetworkCard stats={stats} />
          <AverageLatencyCard avgLatency={averageLatency} apiKeyCount={apiKeyCount} />
          <MiniKpi
            label={t("system_monitor.log_dir")}
            value={<NumberFlow value={logDirSizeBytes} format={formatBytes} />}
            icon={Layers}
            hue="amber"
            sublabel={t("system_monitor.log_files")}
          />
        </div>
      </div>
    </Card>
  );
}
