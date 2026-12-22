import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import i18n from "@code-proxy/i18n";
import { SystemMonitorSection } from "../SystemMonitorSection";
import { formatUptime } from "../systemFormat";
import type { SystemStats } from "../useSystemStats";

const stats = {
  db_size_bytes: 8192,
  db_engine: "postgres",
  log_content_store_bytes: 1024,
  log_dir_size_bytes: 2048,
  log_size_bytes: 2048,
  process_mem_bytes: 64 * 1024 * 1024,
  process_mem_pct: 3,
  process_cpu_pct: 2,
  go_routines: 12,
  go_heap_bytes: 16 * 1024 * 1024,
  system_cpu_pct: 10,
  system_mem_total: 2 * 1024 * 1024 * 1024,
  system_mem_used: 512 * 1024 * 1024,
  system_mem_pct: 25,
  net_bytes_sent: 1000,
  net_bytes_recv: 2000,
  net_send_rate: 10,
  net_recv_rate: 20,
  disk_total: 100 * 1024 * 1024 * 1024,
  disk_used: 40 * 1024 * 1024 * 1024,
  disk_free: 60 * 1024 * 1024 * 1024,
  disk_pct: 40,
  uptime_seconds: 3600,
  start_time: "2026-07-09T12:00:00Z",
  channel_latency: [],
  active_concurrency: null,
  total_in_flight: 0,
  total_rpm: 0,
  total_tpm: 0,
} satisfies SystemStats;

describe("SystemMonitorSection", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  test("shows PostgreSQL for postgres runtime database stats", () => {
    render(<SystemMonitorSection stats={stats} connected apiKeyCount={1} />);

    expect(screen.getByText("PostgreSQL")).toBeInTheDocument();
    expect(screen.queryByText("SQLite + WAL + SHM")).toBeNull();
  });

  test("defaults missing db engine to PostgreSQL", () => {
    render(
      <SystemMonitorSection stats={{ ...stats, db_engine: undefined }} connected apiKeyCount={1} />,
    );

    expect(screen.getByText("PostgreSQL")).toBeInTheDocument();
    expect(screen.queryByText(/sqlite/i)).toBeNull();
  });

  test("draws each resource in both styles and switches to amber / red only as it climbs", () => {
    render(
      <SystemMonitorSection
        stats={{ ...stats, system_cpu_pct: 23, system_mem_pct: 85, process_cpu_pct: 97, process_mem_pct: 7 }}
        connected
        apiKeyCount={1}
      />,
    );

    const [sysCpu, sysMem, svcCpu, svcMem] = screen.getAllByTestId("monitor-meter-fill");
    expect(sysCpu).toHaveStyle({ width: "23%" });
    // 系统监控默认采用分类语义色（CPU 天蓝、内存紫），告警档覆盖成琥珀 / 红。
    expect(sysCpu).toHaveClass("bg-sky-500");
    expect(sysMem).toHaveClass("bg-amber-500");
    expect(svcCpu).toHaveClass("bg-rose-500");
    expect(svcMem).toHaveClass("bg-violet-500");
    // 多彩外观（colorful: 变体）叠加同色系渐变。
    expect(sysCpu).toHaveClass("colorful:from-sky-400", "colorful:to-blue-500");
    expect(svcMem).toHaveClass("colorful:from-violet-400");
    expect(sysMem).toHaveClass("colorful:from-amber-300");
    expect(svcCpu).toHaveClass("colorful:from-rose-400");
    expect(sysCpu.parentElement).toHaveClass("bg-sky-500/12", "colorful:bg-sky-500/12");
    // 进度条首次出现从 0 长到实际值，减少动态效果时关掉。
    expect(sysCpu.className).toContain("motion-safe:animate-[quota-bar-grow");
    expect(screen.getByRole("img", { name: "Critical" })).toBeInTheDocument();
  });

  test("labels the health score and disk state in both styles and shows the live channel", () => {
    render(<SystemMonitorSection stats={stats} connected apiKeyCount={1} />);

    // 夹具的加权健康分是 88.5，落在「良好」档；磁盘 40% 是「正常」。简约风格下一切正常不是
    // 需要注意的消息，标签是中性的灰；多彩风格下是绿色标签。
    expect(screen.getByText("Good")).toHaveClass("text-sn-label2", "colorful:text-emerald-700");
    expect(screen.getByText("Normal")).toHaveClass("text-sn-label2", "colorful:text-emerald-700");
    expect(screen.getByText("Live")).toBeInTheDocument();
    // 「已用」出现两次：环中央的说明，和环下方图例行（图例改成纯文字行，不再是淡底小块）。
    expect(screen.getAllByText("Used", { selector: "span" })).toHaveLength(2);
  });

  test("formats uptime by active locale and keeps metric headers aligned at a fixed height", async () => {
    const uptimeSeconds = 9 * 86_400 + 3 * 3_600 + 13 * 60;
    expect(formatUptime(uptimeSeconds, "en")).toBe("9d 3h 13m");
    expect(formatUptime(uptimeSeconds, "zh-CN")).toBe("9 天 3 小时 13 分");
    expect(formatUptime(uptimeSeconds, "ru")).toBe("9 д 3 ч 13 мин");
    expect(formatUptime(0, "zh-CN")).toBe("0 秒");

    await i18n.changeLanguage("zh-CN");
    render(<SystemMonitorSection stats={{ ...stats, uptime_seconds: uptimeSeconds }} connected apiKeyCount={1} />);

    expect(screen.getByText("9 天 3 小时 13 分")).toBeInTheDocument();
    const healthHeader = screen.getByText("健康评分").closest("div");
    const uptimeHeader = screen.getByText("运行时间").closest("div");
    expect(healthHeader).toHaveClass("min-h-6", "items-center");
    expect(uptimeHeader).toHaveClass("min-h-6", "items-center");
  });
});
