import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import i18n from "@code-proxy/i18n";
import type { AuthFileItem } from "@code-proxy/api-client";
import type { QuotaState } from "@features/quota-preview/quota-types";
import { AuthFileStatusAlert } from "../AuthFileStatusAlert";

describe("AuthFileStatusAlert", () => {
  const originalLanguage = i18n.language;

  afterEach(async () => {
    if (i18n.language !== originalLanguage) {
      await i18n.changeLanguage(originalLanguage);
    }
  });
  test("labels probe failures as status probe errors when quotaState carries an error", async () => {
    await i18n.changeLanguage("zh-CN");
    const quotaState: QuotaState = {
      status: "error",
      items: [],
      error: "upstream http 401",
      errorCode: "unauthorized",
    };

    render(<AuthFileStatusAlert quotaState={quotaState} file={{ name: "codex.json" } as AuthFileItem} />);

    const alert = screen.getByTestId("auth-file-detail-status-alert");
    expect(alert).toHaveAttribute("data-error-source", "probe");
    expect(alert.textContent).toContain("最近一次状态探测失败");
  });

  test("labels runtime status_message separately from status probe failures", async () => {
    await i18n.changeLanguage("zh-CN");
    const file = {
      name: "codex.json",
      status: "error",
      status_message: "size must be WIDTHxHEIGHT using positive integers",
    } as AuthFileItem;

    render(<AuthFileStatusAlert quotaState={{ status: "success", items: [] }} file={file} />);

    const alert = screen.getByTestId("auth-file-detail-status-alert");
    expect(alert).toHaveAttribute("data-error-source", "runtime");
    expect(alert.textContent).toContain("最近一次运行状态异常");
    expect(alert.textContent).not.toContain("最近一次状态探测失败");
    expect(alert.textContent).toContain("size must be WIDTHxHEIGHT using positive integers");
  });

  test("prefers probe classification when both quotaState error and file.status_message exist", async () => {
    await i18n.changeLanguage("zh-CN");
    const quotaState: QuotaState = {
      status: "error",
      items: [],
      error: "upstream http 401",
      errorCode: "unauthorized",
    };
    const file = {
      name: "codex.json",
      status: "error",
      status_message: "stale runtime error",
    } as AuthFileItem;

    render(<AuthFileStatusAlert quotaState={quotaState} file={file} />);

    const alert = screen.getByTestId("auth-file-detail-status-alert");
    expect(alert).toHaveAttribute("data-error-source", "probe");
    expect(alert.textContent).toContain("最近一次状态探测失败");
    expect(alert.textContent).not.toContain("stale runtime error");
  });

  test("falls back to runtime alert when quotaState.error is whitespace only", async () => {
    await i18n.changeLanguage("zh-CN");
    const quotaState: QuotaState = {
      status: "success",
      items: [],
      error: "   ",
    };
    const file = {
      name: "codex.json",
      status: "error",
      status_message: "runtime failure message",
    } as AuthFileItem;

    render(<AuthFileStatusAlert quotaState={quotaState} file={file} />);

    const alert = screen.getByTestId("auth-file-detail-status-alert");
    expect(alert).toHaveAttribute("data-error-source", "runtime");
    expect(alert.textContent).toContain("最近一次运行状态异常");
    expect(alert.textContent).toContain("runtime failure message");
  });
});
