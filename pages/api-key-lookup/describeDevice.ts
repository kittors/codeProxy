/** Edge、Opera 的 UA 里也带 Chrome，Chrome 的也带 Safari：从特殊的往一般的认。 */
const BROWSERS: readonly [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const SYSTEMS: readonly [RegExp, string][] = [
  [/iPhone|iPad/, "iOS"],
  [/Android/, "Android"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Windows/, "Windows"],
  [/Linux|X11/, "Linux"],
];

const find = (table: readonly [RegExp, string][], ua: string) => table.find(([pattern]) => pattern.test(ua))?.[1];

/** 「Chrome, macOS」：登录记录里认设备用。认不出浏览器就原样显示（命令行工具、脚本）。 */
export function describeDevice(userAgent: string | undefined): string {
  const ua = userAgent?.trim() ?? "";
  const browser = find(BROWSERS, ua);
  if (!browser) return ua || "—";
  const system = find(SYSTEMS, ua);
  return system ? `${browser}, ${system}` : browser;
}
