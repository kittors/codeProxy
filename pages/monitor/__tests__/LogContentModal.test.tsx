import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { LogContentModal } from "@features/log-content-viewer";
import { ThemeProvider } from "@code-proxy/ui";

const root = resolve(__dirname, "../../..");
const readModule = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("LogContentModal", () => {
  afterEach(async () => {
    await i18n.changeLanguage("zh-CN");
    vi.useRealTimers();
  });

  test("uses fixed viewport-safe dimensions while preserving enter and exit animation", () => {
    const renderingSource = readModule(
      "features/log-content-viewer/log-content/rendering.tsx",
    );
    const modalSource = readModule(
      "features/log-content-viewer/components/LogContentModal.tsx",
    );

    // 外壳是通用 Modal：进退场、叠层（Esc 只关最上层）与焦点都交给它，不再自绘 portal、自己监听 Esc。
    expect(renderingSource).toContain("<Modal");
    expect(renderingSource).not.toContain("createPortal");
    expect(renderingSource).not.toContain('"Escape"');
    // 宽度用编辑器档（与原来的 1040px 相当），面板高度固定为整数像素，切换页签时不跳动。
    expect(renderingSource).toContain('size="xl"');
    expect(renderingSource).toContain("h-[min(680px,calc(100dvh-64px))]");
    expect(modalSource).toContain("LOADING_EXIT_MS");
    expect(modalSource).toContain('contentPhase === "loading" ? "opacity-100" : "opacity-0"');
    expect(modalSource).toContain("sn-fade-up");
    expect(modalSource).not.toContain("framer-motion");
    expect(modalSource).not.toContain("y: 10");
    expect(modalSource).toContain("relative min-h-0 flex-1");
    // 内容区：外层负责定位与进退场，里面是带上下渐隐的滚动容器。
    expect(modalSource).toContain(
      '<ScrollFade className="h-full overflow-y-auto overscroll-contain">',
    );
    expect(modalSource).toContain("<SkeletonSection");
    expect(modalSource).not.toContain('t("common.loading_ellipsis")');
  });

  test("is a labelled modal dialog that closes on Escape through the shared overlay stack", async () => {
    await i18n.changeLanguage("zh-CN");
    const onClose = vi.fn();
    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => ({
      id: 1,
      model: "gpt-test",
      part,
      content: "",
    }));

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          displayModel="gpt-test"
          onClose={onClose}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    const dialog = screen.getByRole("dialog", { name: "请求详情 · gpt-test" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    // 视图切换带文字，不再只有两个图标。
    expect(within(dialog).getByRole("tab", { name: "原始数据" })).toBeInTheDocument();
    expect(within(dialog).getByRole("tab", { name: "渲染视图" })).toBeInTheDocument();

    await act(async () => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("shows request details directly without a tabs toolbar when body storage is disabled", async () => {
    vi.useFakeTimers();
    const fetchDetailsFn = vi.fn(async () => ({
      id: 1,
      model: "gpt-test",
      part: "details" as const,
      content: JSON.stringify({ client: { ip: "203.0.113.8" } }),
    }));

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          onClose={() => {}}
          fetchDetailsFn={fetchDetailsFn}
          showRequestDetails
          showBodyContent={false}
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });

    expect(fetchDetailsFn).toHaveBeenCalledWith(1, expect.any(Object));
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByText("203.0.113.8")).toBeInTheDocument();
  });

  test("protects large request detail content from fast-scroll blanking", () => {
    const renderingSource = readModule(
      "features/log-content-viewer/log-content/rendering.tsx",
    );

    expect(renderingSource).toContain("VIRTUAL_MESSAGE_CONTENT_THRESHOLD");
    expect(renderingSource).toContain("shouldVirtualizeMessages");
    expect(renderingSource).toContain("VIRTUAL_MESSAGE_OVERSCAN");
    expect(renderingSource).not.toContain("contentVisibility");
    expect(renderingSource).not.toContain("containIntrinsicSize");
  });

  test("renders a fast full preview first, then progressively mounts parsed messages", async () => {
    vi.useFakeTimers();

    const inputPayload = {
      messages: Array.from({ length: 30 }).map((_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `hello-${i}`,
      })),
    };

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      if (part === "input") {
        return {
          id: 1,
          model: "gpt-test",
          part,
          content: JSON.stringify(inputPayload),
        };
      }
      return {
        id: 1,
        model: "gpt-test",
        part,
        content: '{"choices":[{"message":{"content":"ok"}}]}',
      };
    });

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    expect(fetchPartFn).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchPartFn).toHaveBeenCalled();
    expect(fetchPartFn).toHaveBeenCalledTimes(1);
    expect(fetchPartFn.mock.calls[0]?.[1]).toBe("input");

    // Before idle parsing runs: avoid mounting the full raw payload in the opening frame.
    expect(document.body.textContent).not.toContain('"messages"');
    expect(screen.queryByText("hello-29")).not.toBeInTheDocument();

    // After idle tasks: parsing + progressive reveal completes.
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    // Flush effects triggered by the parsing state update (they schedule the reveal timers).
    await act(async () => {});
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.getByText("hello-0")).toBeInTheDocument();
    expect(screen.getByText("hello-29")).toBeInTheDocument();
  });

  test("keeps the original payload in Raw view instead of pretty-printing it", async () => {
    vi.useFakeTimers();

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      if (part === "input") {
        return {
          id: 1,
          model: "gpt-test",
          part,
          content: '{"a":1,"b":{"c":2}}',
        };
      }
      return { id: 1, model: "gpt-test", part, content: "" };
    });

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    expect(fetchPartFn).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchPartFn).toHaveBeenCalled();

    // Switch to Raw mode.
    await act(async () => {
      screen.getByTitle("原始数据").click();
    });

    const getPre = () => document.body.querySelector("pre");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(220);
    });
    await act(async () => {});
    expect(getPre()).not.toBeNull();

    expect(getPre()!.textContent).toBe('{"a":1,"b":{"c":2}}');
  });

  test("renders gpt-image-2 input as structured fields and keeps Raw as the original source", async () => {
    vi.useFakeTimers();
    await i18n.changeLanguage("zh-CN");

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      if (part === "input") {
        return {
          id: 1,
          model: "gpt-image-2",
          part,
          content:
            '{"model":"gpt-image-2","prompt":"画一只狐狸","size":"1024x1536"}',
        };
      }
      return {
        id: 1,
        model: "gpt-image-2",
        part,
        content: '{"created":1776910933,"data":[{"b64_json":"aGVsbG8="}]}',
      };
    });

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    await act(async () => {});
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    const structuredCard = screen.getByTestId("image-request-structured-card");
    expect(structuredCard).toBeInTheDocument();
    expect(within(structuredCard).getByText("模型")).toBeInTheDocument();
    expect(within(structuredCard).getByText("gpt-image-2")).toBeInTheDocument();
    expect(within(structuredCard).getByText("提示词")).toBeInTheDocument();
    expect(within(structuredCard).getByText("画一只狐狸")).toBeInTheDocument();
    expect(within(structuredCard).getByText("size")).toBeInTheDocument();
    expect(within(structuredCard).getByText("1024x1536")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('{"model":"gpt-image-2"');

    await act(async () => {
      screen.getByTitle("原始数据").click();
    });
    expect(
      Array.from(document.body.querySelectorAll("pre")).map(
        (pre) => pre.textContent,
      ),
    ).toContain(
      '{"model":"gpt-image-2","prompt":"画一只狐狸","size":"1024x1536"}',
    );
  });

  test("renders gpt-image-2 output as an image-only rendered view with reusable preview controls", async () => {
    vi.useFakeTimers();
    await i18n.changeLanguage("zh-CN");

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      if (part === "input") {
        return {
          id: 1,
          model: "gpt-image-2",
          part,
          content: '{"model":"gpt-image-2","prompt":"画一只狐狸"}',
        };
      }
      return {
        id: 1,
        model: "gpt-image-2",
        part,
        content:
          '{"created":1776910933,"data":[{"b64_json":"aGVsbG8="},{"b64_json":"d29ybGQ="}]}',
      };
    });

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="output"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    await act(async () => {});
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(document.body.textContent).not.toContain('"b64_json"');
    expect(document.body.textContent).not.toContain('"created":1776910933');
    const images = screen.getAllByRole("img", { name: "输出" });
    expect(images).toHaveLength(2);
    const image = images[0]!;
    expect(image).toHaveAttribute("src", "data:image/png;base64,aGVsbG8=");
    expect(screen.getAllByRole("button", { name: "点击预览" })).toHaveLength(2);

    await act(async () => {
      images[1]!.click();
    });

    const preview = screen.getByRole("dialog", { name: /输出 · gpt-image-2/ });
    expect(preview).toHaveAttribute("data-variant", "image-only");
    expect(screen.getByRole("button", { name: "放大" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "向左旋转" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "下载" })).toHaveAttribute(
      "download",
      "gpt-image-2-output-2.png",
    );

    const previewImage = within(preview).getByRole("img", { name: "输出" });
    expect(previewImage).toHaveAttribute(
      "src",
      "data:image/png;base64,d29ybGQ=",
    );
    const rotateRight = screen.getByRole("button", { name: "向右旋转" });
    await act(async () => {
      rotateRight.click();
    });
    expect(previewImage.getAttribute("style")).toContain("rotate(90deg)");
    await act(async () => {
      rotateRight.click();
    });
    expect(previewImage.getAttribute("style")).toContain("rotate(180deg)");
    await act(async () => {
      rotateRight.click();
    });
    expect(previewImage.getAttribute("style")).toContain("rotate(270deg)");

    await act(async () => {
      screen.getByTitle("原始数据").click();
    });
    expect(document.body.querySelector("pre")!.textContent).toBe(
      '{"created":1776910933,"data":[{"b64_json":"aGVsbG8="},{"b64_json":"d29ybGQ="}]}',
    );
  });

  test("does not mount massive raw content while rendered view parsing is deferred", async () => {
    vi.useFakeTimers();

    const tailMarker = "large-tail-marker";
    const inputPayload = {
      messages: [
        {
          role: "user",
          content: `${"large line ".repeat(20_000)}${tailMarker}`,
        },
      ],
    };

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      if (part === "input") {
        return {
          id: 1,
          model: "gpt-test",
          part,
          content: JSON.stringify(inputPayload),
        };
      }
      return { id: 1, model: "gpt-test", part, content: "" };
    });

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    expect(fetchPartFn).not.toHaveBeenCalled();
    expect(document.body.querySelector("pre")).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchPartFn).toHaveBeenCalled();
    expect(document.body.textContent).not.toContain(tailMarker);
    expect(document.body.querySelector("pre")).toBeNull();
  });

  test("does not refetch endlessly when a prefetched tab resolves to empty content", async () => {
    vi.useFakeTimers();
    await i18n.changeLanguage("zh-CN");

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      if (part === "input") {
        return {
          id: 1,
          model: "gpt-image-2",
          part,
          content: '{"model":"gpt-image-2","prompt":"画一只狐狸"}',
        };
      }
      return {
        id: 1,
        model: "gpt-image-2",
        part,
        content: "",
      };
    });

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchPartFn).toHaveBeenCalledTimes(2);

    await act(async () => {
      screen.getByRole("tab", { name: "输出" }).click();
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(fetchPartFn).toHaveBeenCalledTimes(2);
    expect(screen.getByText("暂无输出记录")).toBeInTheDocument();
  });

  test("shows a separate request details tab with plaintext headers and fingerprint data", async () => {
    vi.useFakeTimers();
    await i18n.changeLanguage("zh-CN");

    const fetchPartFn = vi.fn(async (_id: number, part: "input" | "output") => {
      return {
        id: 1,
        model: "gpt-test",
        part,
        content: part === "input" ? '{"messages":[]}' : '{"choices":[]}',
      };
    });
    const fetchDetailsFn = vi.fn(async (_id: number) => ({
      id: 1,
      model: "gpt-test",
      part: "details" as const,
      content: JSON.stringify({
        client: {
          ip: "203.0.113.8",
          headers: {
            Authorization: "Bearer sk-client-plaintext",
            "User-Agent": "codex-cli/1.2.3",
          },
        },
        upstream: {
          url: "https://api.example.test/v1/chat/completions",
          headers: {
            Authorization: "Bearer sk-upstream-plaintext",
            "X-Codex-Session-Id": "session-plaintext",
          },
          fingerprint: {
            source: "identity-fingerprint",
            version: "0.42.0",
          },
        },
        response: {
          status: 200,
          headers: {
            "X-Request-Id": "req-plaintext",
          },
        },
      }),
    }));
    const fetchEgressFn = vi.fn(async (_id: number) => ({
      id: 1,
      model: "gpt-test",
      route_kind: "proxy",
      proxy_source: "proxy_id",
      proxy_id: "premium-egress",
      proxy_name: "Premium egress",
      proxy_url_host: "http://pool-proxy.local:8080",
      effective_ip: "203.0.113.50",
      server_ip: "198.51.100.10",
      matches_server_ip: false,
      using_proxy: true,
    }));

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
          fetchDetailsFn={fetchDetailsFn}
          fetchEgressFn={fetchEgressFn}
          showRequestDetails
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      screen.getByRole("tab", { name: "请求详情" }).click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });

    expect(fetchDetailsFn).toHaveBeenCalledWith(1, expect.any(Object));
    expect(fetchEgressFn).toHaveBeenCalledWith(1, expect.any(Object));
    const egressSection = screen.getByTestId("request-detail-section-egress");
    expect(within(egressSection).getByText("出口网络")).toBeInTheDocument();
    expect(within(egressSection).getAllByText("代理出口").length).toBeGreaterThan(0);
    expect(within(egressSection).getAllByText("与服务器不同").length).toBeGreaterThan(0);
    expect(within(egressSection).getByText("203.0.113.50")).toBeInTheDocument();
    expect(within(egressSection).getByText("198.51.100.10")).toBeInTheDocument();
    expect(within(egressSection).getByText("premium-egress")).toBeInTheDocument();
    expect(screen.getByText("客户端传入")).toBeInTheDocument();
    expect(screen.getByText("传给上游")).toBeInTheDocument();
    expect(screen.getByText("上游响应")).toBeInTheDocument();
    expect(screen.getByText("203.0.113.8")).toBeInTheDocument();
    expect(screen.getByText("Bearer sk-client-plaintext")).toBeInTheDocument();
    expect(
      screen.getByText("Bearer sk-upstream-plaintext"),
    ).toBeInTheDocument();
    expect(screen.getByText("session-plaintext")).toBeInTheDocument();
    expect(screen.getByText("req-plaintext")).toBeInTheDocument();
  });

  test("renders request details in simple collapsible sections with animation", async () => {
    vi.useFakeTimers();
    await i18n.changeLanguage("zh-CN");

    const fetchPartFn = vi.fn(
      async (_id: number, part: "input" | "output") => ({
        id: 1,
        model: "gpt-test",
        part,
        content: "{}",
      }),
    );
    const fetchDetailsFn = vi.fn(async (_id: number) => ({
      id: 1,
      model: "gpt-test",
      part: "details" as const,
      content: JSON.stringify({
        client: {
          ip: "203.0.113.8",
          headers: {
            Authorization: "Bearer sk-client-plaintext",
          },
        },
        upstream: {
          url: "https://api.example.test/v1/chat/completions",
          fingerprint: {
            source: "identity-fingerprint",
          },
        },
        response: {
          status: 200,
          headers: {
            "X-Request-Id": "req-plaintext",
          },
        },
      }),
    }));

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
          fetchDetailsFn={fetchDetailsFn}
          showRequestDetails
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {});

    await act(async () => {
      screen.getByRole("tab", { name: "请求详情" }).click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.runOnlyPendingTimersAsync();
    });

    const clientSection = screen.getByTestId("request-detail-section-client");
    const upstreamSection = screen.getByTestId(
      "request-detail-section-upstream",
    );
    const responseSection = screen.getByTestId(
      "request-detail-section-response",
    );
    const upstreamToggle = within(upstreamSection).getByRole("button", {
      name: /传给上游/,
    });

    expect(clientSection).toHaveClass("overflow-hidden");
    expect(clientSection).not.toHaveClass("border-l-4");
    expect(clientSection.innerHTML).not.toContain("bg-gradient-to-r");
    expect(upstreamSection).toHaveClass("overflow-hidden");
    expect(responseSection).toHaveClass("overflow-hidden");
    expect(upstreamToggle).toHaveAttribute("aria-expanded", "true");
    expect(upstreamSection.innerHTML).toContain("height");
    expect(
      within(clientSection).getByText("Authorization"),
    ).toBeInTheDocument();
    expect(
      within(upstreamSection).getByText("fingerprint"),
    ).toBeInTheDocument();
    expect(
      within(responseSection).getByText("X-Request-Id"),
    ).toBeInTheDocument();

    await act(async () => {
      upstreamToggle.click();
    });
    expect(upstreamToggle).toHaveAttribute("aria-expanded", "false");
  });

  test("keeps request details focused on metadata and hides duplicated body payloads", async () => {
    vi.useFakeTimers();
    await i18n.changeLanguage("zh-CN");

    const fetchPartFn = vi.fn(
      async (_id: number, part: "input" | "output") => ({
        id: 1,
        model: "gpt-test",
        part,
        content: "{}",
      }),
    );
    const fetchDetailsFn = vi.fn(async (_id: number) => ({
      id: 1,
      model: "gpt-test",
      part: "details" as const,
      content: JSON.stringify({
        client: {
          ip: "203.0.113.8",
          method: "POST",
          url: "/backend-api/codex/responses",
          headers: {
            "User-Agent": ["codex_cli_rs/0.120.0"],
            "X-Client-Request-Id": ["019dca13"],
          },
          fingerprint_headers: {
            "Chatgpt-Account-Id": ["account-plaintext"],
          },
        },
        upstream: {
          request_log: [
            "=== API REQUEST 1 ===",
            "Timestamp: 2026-04-26T21:59:19.707677645+08:00",
            "Upstream URL: https://chatgpt.com/backend-api/codex/responses",
            "HTTP Method: POST",
            "Auth: provider=codex, auth_id=codex-plus.json, label=GptPlus7, type=oauth",
            "",
            "Headers:",
            "Accept: text/event-stream",
            "Authorization: Bearer eyJh...J83E",
            'X-Codex-Turn-Metadata: {"thread_source":"subagent"}',
            "",
            "Body:",
            '{"model":"gpt-5.2","instructions":"AUTONOMY DIRECTIVE"}',
          ].join("\n"),
        },
        response: {
          upstream_log: [
            "=== API RESPONSE 1 ===",
            "Timestamp: 2026-04-26T21:59:20.707677645+08:00",
            "",
            "Status: 200",
            "Headers:",
            "Content-Type: text/event-stream",
            "X-Request-Id: req-plaintext",
            "",
            "Body:",
            "event: response.created",
            'data: {"type":"response.created"}',
          ].join("\n"),
        },
      }),
    }));

    render(
      <ThemeProvider>
        <LogContentModal
          open
          logId={1}
          initialTab="input"
          onClose={() => {}}
          fetchPartFn={fetchPartFn}
          fetchDetailsFn={fetchDetailsFn}
          showRequestDetails
        />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    await act(async () => {});

    await act(async () => {
      screen.getByRole("tab", { name: "请求详情" }).click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.runOnlyPendingTimersAsync();
    });

    expect(
      screen.getByText("https://chatgpt.com/backend-api/codex/responses"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "provider=codex, auth_id=codex-plus.json, label=GptPlus7, type=oauth",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Accept")).toBeInTheDocument();
    expect(screen.getAllByText("text/event-stream").length).toBeGreaterThan(0);
    expect(screen.getByText("X-Request-Id")).toBeInTheDocument();
    expect(screen.getByText("req-plaintext")).toBeInTheDocument();
    expect(screen.getByText("Chatgpt-Account-Id")).toBeInTheDocument();
    expect(screen.getByText("account-plaintext")).toBeInTheDocument();

    expect(document.body.textContent).not.toContain("Body:");
    expect(document.body.textContent).not.toContain("AUTONOMY DIRECTIVE");
    expect(document.body.textContent).not.toContain("event: response.created");
    expect(document.body.textContent).not.toContain("request_log");
    expect(document.body.textContent).not.toContain("upstream_log");
  });
});
