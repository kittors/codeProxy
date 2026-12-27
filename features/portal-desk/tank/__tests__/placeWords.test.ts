import { describe, expect, test } from "vitest";
import { placeWords, type WordBox } from "../placeWords";
import { waterline } from "../waterSurface";

/** 三种真实排版量出来的尺寸：桌面、手机、手机俄语（小字折成四行）。 */
const LAYOUTS: Record<string, { height: number; main: WordBox; foot: WordBox }> = {
  desktop: { height: 400, main: { top: 28, height: 126 }, foot: { top: 302, height: 72 } },
  phone: { height: 344, main: { top: 22, height: 103 }, foot: { top: 258, height: 66 } },
  "phone, four lines": { height: 344, main: { top: 22, height: 103 }, foot: { top: 236, height: 88 } },
};

const shifted = (box: WordBox, by: number) => ({ top: box.top + by, end: box.top + box.height + by });

describe("placeWords", () => {
  test.each(Object.entries(LAYOUTS))("%s: water never runs through a line of text at any level", (_, box) => {
    for (let percent = 0; percent <= 100; percent += 1) {
      const asked = box.height * (1 - waterline(percent / 100));
      const placed = placeWords(asked, box.main, box.foot);
      const main = shifted(box.main, placed.mainShift);
      const foot = shifted(box.foot, placed.footShift);
      const at = `${percent}%`;

      expect(placed.surface <= main.top - 12 || placed.surface >= main.end + 12, `${at} main`).toBe(true);
      expect(placed.surface <= foot.top - 12 || placed.surface >= foot.end + 10, `${at} foot`).toBe(true);
      expect(foot.top, `${at} blocks apart`).toBeGreaterThanOrEqual(main.end);
      expect(foot.end, `${at} inside the tank`).toBeLessThanOrEqual(box.height);
      // 水位还是得像那么回事：最多挪箱高的 8%。
      expect(Math.abs(placed.surface - asked), `${at} surface`).toBeLessThanOrEqual(box.height * 0.08);
    }
  });

  test("leaves everything alone when the water is clear of the text", () => {
    const { main, foot } = LAYOUTS.desktop;
    expect(placeWords(200, main, foot)).toEqual({ surface: 200, mainShift: 0, footShift: 0 });
  });

  test("sinks the number when the tank is full and floats the notes when it is nearly empty", () => {
    const { main, foot } = LAYOUTS.desktop;
    expect(placeWords(90, main, foot)).toMatchObject({ mainShift: 78, footShift: 0 });
    expect(placeWords(360, main, foot)).toMatchObject({ mainShift: 0, footShift: -30 });
  });

  test("works without the notes", () => {
    expect(placeWords(60, LAYOUTS.phone.main, null)).toEqual({ surface: 60, mainShift: 54, footShift: 0 });
    expect(placeWords(300, LAYOUTS.phone.main, null)).toEqual({ surface: 300, mainShift: 0, footShift: 0 });
  });
});
