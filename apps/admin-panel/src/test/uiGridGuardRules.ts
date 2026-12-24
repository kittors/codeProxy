import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export type GuardRuleId =
  | "icon-size"
  | "micro-nudge"
  | "spacing-scale"
  | "page-heading"
  | "hand-rolled-badge"
  | "currency-to-fixed";

export interface GuardViolation {
  readonly rule: GuardRuleId;
  readonly file: string;
  readonly line: number;
  readonly snippet: string;
  readonly matchKey: string;
  readonly suggestion: string;
}

export interface AllowlistEntry {
  readonly rule: GuardRuleId;
  readonly file: string;
  readonly match: string;
  readonly count?: number;
  readonly reason: string;
}

export interface CheckSourceOptions {
  readonly iconNames?: ReadonlySet<string>;
}

export interface AllowlistEvaluation {
  readonly unexpected: readonly GuardViolation[];
  readonly stale: readonly string[];
  readonly invalid: readonly string[];
}

export const SCANNED_ROOTS = [
  "pages",
  "features",
  "apps/admin-panel/src",
  "packages/ui/src",
] as const;

const SKIP_DIRS = new Set(["node_modules", "dist", "coverage", "__tests__", ".turbo"]);
const ALLOWED_ICON_SIZES = new Set([12, 14, 16, 20, 24]);
const BADGE_PRIMITIVE_FILES = new Set([
  "packages/ui/src/feedback/StatusTag.tsx",
  "packages/ui/src/feedback/Tag.tsx",
  "packages/ui/src/feedback/CountBadge.tsx",
]);

const MICRO_NUDGE_PX =
  /^-?(?:m[trblxy]?|p[trblxy]?|top|right|bottom|left|inset(?:-[xy])?|translate-[xy]|start|end)-px$/;
const MICRO_NUDGE_ARB =
  /^-?(?:m[trblxy]?|p[trblxy]?|top|right|bottom|left|inset(?:-[xy])?|translate-[xy]|start|end)-\[(?:0?\.\d+|[12](?:\.\d+)?|3(?:\.0+)?)px\]$/;
const MICRO_NUDGE_NEG_HALF =
  /^-(?:m[trblxy]?|top|right|bottom|left|inset(?:-[xy])?|translate-[xy])-0\.5$/;

const SPACING_BAD_HALF =
  /^(?:-(?:m[trblxy]?|space-[xy])|(?:p[trblxy]?|m[trblxy]?|gap(?:-[xy])?|space-[xy]))-(?:2\.5|3\.5)$/;
const SPACING_ARB_PX =
  /^(?:-(?:m[trblxy]?|space-[xy])|(?:p[trblxy]?|m[trblxy]?|gap(?:-[xy])?|space-[xy]))-\[(-?\d*\.?\d+)px\]$/;

const IGNORED_STRING_ATTRS =
  /^(?:id|name|href|src|alt|title|placeholder|type|value|key|role|rel|target|htmlFor|viewBox|d|fill|stroke|data-.+|aria-.+)$/;

const CURRENCY_CONTEXT =
  /\$\$\{|>\s*\$\s*\{|["'`]\$\s*["'`]\s*\+|\$\d|totalCost|unitCost|price|cost|spend|amount|fee|balance|quota|yuan|currency|(?<![a-zA-Z])(?:usd|cny|cents?|pay|paid)(?![a-zA-Z])|¥|金额|费用|价格|余额|花费/i;

const ICON_MODULE_HINT = /(?:^|\/)icons(?:\/|$)|@code-proxy\/ui(?:\/icons)?$|satin-ui|lucide/;

function normalizePath(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function isInSubtree(filePath: string, dirs: readonly string[]): boolean {
  const normalized = normalizePath(filePath);
  return dirs.some(
    (dir) => normalized.startsWith(`${dir}/`) || normalized.includes(`/${dir}/`),
  );
}

function lineAt(sourceFile: ts.SourceFile, pos: number): number {
  return sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
}

const INTERACTION_VARIANT_PREFIX =
  /^(?:(?:group|peer)-)?(?:hover|active|focus|focus-visible|focus-within|visited|target)(?:\/[\w-]+)?$/;

function hasInteractionVariant(token: string): boolean {
  let bracketDepth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ":" && bracketDepth === 0) {
      const prefix = token.slice(start, i);
      if (INTERACTION_VARIANT_PREFIX.test(prefix)) return true;
      start = i + 1;
    }
  }
  return false;
}

function isInsideButtonElement(node: ts.Node, sourceFile: ts.SourceFile): boolean {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    if (ts.isJsxAttribute(cur)) {
      if (cur.name.getText(sourceFile) !== "className") return false;
      const opening = cur.parent?.parent;
      if (opening && (ts.isJsxOpeningElement(opening) || ts.isJsxSelfClosingElement(opening))) {
        return opening.tagName.getText(sourceFile) === "button";
      }
      return false;
    }
    if (
      ts.isJsxElement(cur) ||
      ts.isJsxOpeningElement(cur) ||
      ts.isJsxSelfClosingElement(cur) ||
      ts.isFunctionLike(cur) ||
      ts.isBlock(cur)
    ) {
      return false;
    }
    cur = cur.parent;
  }
  return false;
}

function stripTailwindPrefixes(token: string): string {
  let bracketDepth = 0;
  let lastColon = -1;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ":" && bracketDepth === 0) lastColon = i;
  }
  const withoutVariant = lastColon >= 0 ? token.slice(lastColon + 1) : token;
  return withoutVariant.startsWith("!") ? withoutVariant.slice(1) : withoutVariant;
}

function isIgnoredClassString(node: ts.Node, sourceFile: ts.SourceFile): boolean {
  const parent = node.parent;
  if (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isLiteralTypeNode(parent) ||
    ts.isExternalModuleReference(parent)
  ) {
    return true;
  }
  if (ts.isJsxAttribute(parent) && IGNORED_STRING_ATTRS.test(parent.name.getText(sourceFile))) {
    return true;
  }
  if (ts.isCallExpression(parent)) {
    const callee = parent.expression.getText(sourceFile);
    if (callee === "t" || callee === "i18n.t" || callee === "require") {
      return true;
    }
  }
  return false;
}

function collectLocalIconBindings(
  sourceFile: ts.SourceFile,
  iconNames: ReadonlySet<string>,
): { localIcons: Set<string>; nonIconImports: Set<string> } {
  const localIcons = new Set<string>();
  const nonIconImports = new Set<string>();

  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }
    const modulePath = statement.moduleSpecifier.text;
    const isIconModule = ICON_MODULE_HINT.test(modulePath);
    const clause = statement.importClause;
    if (!clause || clause.isTypeOnly) continue;

    if (clause.name) {
      if (isIconModule && iconNames.has(clause.name.text)) {
        localIcons.add(clause.name.text);
      } else {
        nonIconImports.add(clause.name.text);
      }
    }

    const named = clause.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;

    for (const specifier of named.elements) {
      if (specifier.isTypeOnly) continue;
      const imported = (specifier.propertyName ?? specifier.name).text;
      const local = specifier.name.text;
      const isDirectIcon =
        (isIconModule && (iconNames.has(imported) || imported === "Icon")) ||
        (/icons(?:\/|$)/.test(modulePath) && imported !== "type");
      if (isDirectIcon) {
        localIcons.add(local);
      } else {
        nonIconImports.add(local);
      }
    }
  }

  return { localIcons, nonIconImports };
}

function hasAdjacentCurrencyJsxText(node: ts.CallExpression): boolean {
  const expr = node.parent;
  if (!ts.isJsxExpression(expr) || !ts.isJsxElement(expr.parent)) return false;
  const children = expr.parent.children;
  const idx = children.indexOf(expr);
  if (idx <= 0) return false;
  const prev = children[idx - 1];
  return ts.isJsxText(prev) && /[$¥]\s*$/.test(prev.text);
}

function getCurrencyCheckContext(
  node: ts.CallExpression,
  sourceFile: ts.SourceFile,
): string {
  const parts = [node.getText(sourceFile)];
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    if (ts.isTemplateExpression(cur)) {
      parts.push(cur.getText(sourceFile));
      break;
    }
    if (ts.isVariableDeclaration(cur)) {
      parts.push(cur.name.getText(sourceFile));
      break;
    }
    if (ts.isPropertyAssignment(cur)) {
      parts.push(cur.name.getText(sourceFile));
      break;
    }
    if (ts.isJsxAttribute(cur)) {
      parts.push(cur.name.getText(sourceFile));
      break;
    }
    if (ts.isCallExpression(cur)) {
      parts.push(cur.expression.getText(sourceFile));
      break;
    }
    if (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      parts.push(cur.left.getText(sourceFile));
      break;
    }
    if (ts.isJsxExpression(cur) || ts.isReturnStatement(cur) || ts.isBlock(cur)) {
      break;
    }
    cur = cur.parent;
  }
  return parts.join("\n");
}

function isIconElement(
  tagName: string,
  iconNames: ReadonlySet<string>,
  bindings: { localIcons: Set<string>; nonIconImports: Set<string> },
): boolean {
  const simpleTag = tagName.split(".").pop() ?? tagName;
  if (bindings.localIcons.has(simpleTag)) return true;
  if (bindings.nonIconImports.has(simpleTag)) return false;
  if (simpleTag === "Icon" || iconNames.has(simpleTag)) return true;
  return simpleTag.endsWith("Icon");
}

function checkTokenClassRules(
  file: string,
  sourceFile: ts.SourceFile,
  segments: readonly { readonly text: string; readonly start: number }[],
  out: GuardViolation[],
  isButtonClass: boolean,
): void {
  const combinedTokens: string[] = [];

  for (const segment of segments) {
    for (const match of segment.text.matchAll(/\S+/g)) {
      const rawToken = match[0];
      const base = stripTailwindPrefixes(rawToken);
      const tokenStart = segment.start + (match.index ?? 0);
      const line = lineAt(sourceFile, tokenStart);
      combinedTokens.push(base);

      if (
        !hasInteractionVariant(rawToken) &&
        (MICRO_NUDGE_PX.test(base) ||
          MICRO_NUDGE_ARB.test(base) ||
          MICRO_NUDGE_NEG_HALF.test(base))
      ) {
        out.push({
          rule: "micro-nudge",
          file,
          line,
          snippet: rawToken,
          matchKey: rawToken,
          suggestion: "请移除 1–3px/小数 px/负 0.5 视觉微调类，改用对齐方式或 4 的倍数间距",
        });
      } else if (SPACING_BAD_HALF.test(base)) {
        out.push({
          rule: "spacing-scale",
          file,
          line,
          snippet: rawToken,
          matchKey: rawToken,
          suggestion: "请改用 4 的倍数间距刻度（避免 *-2.5 / *-3.5）",
        });
      } else {
        const arbMatch = SPACING_ARB_PX.exec(base);
        if (arbMatch && Number(arbMatch[1]) !== 0) {
          out.push({
            rule: "spacing-scale",
            file,
            line,
            snippet: rawToken,
            matchKey: rawToken,
            suggestion: "请改用 4 的倍数间距刻度（避免任意 px 间距）",
          });
        }
      }
    }
  }

  if (BADGE_PRIMITIVE_FILES.has(file) || isButtonClass || combinedTokens.includes("sn-btn")) return;
  const hasRoundedFull = combinedTokens.includes("rounded-full");
  const hasSmallText = combinedTokens.some((tok) => tok === "text-xs" || tok === "text-2xs");
  const hasPx = combinedTokens.some((tok) => /^px-(?:\d+(?:\.\d+)?|\[.+\])$/.test(tok));
  if (hasRoundedFull && hasSmallText && hasPx) {
    const normalized = segments
      .map((seg) => seg.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    const snippet = normalized.slice(0, 120);
    out.push({
      rule: "hand-rolled-badge",
      file,
      line: lineAt(sourceFile, segments[0]?.start ?? 0),
      snippet,
      matchKey: normalized,
      suggestion: "请改用 `StatusTag` / `Tag` / `CountBadge` 组件，不要手写胶囊徽标样式",
    });
  }
}

export function loadExportedIconNames(repoRoot: string): ReadonlySet<string> {
  const iconsPath = path.join(repoRoot, "packages/ui/src/icons.ts");
  const source = fs.readFileSync(iconsPath, "utf8");
  const sourceFile = ts.createSourceFile(
    "icons.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const names = new Set<string>();

  const visit = (node: ts.Node) => {
    const isExported =
      ts.canHaveModifiers(node) &&
      ts.getModifiers(node)?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword);
    if (isExported && ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) names.add(decl.name.text);
      }
    } else if (isExported && ts.isFunctionDeclaration(node) && node.name) {
      names.add(node.name.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause)
    ) {
      for (const el of node.exportClause.elements) names.add(el.name.text);
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return names;
}

export function collectGuardFiles(repoRoot: string): readonly string[] {
  const files: string[] = [];

  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const relDir = normalizePath(path.relative(repoRoot, fullPath));
        if (SKIP_DIRS.has(entry.name) || relDir === "pages/data-grid-lab") continue;
        walk(fullPath);
      } else if (
        entry.isFile() &&
        entry.name.endsWith(".tsx") &&
        !entry.name.endsWith(".test.tsx") &&
        !entry.name.endsWith(".spec.tsx") &&
        !entry.name.endsWith(".stories.tsx")
      ) {
        files.push(normalizePath(path.relative(repoRoot, fullPath)));
      }
    }
  };

  for (const root of SCANNED_ROOTS) walk(path.join(repoRoot, root));
  return files.sort((a, b) => a.localeCompare(b));
}

export function checkSource(
  filePath: string,
  content: string,
  options: CheckSourceOptions = {},
): readonly GuardViolation[] {
  const file = normalizePath(filePath);
  const iconNames = options.iconNames ?? new Set<string>();
  const sourceFile = ts.createSourceFile(
    file,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const lines = content.split("\n");
  const bindings = collectLocalIconBindings(sourceFile, iconNames);
  const isPageFile = isInSubtree(file, ["pages"]);
  const isMoneyScope = isInSubtree(file, ["pages", "features"]);
  const violations: GuardViolation[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sourceFile);

      if (isPageFile && (tagName === "h1" || tagName === "h2")) {
        const line = lineAt(sourceFile, node.getStart(sourceFile));
        const rawLine = (lines[line - 1] ?? "").trim();
        violations.push({
          rule: "page-heading",
          file,
          line,
          snippet: `<${tagName}> ${rawLine.slice(0, 80)}`,
          matchKey: `<${tagName}> ${rawLine}`,
          suggestion: "请改用 `<PageHeader>` 组件渲染页面级标题",
        });
      }

      if (isIconElement(tagName, iconNames, bindings)) {
        for (const attr of node.attributes.properties) {
          if (!ts.isJsxAttribute(attr) || attr.name.getText(sourceFile) !== "size") continue;
          const expr =
            attr.initializer && ts.isJsxExpression(attr.initializer)
              ? attr.initializer.expression
              : undefined;
          if (expr && ts.isNumericLiteral(expr)) {
            const size = Number(expr.text);
            if (!ALLOWED_ICON_SIZES.has(size)) {
              const snippet = `<${tagName} size={${size}}>`;
              violations.push({
                rule: "icon-size",
                file,
                line: lineAt(sourceFile, attr.getStart(sourceFile)),
                snippet,
                matchKey: snippet,
                suggestion: "请改用 12 / 14 / 16 / 20 / 24 尺寸",
              });
            }
          }
        }
      }
    }

    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      !isIgnoredClassString(node, sourceFile)
    ) {
      checkTokenClassRules(
        file,
        sourceFile,
        [{ text: node.text, start: node.getStart(sourceFile) + 1 }],
        violations,
        isInsideButtonElement(node, sourceFile),
      );
    } else if (ts.isTemplateExpression(node) && !isIgnoredClassString(node, sourceFile)) {
      const segments = [
        { text: node.head.text, start: node.head.getStart(sourceFile) + 1 },
        ...node.templateSpans.map((span) => ({
          text: span.literal.text,
          start: span.literal.getStart(sourceFile) + 1,
        })),
      ];
      checkTokenClassRules(file, sourceFile, segments, violations, isInsideButtonElement(node, sourceFile));
    }

    if (
      isMoneyScope &&
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "toFixed"
    ) {
      const line = lineAt(sourceFile, node.getStart(sourceFile));
      const context = getCurrencyCheckContext(node, sourceFile);
      if (CURRENCY_CONTEXT.test(context) || hasAdjacentCurrencyJsxText(node)) {
        const snippet = (lines[line - 1] ?? node.getText(sourceFile)).trim();
        violations.push({
          rule: "currency-to-fixed",
          file,
          line,
          snippet: snippet.slice(0, 120),
          matchKey: snippet,
          suggestion:
            "请改用 packages/domain/src/usage/formatters.ts 中的 `formatUsd` / `formatCompactUsd` / `formatCnyCents`",
        });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return violations;
}

export function evaluateAllowlist(
  violations: readonly GuardViolation[],
  allowlist: readonly AllowlistEntry[],
): AllowlistEvaluation {
  const invalid: string[] = [];
  const stale: string[] = [];
  const consumed = new Set<number>();

  for (const entry of allowlist) {
    if (!entry.file || entry.file.includes("*") || entry.file.includes("?") || entry.file.endsWith("/")) {
      invalid.push(`禁止整目录或通配符白名单: ${entry.rule} ${entry.file}`);
    }
    if (!entry.reason.trim()) {
      invalid.push(`白名单缺少原因说明: ${entry.rule} ${entry.file} (${entry.match})`);
    }
    if (!entry.match.trim()) {
      invalid.push(`白名单缺少匹配特征: ${entry.rule} ${entry.file}`);
    }
  }

  for (const entry of allowlist) {
    const expectedCount = entry.count ?? 1;
    const matchedIndices: number[] = [];
    for (let i = 0; i < violations.length; i += 1) {
      if (consumed.has(i)) continue;
      const violation = violations[i];
      if (
        violation.rule === entry.rule &&
        violation.file === normalizePath(entry.file) &&
        violation.matchKey.includes(entry.match)
      ) {
        matchedIndices.push(i);
        if (matchedIndices.length === expectedCount) break;
      }
    }
    for (const index of matchedIndices) consumed.add(index);
    if (matchedIndices.length < expectedCount) {
      stale.push(
        `${entry.file} [${entry.rule}] match=\`${entry.match}\` 期望 ${expectedCount} 处，实际仅命中 ${matchedIndices.length} 处；请删减或移除过期白名单`,
      );
    }
  }

  const unexpected = violations.filter((_, index) => !consumed.has(index));
  return { unexpected, stale, invalid };
}

export function formatViolation(violation: GuardViolation): string {
  return `${violation.file}:${violation.line} [${violation.rule}] 命中 \`${violation.snippet}\` — ${violation.suggestion}`;
}
