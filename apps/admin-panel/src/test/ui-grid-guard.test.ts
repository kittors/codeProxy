import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  checkSource,
  collectGuardFiles,
  evaluateAllowlist,
  formatViolation,
  loadExportedIconNames,
  type AllowlistEntry,
  type GuardRuleId,
} from "./uiGridGuardRules";

const repoRoot = path.resolve(__dirname, "../../../..");
const exportedIcons = loadExportedIconNames(repoRoot);
const scannedFiles = collectGuardFiles(repoRoot);
const repoViolations = scannedFiles.flatMap((file) =>
  checkSource(file, fs.readFileSync(path.join(repoRoot, file), "utf8"), {
    iconNames: exportedIcons,
  }),
);

/**
 * 现有代码例外白名单（棘轮只许变短）：
 * - 每条必须指定精确文件路径、规则名、稳定片段特征与原因，禁止整目录或通配符；
 * - 任一条目不再命中（或重复次数减少），元测试会立即失败提醒删减；
 * - 新增代码不得往这里追加条目，应直接按 spec.md 修复。
 */
const UI_GRID_ALLOWLIST: readonly AllowlistEntry[] = [
  // --- 规则 1：图标尺寸（12 处，均为空状态、结果弹窗或失效路由大图标） ---
  { rule: "icon-size", file: "apps/admin-panel/src/app/AppRouter.tsx", match: "<Icon size={48}>", reason: "失效路由提示页顶部大图标" },
  { rule: "icon-size", file: "features/access-policy/components/ModelRoutesEditor.tsx", match: "<Route size={28}>", reason: "EmptyState 空状态插画图标" },
  { rule: "icon-size", file: "features/access-policy/components/ModelRulesEditor.tsx", match: "<Boxes size={28}>", reason: "EmptyState 空状态插画图标" },
  { rule: "icon-size", file: "features/portal-billing/CheckoutQrModal.tsx", match: "<CheckCircle2 size={44}>", reason: "支付成功结果弹窗大图标" },
  { rule: "icon-size", file: "features/portal-billing/CheckoutQrModal.tsx", match: "<XCircle size={40}>", reason: "支付失败/过期结果弹窗大图标" },
  { rule: "icon-size", file: "pages/api-key-lookup/components/ModelsTabContent.tsx", match: "<Store size={28}>", reason: "EmptyState 空状态插画图标" },
  { rule: "icon-size", file: "pages/api-key-lookup/components/PortalWordsTab.tsx", match: "<ShieldOff size={32}>", reason: "EmptyState 无权限空状态大图标" },
  { rule: "icon-size", file: "pages/billing/BillingPage.tsx", match: "<Wallet size={28}>", reason: "EmptyState 后端不支持提示大图标" },
  { rule: "icon-size", file: "pages/billing/PlansTab.tsx", match: "<Coins size={28}>", reason: "EmptyState 空状态插画图标" },
  { rule: "icon-size", file: "pages/content-moderation/components/word-rules/WordPoliciesTab.tsx", match: "<KeyRound size={32}>", reason: "EmptyState 空状态插画图标" },
  { rule: "icon-size", file: "pages/end-users/components/EndUserEditModal.tsx", match: "<ShieldCheck size={28}>", reason: "EmptyState 空状态插画图标" },
  { rule: "icon-size", file: "pages/model-plaza/ModelPlazaPage.tsx", match: "<Store size={28}>", reason: "EmptyState 空状态插画图标" },

  // --- 规则 4a：pages/ 中直接使用 h1/h2（9 处，均为独立/展示页或配置分组锚点） ---
  { rule: "page-heading", file: "pages/api-key-lookup/components/landing/LandingClosing.tsx", match: "<h2> <h2", reason: "对外展示型落地页收尾标题，非管理页 PageHeader" },
  { rule: "page-heading", file: "pages/api-key-lookup/components/landing/LandingHero.tsx", match: "<h1> <h1", reason: "对外展示型落地页首屏主标题，非管理页 PageHeader" },
  { rule: "page-heading", file: "pages/api-key-lookup/components/landing/LandingSectionHead.tsx", match: "<h2> <h2", reason: "对外展示型落地页分节标题，非管理页 PageHeader" },
  { rule: "page-heading", file: "pages/api-key-lookup/components/PortalLoginForm.tsx", match: "<h2> <h2", reason: "独立门户登录卡片标题，非管理页 PageHeader" },
  { rule: "page-heading", file: "pages/billing-pay/PublicPayPage.tsx", match: "<h1> <h1", reason: "对外独立支付页标题，非管理面板外壳页" },
  { rule: "page-heading", file: "pages/change-password/ChangePasswordPage.tsx", match: "<h1> <h1", reason: "独立改密流程页主标题，非管理面板外壳页" },
  { rule: "page-heading", file: "pages/config/visual/VisualConfigEditor.tsx", match: "<h2> <h2", reason: "可视化配置分组区块标题（aria-labelledby 锚点）" },
  { rule: "page-heading", file: "pages/login/LoginPage.tsx", match: "<h1> <h1", reason: "独立登录展示页左侧主标题" },
  { rule: "page-heading", file: "pages/login/LoginPage.tsx", match: "<h2> <h2", reason: "独立登录表单卡片标题" },

  // --- 规则 4b：手写 rounded-full + text-xs/text-2xs + px-* 胶囊样式（5 处，均为非徽标控件/浮层） ---
  { rule: "hand-rolled-badge", file: "features/access-policy/components/QuotaMatrixEditor.tsx", match: "flex h-8 w-full items-center justify-center rounded-full px-2 text-xs tabular-nums", reason: "额度矩阵可点击单元格控件，非徽标" },
  { rule: "hand-rolled-badge", file: "features/image-result-canvas/ImageResultCanvas.tsx", match: "absolute z-20 rounded-full px-2 py-1 text-xs font-semibold tabular-nums", reason: "画布角标浮层定位标签，非普通行内徽标" },
  { rule: "hand-rolled-badge", file: "features/oauth-login/components/BrowserMock.tsx", match: "rounded-full bg-sn-accent px-2 py-1 text-2xs font-medium text-sn-on-primary", reason: "演示浏览器中的模拟复制胶囊按钮，非徽标" },
  { rule: "hand-rolled-badge", file: "pages/auth-files/components/AuthFilesSelectionToolbar.tsx", match: "h-7 max-w-full min-w-0 items-center gap-1 overflow-x-auto rounded-full border border-sn-line bg-sn-raised px-1 text-xs", reason: "批量选择浮动胶囊工具条容器，非徽标" },
  { rule: "hand-rolled-badge", file: "pages/auth-files/components/GroupOverviewModal.tsx", match: "inline-flex h-7 items-center gap-1.5 rounded-full bg-sn-hover px-3 text-xs font-medium text-sn-label2", reason: "分组概览弹窗时间范围胶囊容器，非行内徽标" },
];

const evaluation = evaluateAllowlist(repoViolations, UI_GRID_ALLOWLIST);

function assertRuleClean(rule: GuardRuleId) {
  const unexpected = evaluation.unexpected.filter((item) => item.rule === rule);
  expect(
    unexpected.map(formatViolation).join("\n"),
    `发现未在白名单中的 ${rule} 违规：\n${unexpected.map(formatViolation).join("\n")}`,
  ).toBe("");
}

describe("UI 像素栅格与组件静态守卫", () => {
  test("扫描范围覆盖四个源码根目录并正确排除测试文件（不误排除 ChannelIdentityLabel）", () => {
    expect(scannedFiles.length).toBeGreaterThan(400);
    expect(scannedFiles.some((file) => file.startsWith("pages/"))).toBe(true);
    expect(scannedFiles.some((file) => file.startsWith("features/"))).toBe(true);
    expect(scannedFiles.some((file) => file.startsWith("apps/admin-panel/src/"))).toBe(true);
    expect(scannedFiles.some((file) => file.startsWith("packages/ui/src/"))).toBe(true);
    expect(scannedFiles).toContain("features/request-log-viewer/ChannelIdentityLabel.tsx");
    expect(
      scannedFiles.every(
        (file) =>
          !file.startsWith("pages/data-grid-lab/") &&
          !file.includes("/__tests__/") &&
          !file.endsWith(".test.tsx") &&
          !file.endsWith(".spec.tsx") &&
          !file.endsWith(".stories.tsx"),
      ),
    ).toBe(true);
  });

  test("元测试：白名单不包含通配符、空原因或过期条目（只许变短）", () => {
    expect(evaluation.invalid.join("\n")).toBe("");
    expect(evaluation.stale.join("\n")).toBe("");
  });

  test("规则 1（图标尺寸）：JSX 图标 size={N} 仅允许 12/14/16/20/24", () => {
    assertRuleClean("icon-size");
  });

  test("规则 2（禁止 1–3px 视觉微调）：禁止 *-px、1–3px/小数 px 与负 0.5 定位/边距/位移", () => {
    assertRuleClean("micro-nudge");
  });

  test("规则 3（结构间距刻度）：禁止 *-2.5、*-3.5 与非零任意 px 间距", () => {
    assertRuleClean("spacing-scale");
  });

  test("规则 4a（页头）：pages/ 下禁止手写 <h1>/<h2>，须使用 PageHeader", () => {
    assertRuleClean("page-heading");
  });

  test("规则 4b（徽标）：禁止手写 rounded-full + text-xs/text-2xs + px-* 胶囊样式", () => {
    assertRuleClean("hand-rolled-badge");
  });

  test("规则 5（金额格式）：pages/ 与 features/ 中禁止直接用 toFixed( 处理金额", () => {
    assertRuleClean("currency-to-fixed");
  });
});

describe("静态守卫规则自证（checkSource & evaluateAllowlist）", () => {
  const sampleIcons = new Set(["Store", "Wallet", "ShieldCheck"]);

  test("自证规则 1：检出非法图标 size（含别名导入）并放行合法尺寸与非图标控件", () => {
    const file = "pages/mock/IconSample.tsx";
    const source = [
      'import { Wallet as HeroWallet } from "@code-proxy/ui/icons";',
      'import { Icon } from "@code-proxy/ui";',
      'import { Button, Avatar } from "@code-proxy/ui";',
      "export function Demo() {",
      "  return (",
      "    <div>",
      "      <Store size={18} />",
      "      <Icon size={15} />",
      "      <HeroWallet size={28} />",
      "      <Store size={16} />",
      "      <Button size={32} />",
      "      <Avatar size={36} />",
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const hits = checkSource(file, source, { iconNames: sampleIcons });
    expect(hits).toHaveLength(3);
    expect(hits.map((h) => [h.rule, h.line, h.snippet])).toEqual([
      ["icon-size", 7, "<Store size={18}>"],
      ["icon-size", 8, "<Icon size={15}>"],
      ["icon-size", 9, "<HeroWallet size={28}>"],
    ]);
    const formatted = formatViolation(hits[0]);
    expect(formatted).toContain("pages/mock/IconSample.tsx:7");
    expect(formatted).toContain("12 / 14 / 16 / 20 / 24");
  });

  test("自证规则 2：检出静态微调类并跳过交互状态变体，精确计算多行行号且不误伤边框与尺寸", () => {
    const file = "features/mock/NudgeSample.tsx";
    const source = [
      "export function Demo({ active }: { active: boolean }) {",
      "  return (",
      "    <div",
      "      className={`",
      "        mt-px sm:mt-px",
      "        top-[1px] -translate-y-[0.5px] -mt-[2px] mt-[3px] hover:-translate-y-0.5 group-hover:-translate-y-0.5 group-hover/card:translate-y-px active:translate-x-[1px] focus:translate-y-px -mt-0.5",
      "        border-[1px] h-[1px] w-[1px] min-w-[1px] outline-offset-[1px]",
      '        ${active ? "mb-px" : ""}',
      "      `}",
      "    />",
      "  );",
      "}",
    ].join("\n");

    const hits = checkSource(file, source);
    expect(hits.map((h) => [h.rule, h.line, h.snippet])).toEqual([
      ["micro-nudge", 5, "mt-px"],
      ["micro-nudge", 5, "sm:mt-px"],
      ["micro-nudge", 6, "top-[1px]"],
      ["micro-nudge", 6, "-translate-y-[0.5px]"],
      ["micro-nudge", 6, "-mt-[2px]"],
      ["micro-nudge", 6, "mt-[3px]"],
      ["micro-nudge", 6, "-mt-0.5"],
      ["micro-nudge", 8, "mb-px"],
    ]);
    expect(formatViolation(hits[0])).toContain("features/mock/NudgeSample.tsx:5");
    expect(formatViolation(hits[0])).toContain("4 的倍数间距");
  });

  test("自证规则 3：检出 *-2.5、*-3.5 和任意 px 间距，放行 *-0.5、*-1.5、0px、safe-area、calc 和 var", () => {
    const file = "features/mock/SpacingSample.tsx";
    const source = [
      "export function Demo() {",
      "  return (",
      '    <div className="p-2.5 gap-3.5 -mt-2.5 -space-x-3.5 p-[10px] gap-[6px] sm:mt-[14px] px-[18px]">',
      '      <span className="p-0.5 gap-1.5 m-[0px] pb-[max(1.25rem,env(safe-area-inset-bottom))] p-[calc(1rem+4px)] gap-[var(--space-2)]" />',
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const hits = checkSource(file, source);
    expect(hits.map((h) => [h.rule, h.line, h.snippet])).toEqual([
      ["spacing-scale", 3, "p-2.5"],
      ["spacing-scale", 3, "gap-3.5"],
      ["spacing-scale", 3, "-mt-2.5"],
      ["spacing-scale", 3, "-space-x-3.5"],
      ["spacing-scale", 3, "p-[10px]"],
      ["spacing-scale", 3, "gap-[6px]"],
      ["spacing-scale", 3, "sm:mt-[14px]"],
      ["spacing-scale", 3, "px-[18px]"],
    ]);
    expect(formatViolation(hits[0])).toContain("features/mock/SpacingSample.tsx:3");
    expect(formatViolation(hits[0])).toContain("4 的倍数间距");
  });

  test("自证规则 4：检出 pages/ 中的 h1/h2 与手写胶囊徽标，并放行反馈原语、button 及 sn-btn", () => {
    const pageSource = [
      "export function DemoPage() {",
      "  return (",
      "    <div>",
      "      <h1>标题</h1>",
      "      <h2>副标题</h2>",
      "      <h3>小标题</h3>",
      '      <span className="inline-flex rounded-full px-2 text-xs">待迁移</span>',
      '      <span className={`rounded-full px-1.5 text-2xs`}>角标</span>',
      '      <button type="button" className="rounded-full px-3 text-xs">按钮</button>',
      '      <a className="sn-btn rounded-full px-3 text-xs">链接按钮</a>',
      '      <button type="button"><span className="rounded-full px-2 text-xs">内嵌徽标</span></button>',
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const pageHits = checkSource("pages/mock/DemoPage.tsx", pageSource);
    expect(pageHits.map((h) => [h.rule, h.line])).toEqual([
      ["page-heading", 4],
      ["page-heading", 5],
      ["hand-rolled-badge", 7],
      ["hand-rolled-badge", 8],
      ["hand-rolled-badge", 11],
    ]);
    expect(formatViolation(pageHits[0])).toContain("pages/mock/DemoPage.tsx:4");
    expect(formatViolation(pageHits[0])).toContain("<PageHeader>");
    expect(formatViolation(pageHits[2])).toContain("pages/mock/DemoPage.tsx:7");
    expect(formatViolation(pageHits[2])).toContain("StatusTag");

    const featureHits = checkSource("features/mock/Card.tsx", "export const C = () => <h2>Ok</h2>;");
    expect(featureHits).toEqual([]);

    for (const primitive of [
      "packages/ui/src/feedback/StatusTag.tsx",
      "packages/ui/src/feedback/Tag.tsx",
      "packages/ui/src/feedback/CountBadge.tsx",
    ]) {
      expect(
        checkSource(primitive, 'export const X = () => <span className="rounded-full px-2 text-xs" />;'),
      ).toEqual([]);
    }
  });

  test("自证规则 5：检出金额语境 toFixed(，放行 SVG 坐标与动画位移", () => {
    const file = "pages/billing/MockCost.tsx";
    const source = [
      "export function Demo({ cost, ratio, point }: { cost: number; ratio: number; point: { x: number; y: number } }) {",
      "  const usdLabel = `$${cost.toFixed(2)}`;",
      "  const feeText = feeValue(cost).toFixed(4);",
      "  const path = `M ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;",
      "  return <div data-ratio={ratio.toFixed(4)} data-path={path}>{usdLabel}{feeText}</div>;",
      "}",
      "function feeValue(v: number) { return v; }",
    ].join("\n");

    const hits = checkSource(file, source);
    expect(hits.map((h) => [h.rule, h.line])).toEqual([
      ["currency-to-fixed", 2],
      ["currency-to-fixed", 3],
    ]);
    expect(formatViolation(hits[0])).toContain("pages/billing/MockCost.tsx:2");
    expect(formatViolation(hits[0])).toContain("formatUsd");

    const sparkHits = checkSource(
      "pages/monitor/Spark.tsx",
      "export const path = (x: number, y: number) => `M ${x.toFixed(2)} ${y.toFixed(2)}`;",
    );
    expect(sparkHits).toEqual([]);
  });

  test("自证白名单棘轮：识别过期条目、计数下降、整目录通配与超额新增违规", () => {
    const hits = checkSource(
      "pages/mock/Allow.tsx",
      'export const Demo = () => <><Store size={28} /><Store size={28} /><Store size={28} /></>;',
      { iconNames: sampleIcons },
    );

    const result = evaluateAllowlist(hits, [
      { rule: "icon-size", file: "pages/mock/Allow.tsx", match: "<Store size={28}>", count: 2, reason: "测试用" },
      { rule: "icon-size", file: "pages/mock/Gone.tsx", match: "<Store size={28}>", reason: "已修复应提示删除" },
      { rule: "icon-size", file: "pages/mock/", match: "<Store size={28}>", reason: "禁止整目录" },
    ]);

    expect(result.unexpected).toHaveLength(1);
    expect(result.stale).toHaveLength(2);
    expect(result.stale[0]).toContain("pages/mock/Gone.tsx");
    expect(result.invalid).toHaveLength(1);
    expect(result.invalid[0]).toContain("禁止整目录或通配符白名单");
  });
});
