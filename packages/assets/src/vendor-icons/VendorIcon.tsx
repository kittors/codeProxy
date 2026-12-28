import iconAmp from "@code-proxy/assets/icons/amp.svg";
import iconAntigravity from "@code-proxy/assets/icons/antigravity.svg";
import iconClaude from "@code-proxy/assets/icons/claude.svg";
import iconCline from "@code-proxy/assets/icons/cline.svg";
import iconCodex from "@code-proxy/assets/icons/codex.svg";
import iconDeepseek from "@code-proxy/assets/icons/deepseek.svg";
import iconGemini from "@code-proxy/assets/icons/gemini.svg";
import iconGlm from "@code-proxy/assets/icons/glm.svg";
import iconGrok from "@code-proxy/assets/icons/grok.svg";
import iconHunyuan from "@code-proxy/assets/icons/hunyuan.svg";
import iconHunyuanDark from "@code-proxy/assets/icons/hunyuan-dark.svg";
import iconIflow from "@code-proxy/assets/icons/iflow.svg";
import iconKimiDark from "@code-proxy/assets/icons/kimi-dark.svg";
import iconKimiLight from "@code-proxy/assets/icons/kimi-light.svg";
import iconKiro from "@code-proxy/assets/icons/kiro.svg";
// 这两张是点阵图，不内联：面板入口每次打开都要下载，图标用到了再取。
import iconLyra from "@code-proxy/assets/icons/lyra.webp?no-inline";
import iconMimo from "@code-proxy/assets/icons/mimo.svg";
import iconMinimax from "@code-proxy/assets/icons/minimax.svg";
import iconOllama from "@code-proxy/assets/icons/ollama.svg";
import iconOpencodeDark from "@code-proxy/assets/icons/opencode-dark.svg";
import iconOpencodeLight from "@code-proxy/assets/icons/opencode-light.svg";
import iconOpenaiDark from "@code-proxy/assets/icons/openai-dark.svg";
import iconOpenaiLight from "@code-proxy/assets/icons/openai-light.svg";
import iconPlume from "@code-proxy/assets/icons/plume.webp?no-inline";
import iconQwen from "@code-proxy/assets/icons/qwen.svg";
import iconVertex from "@code-proxy/assets/icons/vertex.svg";

const VENDOR_ICONS: Record<string, { light: string; dark: string }> = {
  alibaba: { light: iconQwen, dark: iconQwen },
  amp: { light: iconAmp, dark: iconAmp },
  antigravity: { light: iconAntigravity, dark: iconAntigravity },
  anthropic: { light: iconClaude, dark: iconClaude },
  chatgpt: { light: iconOpenaiLight, dark: iconOpenaiDark },
  claude: { light: iconClaude, dark: iconClaude },
  cline: { light: iconCline, dark: iconCline },
  codex: { light: iconCodex, dark: iconCodex },
  deepseek: { light: iconDeepseek, dark: iconDeepseek },
  gemini: { light: iconGemini, dark: iconGemini },
  "gemini-cli": { light: iconGemini, dark: iconGemini },
  glm: { light: iconGlm, dark: iconGlm },
  google: { light: iconGemini, dark: iconGemini },
  gpt: { light: iconOpenaiLight, dark: iconOpenaiDark },
  grok: { light: iconGrok, dark: iconGrok },
  hunyuan: { light: iconHunyuan, dark: iconHunyuanDark },
  hy3: { light: iconHunyuan, dark: iconHunyuanDark },
  iflow: { light: iconIflow, dark: iconIflow },
  kiro: { light: iconKiro, dark: iconKiro },
  kimi: { light: iconKimiLight, dark: iconKimiDark },
  lyra: { light: iconLyra, dark: iconLyra },
  mimo: { light: iconMimo, dark: iconMimo },
  minimax: { light: iconMinimax, dark: iconMinimax },
  moonshot: { light: iconKimiLight, dark: iconKimiDark },
  ollama: { light: iconOllama, dark: iconOllama },
  o1: { light: iconOpenaiLight, dark: iconOpenaiDark },
  o3: { light: iconOpenaiLight, dark: iconOpenaiDark },
  o4: { light: iconOpenaiLight, dark: iconOpenaiDark },
  opencode: { light: iconOpencodeLight, dark: iconOpencodeDark },
  "opencode-go": { light: iconOpencodeLight, dark: iconOpencodeDark },
  "opencode_go": { light: iconOpencodeLight, dark: iconOpencodeDark },
  openai: { light: iconOpenaiLight, dark: iconOpenaiDark },
  plume: { light: iconPlume, dark: iconPlume },
  qwen: { light: iconQwen, dark: iconQwen },
  tencent: { light: iconHunyuan, dark: iconHunyuanDark },
  vertex: { light: iconVertex, dark: iconVertex },
  xai: { light: iconGrok, dark: iconGrok },
  zhipu: { light: iconGlm, dark: iconGlm },
};

/** Longer / more specific prefixes first so "gemini-cli" beats "gemini". */
const VENDOR_PREFIXES = Object.keys(VENDOR_ICONS).sort(
  (a, b) => b.length - a.length,
);

const OPENAI_O_SERIES_PATTERN = /^o\d/;

function matchVendorToken(token: string): string {
  const normalized = token.trim();
  if (!normalized) return "";
  if (VENDOR_ICONS[normalized]) return normalized;
  for (const prefix of VENDOR_PREFIXES) {
    if (normalized.startsWith(prefix)) return prefix;
  }
  if (OPENAI_O_SERIES_PATTERN.test(normalized)) return "openai";
  return "";
}

function getVendorPrefix(modelId: string): string {
  const lower = modelId.toLowerCase().trim();
  if (!lower) return "";
  const direct = matchVendorToken(lower);
  if (direct) return direct;
  if (lower.includes("/")) {
    const parts = lower.split("/").filter(Boolean);
    for (let index = parts.length - 1; index >= 0; index -= 1) {
      const matched = matchVendorToken(parts[index]!);
      if (matched) return matched;
    }
  }
  return "";
}

/** VendorIcon 认得这个名字吗（认不得时它什么都不画）。要画回退图标、保住占位的地方先问一声。 */
export function hasVendorIcon(modelId: string): boolean {
  return getVendorPrefix(modelId) !== "";
}

/**
 * 单色黑的 logo（没写 fill，或写的是 currentColor）：通过 <img> 加载时拿不到页面的文字色，
 * 一律画成黑色，深色界面上几乎看不见。这些在深色下整体反色成白色；彩色 logo 不能反色。
 */
const INVERT_IN_DARK = new Set(["cline", "grok", "xai", "mimo", "ollama"]);

export function VendorIcon({
  modelId,
  size = 14,
  surface = "auto",
}: {
  modelId: string;
  size?: number;
  /** 图标下面的底色不跟着明暗走时指定：代码台恒定深色传 "dark"，纸面恒定浅色传 "light"。 */
  surface?: "auto" | "dark" | "light";
}) {
  const prefix = getVendorPrefix(modelId);
  const icons = prefix ? VENDOR_ICONS[prefix] : null;
  if (!icons) return null;
  if (surface !== "auto") {
    return (
      <img
        src={icons[surface]}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={surface === "dark" && INVERT_IN_DARK.has(prefix) ? "shrink-0 object-contain invert" : "shrink-0 object-contain"}
      />
    );
  }
  return (
    <>
      <img
        src={icons.light}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 object-contain dark:hidden"
      />
      <img
        src={icons.dark}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={
          INVERT_IN_DARK.has(prefix)
            ? "hidden shrink-0 object-contain dark:block dark:invert"
            : "hidden shrink-0 object-contain dark:block"
        }
      />
    </>
  );
}
