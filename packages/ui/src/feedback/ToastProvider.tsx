import { createContext, type PropsWithChildren, use, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  formatStructuredError,
  resolveStructuredErrorCode,
  sanitizeClientErrorText,
} from "@code-proxy/domain";
import { ConfirmHost } from "../overlays/confirmDialog";
import { Toaster } from "./Toaster";
import { toast, type ToastAction } from "./toastStore";

type ToastType = "success" | "error" | "info" | "warning";

/** 超过这个长度（或含换行）的消息改放在描述里，标题换成类型名，避免单行胶囊被撑爆。 */
const MAX_TOAST_TITLE_CHARACTERS = 48;

const LEGACY_GENERIC_TOAST_ERRORS = new Set([
  "bad url",
  "invalid url",
  "invalid test_url",
  "invalid body",
  "invalid_body",
  "failed to read body",
  "failed to build proxy transport",
  "failed to generate authorization url",
  "upstream status probe failed",
  "upstream probe failed",
  "probe_failed",
  "request_failed",
]);

const shouldUseDescriptionBody = (message: string) =>
  message.includes("\n") || message.length > MAX_TOAST_TITLE_CHARACTERS;

interface ToastContextState {
  notify: (input: {
    type?: ToastType;
    title?: string;
    message: string;
    duration?: number;
    action?: ToastAction;
  }) => void;
}

const ToastContext = createContext<ToastContextState | null>(null);

export function ToastProvider({ children }: PropsWithChildren) {
  const { t, i18n } = useTranslation();
  const notify = useCallback(
    (input: {
      type?: ToastType;
      title?: string;
      message: string;
      duration?: number;
      action?: ToastAction;
    }) => {
      const type = input.type ?? "info";
      let displayMessage = input.message;
      if (type === "error") {
        // 全局错误 Toast 兜底脱敏，防止任何页面漏过凭据或把笼统英文直接弹给用户。
        displayMessage = sanitizeClientErrorText(input.message);
        const lowered = displayMessage.toLowerCase();
        if (
          LEGACY_GENERIC_TOAST_ERRORS.has(lowered) &&
          i18n?.isInitialized &&
          i18n.exists("structured_errors.fallback.title")
        ) {
          const code = resolveStructuredErrorCode({ message: displayMessage });
          displayMessage = formatStructuredError(t, { code, message: displayMessage }).summary;
        }
      }

      const defaultTitles: Record<ToastType, string> = {
        success: "Success",
        error: "Error",
        warning: "Warning",
        info: "Info",
      };
      const title =
        input.title ??
        (shouldUseDescriptionBody(displayMessage) ? defaultTitles[type] : displayMessage);

      toast[type](title, {
        duration: input.duration ?? 1500,
        description: input.title || title !== displayMessage ? displayMessage : undefined,
        action: input.action,
      });
    },
    [i18n, t],
  );

  const value = useMemo<ToastContextState>(() => ({ notify }), [notify]);

  return (
    <ToastContext value={value}>
      <Toaster />
      {/* confirmDialog() 的渲染宿主：和提示条一样全局只挂一个。 */}
      <ConfirmHost />
      {children}
    </ToastContext>
  );
}

export const useToast = (): ToastContextState => {
  const context = use(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return context;
};
