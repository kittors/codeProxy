import type { ComponentProps } from "react";
import type { PortalLoginResult } from "@code-proxy/api-client";
import { PortalLanding } from "../components/PortalLanding";
import { PortalLoginForm } from "../components/PortalLoginForm";
import { useSignup } from "./useSignup";

/** 没登录时的整页：登录，后台开放注册时也能在同一箱水里注册。 */
export function PortalEntry({
  onRegistered,
  ...login
}: Omit<ComponentProps<typeof PortalLoginForm>, "signup"> & {
  onRegistered: (session: PortalLoginResult) => void;
}) {
  const signup = useSignup(onRegistered);
  return (
    <PortalLanding joining={signup.on}>
      <PortalLoginForm {...login} signup={signup} />
    </PortalLanding>
  );
}
