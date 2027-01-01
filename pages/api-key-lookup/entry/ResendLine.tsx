import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Swap } from "@features/portal-desk";
import { CODE_LENGTH, type SignupFlow } from "./useSignup";

/**
 * 验证码下面的那一行：几秒后能重发，到时间变成可以点的「重新发送」；没连上服务器、数字还留着时是
 * 「再试一次」。填满就自动校验，所以这一步没有主按钮。
 */
export function ResendLine({
  flow,
  codeRef,
}: {
  flow: SignupFlow;
  codeRef: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const idle = flow.codeState === "idle";
  const says =
    idle && flow.busy
      ? "sending"
      : idle && flow.code.length === CODE_LENGTH
        ? "retry"
        : flow.resendIn > 0
          ? "wait"
          : "resend";
  return (
    <p className="dk-line">
      <Swap id={says}>
        {says === "wait" ? t("portal_desk.signup.resend_in", { count: flow.resendIn }) : null}
        {says === "sending" ? t("portal_desk.signup.resending") : null}
        {says === "retry" ? (
          // 是提交按钮，所以在格子里按回车也能再试。
          <button type="submit" className="dk-line-act">
            {t("portal_desk.signup.retry")}
          </button>
        ) : null}
        {says === "resend" ? (
          <>
            {t("portal_desk.signup.code_missing")}{" "}
            <button
              type="button"
              className="dk-line-act"
              onClick={() => {
                // 这个按钮点完就换掉了，光标送回格子里，不然键盘用户会丢了位置。
                codeRef.current?.focus({ preventScroll: true });
                flow.submit();
              }}
            >
              {t("portal_desk.signup.resend")}
            </button>
          </>
        ) : null}
      </Swap>
    </p>
  );
}
