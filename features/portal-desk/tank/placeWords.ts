/** 水面和字之间至少留这么多像素：浪起伏的幅度，加一点呼吸。 */
const CLEAR = 16;

export interface WordBox {
  /** 没挪动时离箱顶多少像素。 */
  top: number;
  height: number;
}

export interface WordPlacement {
  /** 水面离箱顶多少像素。 */
  surface: number;
  /** 上面那块（标题和大数字）、下面那块（小字）各往下挪多少像素，负数是往上。 */
  mainShift: number;
  footShift: number;
}

/** 落在 (low, high) 里就挪到近的那一头；这段不存在时原样返回。 */
const outOf = (value: number, low: number, high: number) =>
  value <= low || value >= high ? value : value - low < high - value ? low : high;

/**
 * 让水面不从任何一行字上穿过：字被一条浪切成两截，颜色再对也读着费劲。
 *
 * 水面碰到大数字时，标题和数字一起沉到水下；水面碰到底下的小字时，小字浮到水面上方。
 * 两块字之间放不下时才动水面本身，最多差几像素，准确的数字就写在旁边。
 */
export function placeWords(surface: number, main: WordBox, foot: WordBox | null): WordPlacement {
  const mainEnd = main.top + main.height;
  // 水面在这条线以下，大数字就整个露在外面。
  const dryMain = mainEnd + CLEAR;
  if (!foot) {
    return surface >= dryMain
      ? { surface, mainShift: 0, footShift: 0 }
      : { surface, mainShift: Math.max(0, surface + CLEAR - main.top), footShift: 0 };
  }
  // 水面在这条线以上，数字沉下去也碰不到小字。
  const wetMain = foot.top - CLEAR - main.height - CLEAR;
  // 水面在这条线以上，小字整个在水下；在 dryFoot 以下，小字浮上来也碰不到数字。
  const wetFoot = foot.top - CLEAR;
  const dryFoot = dryMain + foot.height + CLEAR;
  let at = surface < dryMain ? outOf(surface, wetMain, dryMain) : surface;
  if (at > wetFoot) at = outOf(at, wetFoot, dryFoot);
  return {
    surface: at,
    mainShift: at < dryMain ? Math.max(0, at + CLEAR - main.top) : 0,
    footShift: at > wetFoot ? Math.min(0, at - CLEAR - foot.top - foot.height) : 0,
  };
}
