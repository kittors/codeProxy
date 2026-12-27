import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { DeskAvatar } from "../DeskAvatar";

const IDS = [
  "alice",
  "bob",
  "carol",
  "dave",
  "erin",
  "frank",
  "grace",
  "heidi",
  "ivan",
  "judy",
  "mallory",
  "niaj",
];

describe("DeskAvatar", () => {
  test("draws a person or a key, never a letter", () => {
    for (const kind of ["person", "key"] as const) {
      const { container, unmount } = render(<DeskAvatar id="alice" kind={kind} />);
      expect(container.textContent).toBe("");
      expect(container.querySelector("svg")).toBeInTheDocument();
      unmount();
    }
  });

  test("the same account always looks the same, and accounts look different from each other", () => {
    const draw = (id: string) => render(<DeskAvatar id={id} kind="person" />).container.innerHTML;
    expect(draw("alice")).toBe(draw("alice"));
    expect(new Set(IDS.map(draw)).size).toBeGreaterThan(IDS.length / 2);
  });
});
