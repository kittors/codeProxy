<p align="center">
  <img src="docs/images/logo.svg" width="96" height="96" alt="CliRelay logo" />
</p>

<h1 align="center">codeProxy · CliRelay Control Panel</h1>

<p align="center">
  <strong>The web console for <a href="https://github.com/kittors/CliRelay">CliRelay</a>. Watch traffic, manage AI accounts and keys, and run a multi-tenant AI gateway from the browser.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19.2-61DAFB?style=for-the-badge&logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/Vite-7.3-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Bun-1.2+-FBF0DF?style=for-the-badge&logo=bun&logoColor=black" alt="Bun" />
</p>

<p align="center">
  <a href="https://github.com/kittors/codeProxy/releases"><img src="https://img.shields.io/github/v/release/kittors/codeProxy?style=flat-square&color=8b5cf6" alt="Release" /></a>
  <a href="https://github.com/kittors/codeProxy/stargazers"><img src="https://img.shields.io/github/stars/kittors/codeProxy?style=flat-square&color=f5a623" alt="Stars" /></a>
  <a href="https://github.com/kittors/codeProxy/issues"><img src="https://img.shields.io/github/issues/kittors/codeProxy?style=flat-square&color=e74c3c" alt="Issues" /></a>
</p>

<p align="center">
  <img src="docs/images/monitor-center.png" width="100%" alt="Monitor center with the health score, live traffic and the requests in flight" />
</p>

---

## Contents

- [What it is](#what-it-is)
- [Highlights](#highlights)
- [User portal](#user-portal)
- [Screenshots](#screenshots)
- [How the panel reaches your server](#how-the-panel-reaches-your-server)
- [Develop locally](#develop-locally)
- [Quality gates](#quality-gates)
- [Project structure](#project-structure)
- [Internationalization](#internationalization)
- [Tech stack](#tech-stack)
- [Talking to CliRelay](#talking-to-clirelay)
- [Contributing](#contributing)
- [License](#license)

## What it is

codeProxy is the official management panel for **[CliRelay](https://github.com/kittors/CliRelay)**, a self-hosted gateway that puts AI coding subscriptions (Claude, Codex, Gemini CLI, Antigravity, Grok, Qwen, Kimi…) and provider API keys behind one OpenAI / Anthropic / Gemini-compatible endpoint.

The panel is a single-page React application. CliRelay serves it at **`/manage`** and keeps it up to date on its own, so most people never build it: install CliRelay, open `http://your-host:8317/manage`, and sign in. This repository is for changing the panel itself.

One bundle holds three entrances:

| Page | Address | Who it is for | Sign-in |
| :-- | :-- | :-- | :-- |
| **Management panel** | `/manage` | Administrators and operators | Admin account |
| **User portal** | `/manage/portal` | People who use the gateway | Portal user (username and password) |
| **Key usage** | `/manage/key` | Anyone holding an API key | None, the key is enough |

## Highlights

| | |
| :-- | :-- |
| 📈 **Monitor center** | A health score that explains each check, per-minute live traffic, the requests in flight and the stage each one is in, P50–P99 latency and time to first token, failure analysis, rankings, a portal user → model → channel traffic flow and an activity heatmap. |
| 🔋 **Quota usage** | How much of its quota each AI account used in every reset period, drawn as a curve from reset to reset, and how much it used per day in share, cost, requests and tokens. Pick an account or a day to see which users it went to. |
| 🖥️ **Server nodes** | One card per node and one for the shared PostgreSQL: CPU with the hypervisor's steal shown apart, memory, disks, quota and throttling, egress, replication and WAL. Whatever is off colours its card and is named in the badge; the details open in a side drawer. |
| 🔔 **Alerts** | Webhook, Feishu and Telegram messages when an account is close to its quota or keeps failing, a key nears its spending limit, an egress proxy trips, or unused quota is about to reset. |
| 🔑 **Guided account setup** | One "Add AI account" dialog for browser sign-in, device codes and credential import, with the real steps of each provider and checks before anything is sent. Held credentials can be pasted in bulk; providers can be exported and imported as JSON. |
| 💳 **Keys, quotas and spend** | Portal users that own several client keys, reusable quota templates, limits on cost, requests and tokens per 5 hours, day, week, month or in total, per-model rules, billing rates per template, user, key or model, rate limits, plans and top-ups. The editors show what each part is set to before you open it. |
| 📣 **Portal settings and announcements** | One switch per portal feature, next to a picture of what people will see, for everybody, one template, one user or one key. Announcements go out now or on schedule, to everybody or to the users and keys you pick. |
| 🧭 **Models and routing** | A model plaza and catalog with capabilities and pricing, virtual models that fall back from one real model to the next, channel groups with scheduling and pool capacity, a simulator that shows where a request would go, and a shared outbound proxy pool. Prices follow OpenRouter every 30 minutes, with a list of what changed; prices you set by hand stay. |
| 🛡️ **What leaves the gateway** | Privacy masking swaps keys, tokens, passwords and personal data for placeholders before a request goes out and puts them back in the reply. Sensitive-word rules apply in order: platform, tenant, key, portal user. |
| 🏛️ **Multi-tenant governance** | Tenants with sign-in details to hand over, administrators you can rename or give a new password, roles with `resource.action` permissions, per-tenant menus, IP access rules and an audit trail. |
| 🧩 **Forms that explain themselves** | Consequences spelled out before destructive actions, inline validation, and a config editor that switches between grouped forms and YAML. |
| 🎨 **Yours to adjust** | Light and dark themes, a colourful or a quiet look, accent colour, corner radius, interface and text size. Quick jump with ⌘K / Ctrl+K, a sidebar that folds with ⌘B / Ctrl+B, layouts down to phones, and English, Simplified Chinese and Russian. |

## User portal

The portal answers three questions for the people who use the gateway: how much is left, where it went, and whether a failure is theirs or the service's.

<p align="center">
  <img src="docs/images/portal-home.png" width="100%" alt="User portal home: remaining quota shown as a water tank next to the service status board" />
</p>

- **What is left comes first.** The tank shows the remaining quota of each window, when it resets, and whether it lasts at the current pace. Below it: what was used today, how many requests are left and how much money is left.
- **Is it me or the service?** An optional board shows whether each upstream works now, how the last 24 hours went, how busy the service is and what the account pools have left. It names no account and no channel.
- **Did Codex refill early?** A card says when the account pool last got its quota back ahead of schedule and when the next refill is due.
- **How the pool refills.** Turn on **Daily use and return of the pools** and users see, per upstream vendor, how much of the weekly quota went each day, when it was reset, and what comes back over the next seven days. Shares only, never account names or totals.
- **Every request has a receipt.** Tokens, cache, time to first token, speed, cost and each retry, in one place.
- **My keys.** Create, rename, limit, rotate and disable keys; each shows what it spent today and in total. Got many? **Stack** hangs them on one ring: flick, swipe or use the arrow keys to leaf through. Several keys can share a template of limits and change with it.
- **Your announcements** sit at the top of the page, important ones first. Got it folds them away.
- **You decide what is shown.** Today's usage, requests left, the balance, the cost of each request, key limits, key templates, billing, privacy masking, quota resets and the status board each have a switch, down to a single user or key; sensitive words are granted per user.
- **At home on a phone.** The page keeps itself up to date and refreshes when you pull down. The top bar is just your avatar and name; tap it for a side sheet with other accounts, language, theme and sign-out.

| Requests | My keys |
| :-- | :-- |
| <img src="docs/images/portal-requests.png" width="100%" alt="Portal request list with an opened receipt and its retry steps" /> | <img src="docs/images/portal-keys.png" width="100%" alt="Portal keys as key tags, each with its own security print, limits and spend" /> |

| Key usage, no sign-in | On a phone |
| :-- | :-- |
| <img src="docs/images/api-key-usage.png" width="100%" alt="Key usage page for one API key" /> | <img src="docs/images/portal-mobile.png" width="100%" alt="The portal on three phones: pulling down to refresh, the request list, and the side sheet with accounts, language and theme" /> |

**To open it for your users:** create somebody under **Portal Users** in the management panel, then share the portal address, username and password. They are asked to choose their own password on the first sign-in. The status board is off until you turn it on under **Portal Settings**.

## Screenshots

These show the current panel with made-up sample data; no real account, key or address appears in them. The [CliRelay README](https://github.com/kittors/CliRelay#a-tour-of-the-control-panel) has a page-by-page tour with more screens.

| Monitor center: rankings, traffic flow, active hours | Dark theme |
| :-- | :-- |
| <img src="docs/images/monitor-center-flow.png" width="100%" alt="Model ranking, traffic flow from portal users to channels, and active hours" /> | <img src="docs/images/monitor-center-dark.png" width="100%" alt="Monitor center in the dark theme" /> |

| Quota usage by reset period | Quota usage by day |
| :-- | :-- |
| <img src="docs/images/usage-board.png" width="100%" alt="Each AI account with its reset periods as usage curves" /> | <img src="docs/images/usage-board-daily.png" width="100%" alt="Daily quota share per account as a heatmap, next to the users behind it" /> |

| Dashboard | Server nodes |
| :-- | :-- |
| <img src="docs/images/dashboard.png" width="100%" alt="Dashboard with KPI cards and a live system monitor" /> | <img src="docs/images/server-nodes.png" width="100%" alt="Two server nodes and the database, each on one card" /> |

| Request logs | Alerts |
| :-- | :-- |
| <img src="docs/images/request-logs.png" width="100%" alt="Request log table with client, tokens, cache, latency and cost" /> | <img src="docs/images/alerts.png" width="100%" alt="Alert rules for egress, quota, failures and spending" /> |

| Add an AI account | Import held credentials in bulk |
| :-- | :-- |
| <img src="docs/images/add-ai-account.png" width="100%" alt="Add AI account dialog grouped by sign-in method" /> | <img src="docs/images/credential-import.png" width="100%" alt="Refresh token import with risk notice and bulk paste" /> |

| AI accounts | AI providers |
| :-- | :-- |
| <img src="docs/images/ai-accounts.png" width="100%" alt="AI account cards with plan badges and quota windows" /> | <img src="docs/images/ai-providers.png" width="100%" alt="Provider key cards grouped by upstream type" /> |

| Portal users | Privacy masking |
| :-- | :-- |
| <img src="docs/images/portal-accounts.png" width="100%" alt="Portal users with keys, quotas and spend" /> | <img src="docs/images/privacy-masking.png" width="100%" alt="Masked values flowing from clients to channels, with a list of recent requests" /> |

| Model plaza | Channel groups |
| :-- | :-- |
| <img src="docs/images/model-plaza.png" width="100%" alt="Model plaza with capabilities and pricing" /> | <img src="docs/images/channel-groups.png" width="100%" alt="Channel groups with pool capacity, health and scheduling" /> |

| Config | Sign-in |
| :-- | :-- |
| <img src="docs/images/config-visual-editor.png" width="100%" alt="Config page with group tabs and the low-resource profile" /> | <img src="docs/images/login.png" width="100%" alt="Sign-in page" /> |

## How the panel reaches your server

```mermaid
flowchart LR
    pr["Pull request → dev"] --> rel["Tag vX.Y.Z on main"]
    rel --> zip["GitHub release<br/>panel-dist.zip"]
    zip -- "checked every ~3 h" --> relay["CliRelay<br/>internal/managementasset"]
    relay --> manage["/manage in your browser"]
```

- A tagged release builds the panel and attaches **`panel-dist.zip`**: `manage.html` plus `assets/`, and nothing else. Files the page needs at run time, icons included, must end up under `assets/`.
- CliRelay checks the latest release of the configured repository (`remote-management.panel-github-repository`, default `kittors/codeProxy`) about every three hours, downloads it and serves it at `/manage`. You can also point CliRelay at a local build directory.
- **A panel release reaches every self-hosted backend, including older ones.** Features that need a newer backend detect it and degrade instead of failing. The monitor center falls back to a daily view built from `/usage/chart-data`, credential import asks for a backend update, and the server nodes only appear where `GET /config` declares `node-metrics`. Keep that rule for new features: if the panel depends on a new backend field, have the backend advertise it and hide the feature until it does.

## Develop locally

Prerequisites: [Bun](https://bun.sh/) 1.2+ and a CliRelay backend on `http://localhost:8317` (the dev server proxies `/v0`, `/v1` and `/v1beta` to it).

```bash
git clone https://github.com/kittors/codeProxy.git
cd codeProxy
bun install
bun run dev        # http://localhost:5173/manage/
```

The dev server uses hash routes, so the portal is at `http://localhost:5173/manage/#/portal` and the key page at `#/key`. A production build uses real paths under `/manage` ([`apps/admin-panel/src/manage-entry.tsx`](apps/admin-panel/src/manage-entry.tsx)). The two pages live in [`pages/api-key-lookup`](pages/api-key-lookup) and [`pages/api-key-usage`](pages/api-key-usage) and share [`features/portal-desk`](features/portal-desk).

```bash
bun run build      # type-check (tsc --noEmit) and build into dist/
bun run preview    # serve the production build
```

> [!TIP]
> For layout and interaction work you do not need a real backend or a real sign-in. The Playwright specs in `e2e/` show the pattern: seed the auth state in `localStorage` with `page.addInitScript()` and answer `/v0/management/**` with `page.route()`. Session tokens in mocks must start with `cps_`, as real ones do.

## Quality gates

Pull requests into `dev` run the same script as CI:

```bash
./scripts/ci-pr.sh
```

| Step | Command | What it guards |
| :-- | :-- | :-- |
| Lint | `bun run lint` | oxlint rules across the monorepo |
| Design scale | `bun run design:check` | Font sizes and corner radii stay on the global scale, and every light-only colour has a dark counterpart ([design system](docs/design-system.md)) |
| Import boundaries | `bun run boundary:imports` | Packages only import what their layer allows |
| File size ratchet | `bun run size:check` | New files stay under 800 lines; files over it may only shrink |
| Surface usage | `bun run surface:check` | Cards and surfaces come from the shared primitives |
| Dependency audit | `bun run audit:deps` | No unwaived high or critical advisories |
| Unit tests | `bun run test:ci` | Full Vitest suite, run serially |
| Build | `bun run build` | Type-check and production build |
| Bundle diff | `bun run bundle:diff` | Gzip size of tracked chunks against `docs/internal-review/bundle-baseline.md` |
| Critical e2e | Playwright `@critical` | Sign-in and multi-tenant flows (`SKIP_E2E_CRITICAL=1` skips it locally) |

`bun run check` runs every step except the unit and e2e tests.

## Project structure

```text
apps/admin-panel/   Vite application: shell, router, guards, layout, bootstrap, global styles
pages/              One folder per route, with page-private components, hooks and tests
features/           Workflows shared by several pages (portal desk, OAuth sign-in, log viewer, routing editor…)
packages/
├── api-client/     Management API client, typed endpoints and DTOs
├── assets/         Vendor icons and shared static assets
├── domain/         Pure business logic: formatters, pricing, quota and identity rules
├── i18n/           i18next setup and the en / zh-CN / ru locales
├── test-utils/     Shared test helpers
└── ui/             Design system: primitives, overlays, tables, charts, appearance settings
vendor/satin-ui/    The Satin component library, vendored
e2e/                Playwright specs with mocked management APIs
scripts/            Repository gates (size, boundaries, design tokens, audit, bundle diff)
tooling/            Vite plugins
```

## Internationalization

- Locales live in `packages/i18n/src/locales/{en,zh-CN,ru}.json`. Chinese browsers start in Chinese and others in English; the header switches between all three, and the choice is remembered.
- Missing keys fall back to English, then Chinese (`fallbackLng: ["en", "zh-CN"]`), so a new feature can ship in `en` and `zh-CN` first.
- Russian is complete. `ru-translation-coverage.test.ts` fails if a value is copied from English instead of being translated; names and identifiers that read the same in Russian are listed in its allowlist with a reason.
- Plurals use i18next suffixes. Russian needs `_one`, `_few`, `_many` and `_other`; a key called with `count` that has no plural variants must be worded so it reads right for any number («Выбрано: {{count}}»).

## Tech stack

| Area | Technology |
| :-- | :-- |
| Framework | React 19.2, TypeScript 5.9 |
| Build | Vite 7.3, Bun workspaces |
| Components | [Satin](https://github.com/kittors/Satin), wrapped by the shared `@code-proxy/ui` primitives |
| Styling | Tailwind CSS 4.1 with design tokens |
| Routing | React Router 7 |
| Data | Typed management API client over `fetch`, WebSocket system stats |
| Charts and long lists | Apache ECharts 6, TanStack Virtual |
| i18n | i18next 26, react-i18next 16 |
| Quality | Vitest 4, Testing Library, Playwright 1.58, oxlint, oxfmt |

## Talking to CliRelay

The panel uses CliRelay's management API under `{apiBase}/v0/management` (the base is normalised automatically), plus `/v0/auth` for sessions and `/v0/portal` for the end-user portal. The main groups:

| Area | Endpoints |
| :-- | :-- |
| Session and identity | `/v0/auth/*`, `/tenants`, `/users`, `/roles`, `/menus`, `/audit-logs` |
| Monitoring | `/usage/monitor/overview`, `/usage/monitor/realtime`, `/usage/monitor/in-flight`, `/usage/chart-data`, `/usage/logs`, `/system-stats/ws`, `/cluster`, `/alerts/*` |
| AI accounts and providers | `/auth-files`, `/*-auth-url`, `/oauth-import/*`, `/*-api-key`, `/openai-compatibility` |
| Keys, quotas and billing | `/end-users`, `/api-key-entries`, `/api-key-permission-profiles`, `/portal-access`, `/announcements`, `/billing/*`, `/service-status` |
| Content and access | `/content-moderation/*`, `/privacy-masking/*`, `/loop-guard`, `/ip-access/*` |
| Models and routing | `/model-configs`, `/routing-config`, `/routing-simulation`, `/channel-groups`, `/proxy-pool` |
| Configuration and system | `/config`, `/config.yaml`, `/update/*`, `/logs` |

The routes are registered in CliRelay's [`internal/api/routes`](https://github.com/kittors/CliRelay/tree/dev/internal/api/routes). The ones it inherited from CLIProxyAPI are described in the [upstream management API reference](https://help.router-for.me/management/api).

## Contributing

1. Branch from the latest `dev` (`git switch -c feat/your-change origin/dev`).
2. Keep changes inside the layer they belong to (`pages/` → `features/` → `packages/`) and add or update tests next to the code.
3. Run `./scripts/ci-pr.sh` (or the steps above) and open a pull request against `dev`.

Related: [CliRelay](https://github.com/kittors/CliRelay) (the Go backend).

## License

No license file has been published for this repository yet. CliRelay, which serves this panel, is released under the [MIT License](https://github.com/kittors/CliRelay/blob/main/LICENSE).
