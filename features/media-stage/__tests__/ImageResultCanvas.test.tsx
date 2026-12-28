import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ImageResultCanvas, type CanvasImage } from "../ImageResultCanvas";

const base = {
  testIdPrefix: "pic",
  images: [] as CanvasImage[],
  activeIndex: 0,
  onActiveIndexChange: vi.fn(),
  onPreview: vi.fn(),
  idleText: "空着",
  shape: "1024x1536",
  shapeLabel: "1024 × 1536",
};
const two: CanvasImage[] = [
  { src: "data:image/png;base64,AA", alt: "第一张图", format: "png", downloadName: "m-1.png" },
  { src: "data:image/png;base64,BB", alt: "第二张图", format: "png", downloadName: "m-2.png" },
];

describe("生图的结果画布", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  test("要几张就先留几个位置，出来以后换成缩略图", async () => {
    const user = userEvent.setup();
    const onActiveIndexChange = vi.fn();
    const { rerender } = render(<ImageResultCanvas {...base} state="generating" expected={2} />);
    expect(screen.getByTestId("pic-strip").children).toHaveLength(2);
    expect(screen.getByText("1024 × 1536")).toBeInTheDocument();

    rerender(
      <ImageResultCanvas
        {...base}
        state="ready"
        expected={2}
        images={two}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );
    expect(screen.getByTestId("pic-counter")).toHaveTextContent("1/2");
    expect(screen.getByRole("button", { name: "第 1 张" })).toHaveAttribute("aria-current", "true");
    await user.click(screen.getByRole("button", { name: "第 2 张" }));
    expect(onActiveIndexChange).toHaveBeenCalledWith(1);
    expect(screen.getByRole("link", { name: "下载图片" })).toHaveAttribute("download", "m-1.png");
  });

  test("刚生成的那次从点阵里长出来，直接打开的结果只淡入", () => {
    const load = (alt: string) => {
      const image = screen.getByAltText(alt);
      Object.defineProperties(image, {
        naturalWidth: { value: 1024, configurable: true },
        naturalHeight: { value: 1536, configurable: true },
      });
      fireEvent.load(image);
      return image;
    };
    const one = two.slice(0, 1);
    const { rerender, unmount } = render(<ImageResultCanvas {...base} state="generating" />);
    rerender(<ImageResultCanvas {...base} state="ready" images={one} />);
    expect(screen.getByAltText("第一张图")).toHaveAttribute("data-reveal", "wait");
    expect(load("第一张图")).toHaveAttribute("data-reveal", "develop");
    expect(screen.getByTestId("pic-pixel-size")).toHaveTextContent("1024 × 1536 · PNG");
    unmount();

    render(<ImageResultCanvas {...base} state="ready" images={one} />);
    expect(load("第一张图")).toHaveAttribute("data-reveal", "fade");
  });
});
