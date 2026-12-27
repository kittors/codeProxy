import type { CSSProperties } from "react";
import { vendorBrand } from "@code-proxy/assets";

/** 没有品牌色的东西（Key、没登记的厂商）轮着用这几种；按 id 定，同一个东西到哪都是同一色。 */
const PALETTE = ["blue", "violet", "teal", "amber", "green", "red"] as const;

/** 黑白品牌（Grok、Ollama……）的淡底调出来是一块脏灰；换成偏蓝的石板色，和页面同一个调子。 */
const isBlack = (color: string) => /^#(?:[0-3][0-9a-f]){3}$/i.test(color);
const SLATE = { "--brand-l": "#5d6f94", "--brand-d": "#9fb0d3" } as CSSProperties;

/** 同一个 id 每次算出来都一样，用来固定颜色和头像。 */
export function hashOf(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/** 按 id 从色板里取一种。 */
export function paletteTint(id: string): CSSProperties {
  const color = `var(--dk-${PALETTE[hashOf(id) % PALETTE.length]})`;
  return { "--brand-l": color, "--brand-d": color } as CSSProperties;
}

/**
 * 模型或厂商的品牌色，写成 --brand-l / --brand-d 两个变量；用到的地方在样式里按深浅色选一个
 * （见 desk.css 的 .dk-branded），不在 JS 里判断主题。
 */
export function vendorTint(id: string): CSSProperties {
  const brand = vendorBrand(id);
  if (!brand) return paletteTint(id);
  if (isBlack(brand.color)) return SLATE;
  return { "--brand-l": brand.color, "--brand-d": brand.colorDark } as CSSProperties;
}
