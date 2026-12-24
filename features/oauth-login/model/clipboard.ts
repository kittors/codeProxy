/**
 * Whether a "paste" button can read the clipboard here.
 *
 * Browsers only expose navigator.clipboard on secure origins: HTTPS or
 * localhost. A panel served over plain HTTP on a LAN address or bare IP — a
 * common self-hosted setup — has no clipboard API at all, so reading is not
 * offered there (pressing ⌘V / Ctrl+V into the field still works everywhere).
 * Copying does work: use copyTextToClipboard from @code-proxy/ui.
 */
export const canReadClipboard = () =>
  typeof window !== "undefined" &&
  window.isSecureContext !== false &&
  typeof navigator !== "undefined" &&
  typeof navigator.clipboard?.readText === "function";
