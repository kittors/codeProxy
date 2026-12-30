import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import { forgetPortalLook, rememberPortalLook, usePortalLook } from "../portalLook";
import { useDeskSkin } from "../useDeskSkin";

const root = document.documentElement;
const STORE = "code-proxy-portal-look";

function Portal() {
  useDeskSkin();
  return <p>{usePortalLook().keys_view}</p>;
}

describe("portal look", () => {
  beforeEach(() => {
    localStorage.clear();
    forgetPortalLook();
  });

  test("a backend that never said how it looks leaves the page as it always was", () => {
    render(<Portal />);
    expect(screen.getByText("cards")).toBeInTheDocument();
    for (const name of ["density", "text", "width"])
      expect(root).not.toHaveAttribute(`data-portal-${name}`);
    act(() => rememberPortalLook(undefined));
    expect(root).not.toHaveAttribute("data-portal-density");
    expect(localStorage.getItem(STORE)).toBeNull();
  });

  test("an open page changes when the answer does, and takes the look off when it leaves", () => {
    const { unmount } = render(<Portal />);
    act(() =>
      rememberPortalLook({
        keys_view: "table",
        density: "compact",
        text_size: "large",
        width: "full",
      }),
    );
    expect(screen.getByText("table")).toBeInTheDocument();
    expect(root).toHaveAttribute("data-portal-density", "compact");
    expect(root).toHaveAttribute("data-portal-text", "large");
    expect(root).toHaveAttribute("data-portal-width", "full");
    unmount();
    // 后台和门户是同一个页面应用，走的时候不能把样子留给后台。
    for (const name of ["density", "text", "width"])
      expect(root).not.toHaveAttribute(`data-portal-${name}`);
  });

  test("the next visit starts with the look of the last one, and unknown choices fall back", () => {
    rememberPortalLook({ keys_view: "table", density: "compact" });
    forgetPortalLook();
    render(<Portal />);
    expect(screen.getByText("table")).toBeInTheDocument();
    expect(root).toHaveAttribute("data-portal-density", "compact");
    act(() => rememberPortalLook({ keys_view: "mosaic", density: "compact" }));
    expect(screen.getByText("cards")).toBeInTheDocument();
  });

  test("a broken record in the browser is not a broken page", () => {
    localStorage.setItem(STORE, "{");
    forgetPortalLook();
    render(<Portal />);
    expect(screen.getByText("cards")).toBeInTheDocument();
  });
});
