/**
 * 教程正文是 Markdown，外加四样写在单独几行里的东西：
 *
 *   ## 标题                         开始一个新步骤
 *   ::: tabs / == macOS / :::       同一步在不同系统上的做法，读的人自己切
 *   ::: links / - [名字](地址) 说明 / :::   一排能点的入口，多用来放下载
 *   {{import:magpie}}               一键把地址和 Key 加进 magpie 的按钮
 *
 * 顶格的代码块和单独一行的图片也单独认出来：代码要能带着读者自己的 Key 复制，图片要带说明。其余的
 * 原样交给 Markdown 渲染。
 */
export type TutorialBlock =
  | { type: "text"; text: string }
  | { type: "code"; lang: string; title: string; code: string }
  | { type: "image"; src: string; alt: string }
  | { type: "links"; items: { label: string; href: string; note: string }[] }
  | { type: "tabs"; tabs: { label: string; blocks: TutorialBlock[] }[] }
  | { type: "import"; app: "magpie" };

export interface TutorialStep {
  /** 第一个标题之前的那段没有标题。 */
  title: string;
  blocks: TutorialBlock[];
}

const FENCE = /^(`{3,}|~{3,})\s*([\w+#.-]*)\s*(.*)$/;
const IMAGE = /^!\[([^\]]*)\]\(\s*(\S+?)\s*\)$/;
const LINK = /^[-*]\s+\[([^\]]+)\]\(\s*(\S+?)\s*\)\s*(.*)$/;
const OPEN = /^:::\s*(tabs|links)\s*$/;
const CLOSE = /^:::\s*$/;
const TAB = /^==\s+(.+?)\s*$/;
const IMPORT = /^\{\{\s*import:(magpie)\s*\}\}$/;
const HEADING = /^##\s+(.+?)\s*#*$/;

/** 从 at 那一行的围栏起，返回结束那一行的下标；没写结束就到最后。 */
function fenceEnd(lines: readonly string[], at: number): number {
  const mark = FENCE.exec(lines[at])?.[1] ?? "```";
  for (let index = at + 1; index < lines.length; index += 1) {
    const line = lines[index].trimEnd();
    if (line.startsWith(mark) && line.replaceAll(mark[0], "") === "") return index;
  }
  return lines.length;
}

/** `::: tabs` 到和它配对的 `:::`：标签页里还能再放一组入口，代码块里的 `:::` 不算。 */
function groupEnd(lines: readonly string[], at: number): number {
  let depth = 1;
  for (let index = at + 1; index < lines.length; index += 1) {
    if (FENCE.test(lines[index])) index = fenceEnd(lines, index);
    else if (OPEN.test(lines[index])) depth += 1;
    else if (CLOSE.test(lines[index]) && --depth === 0) return index;
  }
  return lines.length;
}

function readTabs(lines: readonly string[]) {
  const tabs: { label: string; lines: string[] }[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (OPEN.test(lines[index])) {
      const end = groupEnd(lines, index);
      tabs.at(-1)?.lines.push(...lines.slice(index, end + 1));
      index = end;
      continue;
    }
    const label = TAB.exec(lines[index])?.[1];
    if (label) {
      tabs.push({ label, lines: [] });
      continue;
    }
    const end = FENCE.test(lines[index]) ? fenceEnd(lines, index) : index;
    tabs.at(-1)?.lines.push(...lines.slice(index, end + 1));
    index = end;
  }
  return tabs.map((tab) => ({ label: tab.label, blocks: readBlocks(tab.lines) }));
}

function readBlocks(lines: readonly string[]): TutorialBlock[] {
  const blocks: TutorialBlock[] = [];
  let text: string[] = [];
  const flush = () => {
    const joined = text.join("\n").trim();
    if (joined) blocks.push({ type: "text", text: joined });
    text = [];
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = FENCE.exec(line);
    if (fence) {
      const end = fenceEnd(lines, index);
      flush();
      blocks.push({
        type: "code",
        lang: fence[2].toLowerCase(),
        title: fence[3].trim(),
        code: lines.slice(index + 1, end).join("\n"),
      });
      index = end;
      continue;
    }
    const group = OPEN.exec(line)?.[1];
    if (group) {
      const end = groupEnd(lines, index);
      const inner = lines.slice(index + 1, end);
      flush();
      if (group === "tabs") {
        const tabs = readTabs(inner);
        if (tabs.length) blocks.push({ type: "tabs", tabs });
      } else {
        const items = inner.flatMap((row) => {
          const link = LINK.exec(row.trim());
          return link ? [{ label: link[1], href: link[2], note: link[3].trim() }] : [];
        });
        if (items.length) blocks.push({ type: "links", items });
      }
      index = end;
      continue;
    }
    const image = IMAGE.exec(line.trim());
    if (image) {
      flush();
      blocks.push({ type: "image", alt: image[1], src: image[2] });
      continue;
    }
    if (IMPORT.test(line.trim())) {
      flush();
      blocks.push({ type: "import", app: "magpie" });
      continue;
    }
    text.push(line);
  }
  flush();
  return blocks;
}

/** 按二级标题切成一步一步。开头没有标题的那段有内容才留。 */
export function parseTutorial(body: string): TutorialStep[] {
  const lines = body.replaceAll("\r\n", "\n").split("\n");
  const steps: { title: string; lines: string[] }[] = [{ title: "", lines: [] }];
  for (let index = 0; index < lines.length; index += 1) {
    const title = HEADING.exec(lines[index])?.[1];
    if (title) {
      steps.push({ title, lines: [] });
      continue;
    }
    const end = FENCE.test(lines[index]) ? fenceEnd(lines, index) : index;
    steps.at(-1)!.lines.push(...lines.slice(index, end + 1));
    index = end;
  }
  return steps
    .map((step) => ({ title: step.title, blocks: readBlocks(step.lines) }))
    .filter((step) => step.title || step.blocks.length > 0);
}
