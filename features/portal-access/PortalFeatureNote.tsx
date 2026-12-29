import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** 一行提示，后面可以跟一个去处理它的入口；只有入口时，整句就是链接。 */
export function PortalFeatureNote({
  tone = "muted",
  to,
  action,
  children,
}: {
  tone?: "muted" | "warn";
  to?: string;
  action?: string;
  children?: ReactNode;
}) {
  return (
    <p
      className={`mt-1 text-xs leading-5 ${tone === "warn" ? "text-amber-700 dark:text-amber-300" : "text-sn-label2"}`}
    >
      {children}
      {to && action ? (
        <>
          {children ? " " : null}
          <Link to={to} className="sn-link">
            {action}
          </Link>
        </>
      ) : null}
    </p>
  );
}
