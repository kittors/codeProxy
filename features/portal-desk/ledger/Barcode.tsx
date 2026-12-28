/** 交叉二五码（Interleaved 2 of 5）里每个数字的宽窄：1 是宽，0 是窄。 */
const DIGITS = [
  "00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010",
];
const WIDE = 3;

/**
 * 把请求编号编成条码，返回每根黑条的 [起点, 宽度] 和总宽度。
 * 两位数一组：前一位决定五根黑条的宽窄，后一位决定黑条之间五个空白的宽窄。
 */
export function encodeBarcode(id: string): { bars: [number, number][]; width: number } {
  const digits = /^\d+$/.test(id)
    ? id
    : Array.from(id.slice(0, 14), (char) => char.charCodeAt(0) % 10).join("");
  const even = digits.length % 2 ? `0${digits}` : digits;
  let widths = "0000";
  for (let i = 0; i < even.length; i += 2) {
    const bars = DIGITS[Number(even[i])];
    const gaps = DIGITS[Number(even[i + 1])];
    for (let j = 0; j < 5; j += 1) widths += bars[j] + gaps[j];
  }
  widths += "100";
  const bars: [number, number][] = [];
  let x = 0;
  Array.from(widths).forEach((wide, index) => {
    const size = wide === "1" ? WIDE : 1;
    if (index % 2 === 0) bars.push([x, size]);
    x += size;
  });
  return { bars, width: x };
}

/** 小票底下的条码，扫出来就是请求编号；编号本身写在右边，读屏不用再念一遍。 */
export function Barcode({ code: { bars, width } }: { code: ReturnType<typeof encodeBarcode> }) {
  return (
    <svg
      className="dk-barcode"
      viewBox={`0 0 ${width} 10`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path d={bars.map(([x, size]) => `M${x} 0h${size}v10h-${size}z`).join("")} />
    </svg>
  );
}
