# codeProxy Bundle Baseline

更新时间：2026-12-30 16:00 +0800（本次只更新 `index`；2026-12-28 更新 `index` 与 `index.css`；其余为 2026-12-05 锁定按需树摇 `echarts/core`、移除 `echarts-for-react` / `zustand` / `charts.css` 与弹窗懒加载后的全量产物基线，并修复 `scripts/bundle-diff.mjs` 短前缀吞并 `vendor-satin-markdown` 的匹配缺陷；`vendor-echarts` 净降 `-176.00 kB gzip`、`index` 净降 `-8.01 kB gzip`、`index.css` 净降 `-2.27 kB gzip`）

## 当前构建命令

```bash
cd /Users/kittors/Developer/opensource/CliProxy/codeProxy
bun run build
```

## 当前关键产物

| Chunk                   |      Size |      Gzip | 备注                                                                        |
| ----------------------- | --------: | --------: | --------------------------------------------------------------------------- |
| `vendor-echarts`        | 585.36 kB | 199.96 kB | 迁移至按需引入 `echarts/core` 并移除 `echarts-for-react`（较 375.96 kB gzip 净降 -176.00 kB / -46.8%） |
| `vendor-satin`          | 127.36 kB |  43.99 kB | Satin UI 核心引擎（含 `NumberFlow` 单字符静止态基线修复与微动效三档收敛） |
| `vendor-satin-markdown` |  35.88 kB |  14.56 kB | 按需懒加载的零依赖 Satin Markdown 渲染器（已修复 `bundle-diff.mjs` 前缀吞并并强化 CSS 注释/iframe 沙箱） |
| `index`                 | 371.57 kB | 118.90 kB | 主入口脚本（12-30：较 12-28 增 5.14 kB gzip，约 4.9 kB 是其间各 PR（公告、额度、倍率、门户设置）攒下的路由登记、接口定义和共用弹窗行为，0.25 kB 是使用教程的路由、接口和菜单图标，教程正文和图片都按需加载；12-28：较 12-25 增 5.51 kB gzip，来自各页共用的筛选条 `FilterBar`、空状态线条插画、与真实布局同形的骨架屏和 `SectionHeader`，它们被多数页面引用，放进入口比每页各带一份小；12-25：较 12-05 的 101.98 kB gzip 增 6.27 kB，其中约 3.9 kB 是此前各 PR 的累积；约 2.4 kB 来自整页加载图案与首屏预加载，它们必须随入口到达才能避免登录后白屏） |
| `index.css`             | 756.68 kB | 137.06 kB | 入口样式表（12-28：较 12-25 增 4.55 kB gzip，来自同一批共用组件的样式；移除未使用的 `charts.css` 与重复 `media.css` 引入，较 134.78 kB gzip 净降 -2.27 kB） |
| `ConfigPage`            | 142.29 kB |  42.62 kB | 系统配置页（已拆出 `useGroupDraftEditor` 与 `GroupEditorModal`）；低于 `< 80 kB gzip` 页面预算 |
| `AuthFilesPage`         | 266.86 kB |  78.08 kB | AI 账号页（已降至 756 行移出超长文件基线，低频弹窗按需懒加载）；距 `< 80 kB gzip` 页面预算余 1.92 kB |
| `ProvidersPage`         | 126.60 kB |  34.06 kB | AI 供应商页（统一共享 `<VendorIcon>` 与 1440px 11 标签紧凑排版）；低于 `< 80 kB gzip` 页面预算 |
| `MonitorPage`           |  87.48 kB |  26.57 kB | 监控中心（接入共享 `useLiveNow` 倒计时桶）；低于 `< 80 kB gzip` 页面预算 |
| `LogsPage`              |  19.72 kB |   6.39 kB | 已拆为 live logs / error logs / helpers                                     |
| `EChartRenderer`        |   4.41 kB |   1.76 kB | 图表实际渲染器按需加载（直连 `echarts/core` 注册当前使用图表/组件子集）       |
| `rendering-markdown`    |   0.31 kB |   0.23 kB | 按交互加载的 Markdown 入口，重依赖走轻量 `vendor-satin-markdown`              |

## 目标预算

- 单页面业务 chunk：优先控制在 `< 80 kB gzip`
- 重依赖 vendor：必须按场景拆分
- `index` 主入口：持续往下压，避免承载低频模块

## 页面级预算跟踪

| 页面/模块         |                  当前体积 | 预算状态       | 最近治理结果                                                                                                    |
| ----------------- | ------------------------: | -------------- | --------------------------------------------------------------------------------------------------------------- |
| `AuthFilesPage`   | 266.86 kB / 78.08 kB gzip | 通过（余量偏紧） | 2026-12-05 已拆出 `AuthFilesModals` / `AuthFilesToolbar` / `AuthFileCard` 并移出 >800 行基线；距 `< 80 kB gzip` 仅余 1.92 kB，后续新增代码需优先拆懒加载 |
| `ConfigPage`      | 142.29 kB / 42.62 kB gzip | 通过且低于预算 | 已拆出 `useGroupDraftEditor` / `GroupEditorModal` / runtime panel / visual payload editors |
| `ProvidersPage`   | 126.60 kB / 34.06 kB gzip | 通过且低于预算 | 已统一共享 `<VendorIcon>`，1440px 下 11 个供应商标签完整展示无裁切 |
| `MonitorPage`     |  87.48 kB / 26.57 kB gzip | 通过且低于预算 | 共享 `useLiveNow` 倒计时桶，三十多条迷你趋势保持纯 SVG |

## 下一步

- `AuthFilesPage` 距 80 kB gzip 仅余 1.92 kB，后续优先将 `AuthFileDetailModal` 或重量编辑器进一步懒加载拆分
- `ConfigPage` 与 CodeMirror 场景继续按交互拆分，避免低频编辑器进入常用路径
- 剩余 6 个 >800 行基线文件（`ProvidersPageContent`、`useAuthFilesDetailEditors`、`useAuthFilesStatusState`、`ApiKeyLookupPage`、`ModelsPage`、`ApiKeysPage`）按需继续拆解
- `index` 在保留 chunk 恢复逻辑的前提下，继续把低频 shell 能力外移
