import type { Page } from "@playwright/test";

export const PIXEL_GRID_VIEWPORT = { width: 1470, height: 836 } as const;

const BASE_TIME = Date.parse("2026-12-01T11:20:00+08:00");
const isoAt = (offsetMs: number) => new Date(BASE_TIME + offsetMs).toISOString();

const principal = {
  user_id: "u-admin",
  username: "admin",
  display_name: "管理员",
  tenant_id: "t-system",
  tenant_slug: "system",
  is_super_admin: true,
  platform_admin: true,
  must_change_password: false,
  kind: "user_session",
  roles: [],
  permissions: ["*"],
  menus: [],
  effective_tenant: {
    id: "t-system",
    name: "System Administration",
    slug: "system",
    type: "system",
    status: "active",
    effective_status: "active",
    expires_at: null,
    description: "",
    version: 1,
    created_at: isoAt(-86_400_000),
    updated_at: isoAt(-3_600_000),
  },
  user: {
    id: "u-admin",
    tenant_id: "t-system",
    username: "admin",
    display_name: "管理员",
    status: "active",
    must_change_password: false,
    role_ids: [],
    role_codes: ["platform_super_admin"],
    version: 1,
    created_at: isoAt(-86_400_000),
    updated_at: isoAt(-3_600_000),
  },
};

const systemStats = {
  db_size_bytes: 1_820_000_000,
  log_content_store_bytes: 640_000_000,
  log_dir_size_bytes: 128_000_000,
  log_size_bytes: 48_000_000,
  process_mem_bytes: 512_000_000,
  process_mem_pct: 12.4,
  process_cpu_pct: 18.6,
  go_routines: 284,
  go_heap_bytes: 310_000_000,
  system_cpu_pct: 31.2,
  system_mem_total: 16_000_000_000,
  system_mem_used: 7_680_000_000,
  system_mem_pct: 48.0,
  net_bytes_sent: 124_000_000_000,
  net_bytes_recv: 88_000_000_000,
  net_send_rate: 4_850_000,
  net_recv_rate: 2_310_000,
  disk_total: 100_000_000_000,
  disk_used: 41_200_000_000,
  disk_free: 58_800_000_000,
  disk_pct: 41.2,
  uptime_seconds: 864_000,
  total_in_flight: 14,
  total_rpm: 168,
  total_tpm: 482_000,
  start_time: isoAt(-864_000_000),
  channel_latency: [
    { channel: "claude-main", avg_ms: 842, count: 420 },
    { channel: "codex-main", avg_ms: 615, count: 318 },
  ],
  active_concurrency: [
    { channel: "claude-main", active: 8, limit: 32 },
    { channel: "codex-main", active: 6, limit: 24 },
  ],
};

function buildClusterStatus() {
  const snapshot = (over: Record<string, unknown> = {}) => ({
    schema: 1,
    collected_at: isoAt(-2_000),
    version: "dev-1234567",
    started_at: isoAt(-3 * 3_600_000),
    gomaxprocs: 7,
    goroutines: 812,
    host: {
      cpus: 8,
      cpu: { window_seconds: 5, busy_cores: 1.4, steal_cores: 0.4, iowait_cores: 0.1, idle_cores: 6.1 },
      load: { load1: 2.4, load5: 2.1, load15: 1.8 },
      memory: { total_bytes: 8 * 1024 ** 3, available_bytes: 3 * 1024 ** 3 },
    },
    cgroup: {
      path: "/system.slice/clirelay.service",
      cpu: {
        usage_usec: 1,
        nr_periods: 1,
        nr_throttled: 0,
        throttled_usec: 0,
        quota_cores: 7,
        window: { seconds: 5, usage_cores: 1.8, throttled_ratio: 0.04, throttled_seconds: 0.1 },
      },
      memory: { current_bytes: 1.5 * 1024 ** 3, high_bytes: 3 * 1024 ** 3, max_bytes: 4 * 1024 ** 3 },
    },
    traffic: {
      in_flight: 14,
      window_seconds: 60,
      requests: 840,
      bytes_in: 60 * 1024 * 1024,
      bytes_out: 6 * 1024 * 1024,
    },
    egress: {
      breaker_enabled: true,
      breaker_open: 0,
      auth_rejected: 0,
      unreachable: 0,
      check: { total: 4, unreachable: 0 },
    },
    disks: [
      {
        mount: "/",
        fs_type: "xfs",
        paths: [
          { use: "root", path: "/" },
          { use: "database", path: "/var/lib/clirelay/pg" },
        ],
        total_bytes: 32_144_076_800,
        used_bytes: 14_905_135_104,
        available_bytes: 17_238_941_696,
        inodes_total: 15_728_064,
        inodes_free: 15_634_235,
      },
    ],
    db: { rtt_ms: 4.2 },
    redis: { role: "cluster", rtt_ms: 3.1 },
    shared_redis: { configured: true, available: true },
    ...over,
  });

  return {
    enabled: true,
    node_id: "node-a",
    is_leader: true,
    active_nodes: 2,
    nodes: [
      {
        node_id: "node-a",
        version: "dev-1234567",
        advertise: "198.51.100.10",
        started_at: isoAt(-3 * 3_600_000),
        last_seen: isoAt(-2_000),
        leader: true,
        active: true,
        self: true,
        snapshot: snapshot({
          database: {
            collected_at: isoAt(-12_000),
            engine: "postgres",
            version: "15.19",
            started_at: isoAt(-16 * 3_600_000),
            in_recovery: false,
            size_bytes: 561_995_111,
            xid_age: 89_696,
            connections: { max: 200, reserved: 3, client: 19, active: 2, idle: 17, idle_in_transaction: 0, wal_senders: 1 },
            activity: {
              longest_transaction_seconds: 0,
              long_transactions: 0,
              longest_idle_in_transaction_seconds: 0,
              lock_waits: 0,
              longest_lock_wait_seconds: 0,
            },
            wal: { bytes: 83_886_080, files: 5, max_wal_size_bytes: 1_073_741_824, max_slot_keep_bytes: 4_294_967_296 },
            slots: [],
            replication: [],
            window: { seconds: 300, commits: 3_600, rollbacks: 2, blocks_hit: 550_000, blocks_read: 1_100, deadlocks: 0, temp_bytes: 0 },
          },
        }),
        snapshot_at: isoAt(-2_000),
      },
      {
        node_id: "node-b",
        version: "dev-1234567",
        advertise: "198.51.100.20",
        started_at: isoAt(-2 * 3_600_000),
        last_seen: isoAt(-3_000),
        leader: false,
        active: true,
        self: false,
        snapshot: snapshot(),
        snapshot_at: isoAt(-3_000),
      },
    ],
    hosts: [
      {
        host_id: "db-primary",
        role: "database",
        version: "dev-1234567",
        snapshot_at: isoAt(-6_000),
        age_seconds: 6,
        snapshot: snapshot({ cgroup: undefined, egress: undefined, db: undefined, redis: undefined, shared_redis: undefined }),
      },
    ],
  };
}

const dashboardSummary = {
  kpi: {
    total_requests: 52_640,
    success_requests: 52_061,
    failed_requests: 579,
    success_rate: 98.9,
    input_tokens: 5_210_000_000,
    output_tokens: 340_000_000,
    reasoning_tokens: 110_000_000,
    cached_tokens: 4_850_000_000,
    total_tokens: 5_550_000_000,
    total_cost: 2_318.42,
    cache_rate: 93.1,
    cache_hit_rate: 94.9,
  },
  trends: {
    dates: ["11-25", "11-26", "11-27", "11-28", "11-29", "11-30", "12-01"],
    requests: [6200, 7100, 8400, 7900, 7300, 8140, 7600],
    tokens: [650e6, 720e6, 890e6, 810e6, 760e6, 880e6, 840e6],
    cost: [280, 315, 388, 342, 310, 355, 328],
  },
  counts: {
    api_keys: 24,
    providers_total: 8,
    gemini_keys: 2,
    claude_keys: 3,
    codex_keys: 2,
    vertex_keys: 1,
    openai_providers: 2,
    auth_files: 16,
  },
  days: 7,
};

function buildMonitorOverview(rangeKey: string) {
  const bounds = [100, 250, 500, 1000, 2000, 3000, 5000, 10000, 15000, 30000];
  const histogram = [18, 42, 96, 180, 420, 310, 180, 92, 54, 24, 12];
  const modelRows = [
    {
      key: "gpt-5.4-codex",
      label: "gpt-5.4-codex",
      requests: 2_384,
      success: 2_382,
      failed: 2,
      success_rate: 99.92,
      latency_avg_ms: 17_800,
      total_tokens: 461_400_000,
      cost: 168.7,
      first_token_avg_ms: 4_850,
      generation_samples: 1_900,
      generation_tokens_per_second: 148,
      performance: {
        first_token_ms: { samples: 1_900, p50: 4_790, p90: 21_500 },
        generation_speed: { samples: 1_900, p50: 146, p90: 207 },
        first_token_ms_per_1k_input: 112,
      },
      trend: [220, 260, 410, 340, 590, 490],
      trend_failed: [0, 1, 0, 1, 0, 1],
    },
    {
      key: "claude-opus-4-6",
      label: "claude-opus-4-6",
      requests: 1_960,
      success: 1_942,
      failed: 18,
      success_rate: 99.08,
      latency_avg_ms: 14_200,
      total_tokens: 342_000_000,
      cost: 214.35,
      first_token_avg_ms: 3_120,
      generation_samples: 1_520,
      generation_tokens_per_second: 92,
      performance: {
        first_token_ms: { samples: 1_520, p50: 2_940, p90: 11_400 },
        generation_speed: { samples: 1_520, p50: 89, p90: 132 },
        first_token_ms_per_1k_input: 86,
      },
      trend: [180, 390, 250, 520, 310, 460],
      trend_failed: [2, 4, 1, 3, 2, 1],
    },
    {
      key: "gemini-3.8-pro",
      label: "gemini-3.8-pro",
      requests: 1_120,
      success: 1_108,
      failed: 12,
      success_rate: 98.93,
      latency_avg_ms: 9_600,
      total_tokens: 198_500_000,
      cost: 84.12,
      first_token_avg_ms: 2_250,
      generation_samples: 980,
      generation_tokens_per_second: 168,
      performance: {
        first_token_ms: { samples: 980, p50: 2_180, p90: 6_840 },
        generation_speed: { samples: 980, p50: 164, p90: 238 },
        first_token_ms_per_1k_input: 64,
      },
      trend: [260, 180, 310, 240, 190, 280],
      trend_failed: [1, 0, 2, 1, 0, 1],
    },
    {
      key: "gpt-5.6-terra",
      label: "gpt-5.6-terra",
      requests: 420,
      success: 416,
      failed: 4,
      success_rate: 99.05,
      latency_avg_ms: 6_400,
      total_tokens: 48_200_000,
      cost: 19.8,
      first_token_avg_ms: 1_820,
      generation_samples: 0,
      generation_tokens_per_second: null,
      performance: {
        first_token_ms: { samples: 280, p50: 1_750, p90: 4_120 },
        generation_speed: { samples: 0, p50: 0, p90: 0 },
        first_token_ms_per_1k_input: null,
      },
      trend: [80, 60, 105, 75, 90, 65],
      trend_failed: [0, 0, 1, 0, 0, 1],
    },
  ];

  return {
    generated_at: isoAt(0),
    capabilities: { "in-flight-requests": true },
    range: {
      key: rangeKey,
      start: isoAt(-24 * 3_600_000),
      end: isoAt(0),
      previous_start: isoAt(-48 * 3_600_000),
      previous_end: isoAt(-24 * 3_600_000),
      step_seconds: 3600,
      timezone: "Asia/Shanghai",
    },
    summary: {
      current: {
        requests: 14_820,
        success: 14_672,
        failed: 148,
        streaming: 11_900,
        success_rate: 99.0,
        total_tokens: 1_840_000_000,
        output_tokens: 120_000_000,
        cached_tokens: 1_580_000_000,
        cache_hit_rate: 95.4,
        cost: 682.45,
        latency_avg_ms: 1_840,
        first_token_avg_ms: 420,
      },
      previous: {
        requests: 12_100,
        success: 11_942,
        failed: 158,
        streaming: 9_800,
        success_rate: 98.7,
        total_tokens: 1_490_000_000,
        output_tokens: 96_000_000,
        cached_tokens: 1_240_000_000,
        cache_hit_rate: 94.2,
        cost: 590.1,
        latency_avg_ms: 2_050,
        first_token_avg_ms: 480,
      },
    },
    series: Array.from({ length: 12 }, (_, idx) => ({
      start: isoAt((idx - 11) * 3_600_000),
      requests: 1_050 + idx * 45,
      success: 1_040 + idx * 44,
      failed: 10 + (idx % 3),
      success_rate: 98.8 + (idx % 3) * 0.2,
      total_tokens: 140_000_000 + idx * 5_000_000,
      cost: 52 + idx * 2.5,
      latency_avg_ms: 1_750 + (idx % 4) * 90,
      first_token_avg_ms: 390 + (idx % 3) * 35,
    })),
    latency: {
      coverage_start: isoAt(-24 * 3_600_000),
      bounds_ms: bounds,
      total: {
        samples: 14_820,
        avg_ms: 1_840,
        max_ms: 12_400,
        p50_ms: 1_420,
        p90_ms: 3_680,
        p95_ms: 4_820,
        p99_ms: 8_910,
        histogram,
      },
      first_token: {
        samples: 11_900,
        avg_ms: 420,
        max_ms: 1_900,
        p50_ms: 380,
        p90_ms: 690,
        p95_ms: 840,
        p99_ms: 1_260,
        histogram,
      },
    },
    models: { rows: modelRows, total: modelRows.length },
    channels: {
      rows: [
        {
          key: "claude-main",
          label: "Claude Main",
          provider: "claude",
          auth_type: "oauth",
          requests: 8_420,
          failed: 60,
          success_rate: 99.29,
          trend: [600, 720, 740],
        },
        {
          key: "codex-main",
          label: "Codex Main",
          provider: "codex",
          auth_type: "oauth",
          requests: 6_400,
          failed: 88,
          success_rate: 98.63,
          trend: [500, 520, 580],
        },
      ],
      total: 2,
    },
    consumers: {
      rows: [
        {
          key: "eu:team",
          label: "核心研发",
          kind: "end_user",
          requests: 14_820,
          failed: 148,
          success_rate: 99.0,
        },
      ],
      total: 1,
    },
    heatmap: {
      start: isoAt(-7 * 86_400_000),
      days: 7,
      cells: Array.from({ length: 24 }, (_, idx) => ({
        weekday: idx % 7,
        hour: (idx * 3) % 24,
        requests: 420 + idx * 35,
        failed: idx % 5,
      })),
    },
    flows: {
      nodes: [
        { id: "consumer:eu:team", label: "核心研发", layer: "consumer" },
        { id: "model:claude-opus-4-6", label: "claude-opus-4-6", layer: "model" },
        { id: "model:gpt-5.4-codex", label: "gpt-5.4-codex", layer: "model" },
        { id: "channel:claude-main", label: "Claude Main", layer: "channel" },
        { id: "channel:codex-main", label: "Codex Main", layer: "channel" },
      ],
      links: [
        { source: "consumer:eu:team", target: "model:claude-opus-4-6", requests: 8_420, tokens: 900_000 },
        { source: "consumer:eu:team", target: "model:gpt-5.4-codex", requests: 6_400, tokens: 740_000 },
        { source: "model:claude-opus-4-6", target: "channel:claude-main", requests: 8_420, tokens: 900_000 },
        { source: "model:gpt-5.4-codex", target: "channel:codex-main", requests: 6_400, tokens: 740_000 },
      ],
    },
    recent_failures: [
      {
        id: 901,
        timestamp: isoAt(-600_000),
        model: "claude-opus-4-6",
        channel: "Claude Main",
        consumer: "核心研发",
        latency_ms: 4_820,
        streaming: true,
      },
      {
        id: 902,
        timestamp: isoAt(-1_200_000),
        model: "gpt-5.4-codex",
        channel: "Codex Main",
        consumer: "平台测试",
        latency_ms: 6_140,
        streaming: false,
      },
    ],
    filters: {
      models: modelRows.map((row) => ({ value: row.key, label: row.label, requests: row.requests })),
      channels: [
        { value: "claude-main", label: "Claude Main", requests: 8_420, provider: "claude" },
        { value: "codex-main", label: "Codex Main", requests: 6_400, provider: "codex" },
      ],
      consumers: [{ value: "eu:team", label: "核心研发", requests: 14_820, kind: "end_user" }],
    },
    loop_guard: { reply_loops: 3, tool_loops: 7, estimated_saved_cost: 12.84 },
  };
}

const monitorRealtime = {
  generated_at: isoAt(0),
  timezone: "Asia/Shanghai",
  points: Array.from({ length: 30 }, (_, idx) => ({
    start: isoAt((idx - 29) * 60_000),
    requests: 18 + (idx % 7),
    success: 18 + (idx % 7),
    failed: idx % 10 === 0 ? 1 : 0,
  })),
  current_rpm: 24,
  peak_rpm: 46,
  avg_rpm: 21,
  current_tpm: 186_400,
  peak_tpm: 312_000,
  avg_tpm: 164_200,
  last_5m: { requests: 118, success: 117, failed: 1, success_rate: 99.15, latency_avg_ms: 1_620 },
};

const monitorInFlight = {
  total: 3,
  generated_at: isoAt(0),
  requests: [
    {
      request_id: "req-stream",
      method: "POST",
      path: "/v1/messages",
      started_at: isoAt(-18_000),
      elapsed_ms: 18_000,
      stage: "streaming",
      stage_elapsed_ms: 14_000,
      model: "claude-opus-4-6",
      stream: true,
      attempt: 1,
      api_key_id: "key-0",
      api_key_name: "主力编码",
      account: { auth_id: "claude-main.json", label: "Claude Main", provider: "claude", group: "team" },
    },
    {
      request_id: "req-queued",
      method: "POST",
      path: "/v1/chat/completions",
      started_at: isoAt(-8_000),
      elapsed_ms: 8_000,
      stage: "queued",
      stage_elapsed_ms: 6_000,
      model: "gpt-5.4-codex",
      stream: false,
      attempt: 1,
      api_key_id: "key-1",
      api_key_name: "回归测试",
      account: { auth_id: "codex-main.json", label: "Codex Main", provider: "codex", group: "team" },
    },
    {
      request_id: "req-prep",
      method: "POST",
      path: "/v1/responses",
      started_at: isoAt(-900),
      elapsed_ms: 900,
      stage: "preparing",
      stage_elapsed_ms: 900,
      model: "gemini-3.8-pro",
      stream: true,
      attempt: 0,
      api_key_id: "key-2",
      api_key_name: "研发联调",
      account: null,
    },
  ],
};

const requestLogItems = Array.from({ length: 12 }, (_, index) => {
  const clients = [
    ["claude-code", "2.1.3", "claude-cli/2.1.3 (external, cli)"],
    ["codex-desktop", "0.62.0", "codex_desktop/0.62.0 (Mac OS 15.1.1; arm64)"],
    ["", "", ""],
  ] as const;
  const [clientName, clientVersion, userAgent] = clients[index % clients.length];
  return {
    id: 4000 + index,
    timestamp: isoAt(-index * 120_000),
    api_key: "sk-tes***l-qa",
    api_key_id: `qa-key-${index % 3}`,
    api_key_name: `研发密钥 ${index % 3}`,
    model: index % 2 ? "claude-sonnet-5-5-20261001" : "gpt-5.1-codex-max",
    source: index % 2 ? "claude" : "openai",
    channel_name: index % 2 ? "Anthropic main pool (Tokyo)" : "OpenAI fallback relay",
    provider: index % 2 ? "claude" : "openai",
    auth_type: index % 2 ? "oauth" : "api",
    auth_index: `auth-${index}`,
    failed: index === 3,
    streaming: index % 3 !== 1,
    latency_ms: 900 + index * 2_100,
    first_token_ms: 120 + index * 180,
    input_tokens: 120_000 + index * 9_910,
    output_tokens: 3_000 + index * 170,
    reasoning_tokens: 0,
    cached_tokens: index * 4_000,
    cache_read_tokens: index * 4_000,
    cache_write_tokens: 0,
    prompt_tokens: 120_000 + index * 9_910,
    total_tokens: 123_000 + index * 10_080,
    cost: 0.12 + index * 0.08,
    has_content: true,
    client_name: clientName,
    client_version: clientVersion,
    user_agent: userAgent,
  };
});

const authFiles = [
  { idx: "acc-0", provider: "codex", plan: "pro_20x", disabled: false, percent: 18 },
  { idx: "acc-1", provider: "claude", plan: "max_5x", disabled: false, percent: 42 },
  { idx: "acc-2", provider: "codex", plan: "pro_20x", disabled: true, percent: 85 },
  { idx: "acc-3", provider: "gemini", plan: "ultra", disabled: false, percent: 26 },
  { idx: "acc-4", provider: "claude", plan: "pro", disabled: false, percent: 64 },
  { idx: "acc-5", provider: "codex", plan: "plus", disabled: false, percent: 9 },
].map((entry, index) => ({
  file: {
    id: `auth-${entry.idx}`,
    name: `${entry.provider}-pool-${index}@example.com.json`,
    label: `${entry.provider}-pool-${index}@example.com`,
    type: entry.provider,
    provider: entry.provider,
    account_type: "oauth",
    auth_index: entry.idx,
    auth_subject_id: `sub-${entry.idx}`,
    disabled: entry.disabled,
    size: 1024,
    modified: BASE_TIME + index * 1000,
  },
  status: {
    auth_index: entry.idx,
    auth_subject_id: `sub-${entry.idx}`,
    provider: entry.provider,
    status_scope: "shared_subject",
    subject_scope: "shared",
    share_eligible: true,
    current_tenant_binding_count: 1,
    refresh_state: "success",
    health_status: entry.disabled ? "paused" : "ok",
    plan_type: entry.plan,
    subscription_expires_at: isoAt(30 * 86_400_000),
    subscription_source: "signed_claims",
    quotas: [
      {
        quota_key: "code_week",
        quota_label: "m_quota.code_weekly",
        percent: entry.percent,
        reset_at: isoAt(3 * 86_400_000),
        window_seconds: 604_800,
        observed_at: isoAt(-30_000),
      },
    ],
    usage: {
      request_total: 12_400 + index * 3_120,
      success_total: 12_310 + index * 3_100,
      failure_total: 90 + index * 20,
      success_rate: 0.992,
      cycle_request_total: 12_400 + index * 3_120,
      cycle_total_tokens: 1_250_000_000 + index * 400_000_000,
      cycle_known: true,
      updated_at: isoAt(-30_000),
    },
    version: 4,
    upstream_checked_at: isoAt(-30_000),
    quota_observed_at: isoAt(-30_000),
    updated_at: isoAt(-30_000),
  },
}));

const endUsers = Array.from({ length: 8 }, (_, index) => ({
  id: `end-user-${index}`,
  tenant_id: "t-system",
  username: `portal-user-${index}`,
  display_name: `门户成员 ${index + 1}`,
  status: index === 5 ? "locked" : "active",
  must_change_password: false,
  last_login_at: isoAt(-index * 3_600_000),
  created_at: isoAt(-30 * 86_400_000),
  updated_at: isoAt(-index * 1_800_000),
  version: 1,
  api_key_count: (index % 3) + 1,
  "daily-spending-used": 12.34 + index * 5.2,
  "lifetime-spending-used": 567.89 + index * 124.5,
  "daily-limit": index % 2 === 0 ? 2000 : undefined,
  "concurrency-limit": 10,
  "rpm-limit": 60,
  "tpm-limit": 100_000,
}));

const configYaml = [
  "port: 8318",
  "host: 127.0.0.1",
  "auth-dir: ./data/auth",
  "usage-statistics-enabled: true",
  "api-keys:",
  "  - sk-demo-placeholder-0001",
  "",
].join("\n");

const configPayload = {
  capabilities: { "node-metrics": true },
  "proxy-url": "",
  "request-retry": 5,
  "max-retry-interval": 30,
  "force-model-prefix": false,
  "ws-auth": true,
  debug: false,
  "request-log": true,
  "usage-statistics-enabled": true,
  "runtime-setting-versions": { debug: 1, "request-retry": 1 },
  config: {},
};

function buildStoredAppearance(uiScale: number | null) {
  const vars: Record<string, string> = {};
  if (uiScale !== null) {
    vars["--sn-pref-ui-scale"] = String(uiScale);
  }
  return {
    version: 2,
    settings: {
      palette: "quiet",
      icons: "mono",
      bars: "semantic",
      charts: "colorful",
      accent: "ink",
      status: { success: null, warning: null, danger: null },
      controlRadius: "pill",
      barThickness: 8,
      uiScale,
      textScale: 1,
      weightShift: 0,
    },
    attrs: {
      palette: "quiet",
      icons: "mono",
      bars: "semantic",
    },
    vars,
  };
}

export async function setupPixelGridMocks(page: Page, uiScale: number | null): Promise<void> {
  const storedAppearance = buildStoredAppearance(uiScale);

  await page.addInitScript((appearance) => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
    localStorage.setItem("code-proxy-admin-theme", "light");
    localStorage.setItem("code-proxy-admin-appearance", JSON.stringify(appearance));
    localStorage.setItem("authFilesPage.quotaAutoRefreshMs.v1", JSON.stringify(0));
  }, storedAppearance);

  await page.routeWebSocket("**/v0/management/system-stats/ws**", (ws) => {
    ws.onMessage(() => {
      ws.send(JSON.stringify(systemStats));
    });
    ws.send(JSON.stringify(systemStats));
  });

  await page.route("**/v0/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

    if (pathname.endsWith("/auth/me")) return json({ principal });
    if (pathname.endsWith("/update/check")) return json({ has_update: false });
    if (pathname.endsWith("/system-stats")) return json(systemStats);
    if (pathname.endsWith("/dashboard-summary")) return json(dashboardSummary);
    if (pathname.endsWith("/cluster")) return json(buildClusterStatus());

    if (pathname.endsWith("/usage/monitor/overview")) {
      return json(buildMonitorOverview(url.searchParams.get("range") ?? "24h"));
    }
    if (pathname.endsWith("/usage/monitor/realtime")) return json(monitorRealtime);
    if (pathname.endsWith("/usage/monitor/in-flight")) return json(monitorInFlight);

    if (pathname.endsWith("/usage/logs")) {
      return json({
        items: requestLogItems,
        total: requestLogItems.length,
        page: 1,
        size: 50,
        capabilities: { "api-key-id-filters": true, "loop-guard": true, "request-log-clients": true },
        filters: {
          api_key_ids: ["qa-key-0", "qa-key-1", "qa-key-2"],
          api_key_id_names: { "qa-key-0": "研发密钥 0", "qa-key-1": "研发密钥 1", "qa-key-2": "研发密钥 2" },
          models: ["gpt-5.1-codex-max", "claude-sonnet-5-5-20261001"],
          channels: ["OpenAI fallback relay", "Anthropic main pool (Tokyo)"],
          statuses: ["success", "failed"],
          guard_kinds: [],
          client_names: ["claude-code", "codex-desktop", "__unknown__"],
          client_name_counts: { "claude-code": 4, "codex-desktop": 4, __unknown__: 4 },
        },
        stats: { total: requestLogItems.length, success_rate: 91.7, total_tokens: 1_840_000, total_cost: 6.72 },
      });
    }
    if (pathname.endsWith("/request-log-storage/store-content")) return json({ enabled: true });

    if (pathname.endsWith("/auth-files")) return json({ files: authFiles.map((item) => item.file) });
    if (pathname.endsWith("/ai-accounts/status")) return json({ items: authFiles.map((item) => item.status) });
    if (pathname.includes("/ai-accounts/status-refresh")) {
      return json({ job_id: "job-1", state: "completed", total: 0, completed: 0, failed: 0, results: [] });
    }
    if (pathname.endsWith("/usage/entity-stats")) return json({ source: [], auth_index: [] });
    if (pathname.endsWith("/usage/auth-file-trend")) return json({ points: [] });

    if (pathname.endsWith("/end-users")) return json({ items: endUsers });

    if (pathname.endsWith("/config.yaml")) {
      return route.fulfill({
        status: 200,
        contentType: "text/yaml; charset=utf-8",
        body: configYaml,
      });
    }
    if (pathname.endsWith("/config")) return json(configPayload);
    if (pathname.endsWith("/proxy-url")) return json({ "proxy-url": "" });
    if (pathname.endsWith("/codex-oauth-admission")) {
      return json({ allowed_clients: [], available_allowed_clients: [] });
    }

    return json({
      items: [],
      files: [],
      points: [],
      logs: [],
      entries: [],
      data: [],
      results: [],
      source: [],
      auth_index: [],
      total: 0,
      config: {},
    });
  });
}
