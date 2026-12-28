import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { VideoResultCanvas } from "../VideoResultCanvas";

const props = {
  testIdPrefix: "clip",
  shape: "16:9",
  shapeLabel: "16:9 · 720p",
  seconds: 6,
  idleText: "空着",
} as const;

const video = () => {
  const element = document.querySelector("video");
  if (!element) throw new Error("no video");
  return element;
};

function loaded(element: HTMLVideoElement, seconds = 8) {
  Object.defineProperties(element, {
    videoWidth: { value: 1280, configurable: true },
    videoHeight: { value: 720, configurable: true },
    duration: { value: seconds, configurable: true },
  });
  fireEvent.loadedMetadata(element);
  fireEvent.loadedData(element);
}

describe("生视频的结果画布", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("zh-CN");
  });
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
      function play(this: HTMLMediaElement) {
        fireEvent.play(this);
        return Promise.resolve();
      },
    );
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(
      function pause(this: HTMLMediaElement) {
        fireEvent.pause(this);
      },
    );
  });

  test("等的时候时间轴按要的秒数画，没有百分比，也还不能拖", () => {
    render(
      <VideoResultCanvas {...props} state="generating" src={null} statusText="正在生成视频" />,
    );
    expect(screen.getByText("正在生成视频")).toBeInTheDocument();
    expect(screen.getByText("0:06")).toBeInTheDocument();
    expect(screen.getByText("16:9 · 720p")).toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.getByTestId("clip-stage").textContent).not.toMatch(/%/);
  });

  test("片子出来以后按真实长度和尺寸显示，能放、能拖、能静音", async () => {
    const user = userEvent.setup();
    render(<VideoResultCanvas {...props} state="ready" src="https://v.example/a.mp4" />);
    loaded(video());
    expect(screen.getByTestId("clip-pixel-size")).toHaveTextContent("1280 × 720");
    expect(screen.getByText("0:08")).toBeInTheDocument();

    // 没放过时画面中间也有一个播放键，放起来就撤掉。
    expect(screen.getAllByRole("button", { name: "播放" })).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: "播放" })[0]);
    expect(screen.queryByRole("button", { name: "播放" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "暂停" })).toBeInTheDocument();

    const seek = screen.getByRole("slider", { name: "播放进度" });
    fireEvent.change(seek, { target: { value: "5" } });
    expect(video().currentTime).toBe(5);
    expect(seek).toHaveAttribute("aria-valuetext", "0:05 / 0:08");

    await user.click(screen.getByRole("button", { name: "静音" }));
    expect(video().muted).toBe(true);
    expect(screen.getByRole("link", { name: "下载视频" })).toHaveAttribute(
      "href",
      "https://v.example/a.mp4",
    );
  });

  test("地址打不开时说清楚，并给出原地址", () => {
    render(<VideoResultCanvas {...props} state="ready" src="https://v.example/gone.mp4" />);
    fireEvent.error(video());
    expect(screen.getByTestId("clip-stage")).toHaveAttribute("data-state", "error");
    expect(screen.getByRole("link", { name: "打开原视频" })).toHaveAttribute(
      "href",
      "https://v.example/gone.mp4",
    );
  });
});
