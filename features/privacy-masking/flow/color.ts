export type Rgb = [number, number, number];

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

const toLinear = (value: number) => {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toByte = (value: number) => {
  const v = Math.min(1, Math.max(0, value));
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
};

/** 亮度、彩度、色相（弧度）。 */
function toOklch([red, green, blue]: Rgb): [number, number, number] {
  const r = toLinear(red);
  const g = toLinear(green);
  const b = toLinear(blue);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(a, c),
    Math.atan2(c, a),
  ];
}

function fromOklch([light, chroma, hue]: [number, number, number]): Rgb {
  const a = chroma * Math.cos(hue);
  const c = chroma * Math.sin(hue);
  const l = (light + 0.3963377774 * a + 0.2158037573 * c) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * c) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * c) ** 3;
  return [
    toByte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toByte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toByte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/**
 * 绕着色相从 a 走到 b（走近的那一边）：橙到蓝会经过粉和紫。直接按红绿蓝混的话中间是一截灰，
 * 压在深色底上就是一片泥。`vivid` 把彩度再提一点，兑进底色以后才不显得蒙了层灰。
 */
export function blendHue(from: Rgb, to: Rgb, t: number, vivid = 1): Rgb {
  const a = toOklch(from);
  const b = toOklch(to);
  let turn = b[2] - a[2];
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  return fromOklch([a[0] + (b[0] - a[0]) * t, (a[1] + (b[1] - a[1]) * t) * vivid, a[2] + turn * t]);
}
