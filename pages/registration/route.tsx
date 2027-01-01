import { preloadablePage } from "../preloadablePage";

const { Page, preload } = preloadablePage(() =>
  import("./RegistrationPage").then((m) => ({ default: m.RegistrationPage })),
);

export const registrationRoute = {
  path: "/access/registration",
  component: "registration",
  element: <Page />,
  auth: true,
  layout: "dashboard",
  nav: { labelKey: "shell.nav_registration" },
  requiredPermission: "end_users.read",
  preload,
};
