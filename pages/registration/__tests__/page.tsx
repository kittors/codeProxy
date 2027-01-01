import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ApiClientError } from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { RegistrationPage } from "../RegistrationPage";

export const WAIT = { timeout: 5000 };

export const renderPage = (query = "") =>
  render(
    <MemoryRouter initialEntries={[`/access/registration${query}`]}>
      <ThemeProvider>
        <ToastProvider>
          <RegistrationPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

export const toggle = (name: string) => screen.findByRole("switch", { name }, WAIT);

/** 收起来的内容退场时还在页面上，只是碰不到；这里按碰不碰得到来断言。 */
export const reachable = (node: HTMLElement | null): boolean =>
  node !== null && node.closest("[inert]") === null;

/** 后端按约定的格式拒绝。 */
export const refused = (status: number, code: string, details: Record<string, unknown> = {}) =>
  new ApiClientError({
    message: code,
    status,
    payload: { error: { code, message: code, details } },
  });
