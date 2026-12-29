import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { CurrentPasswordInput } from "../CurrentPasswordInput";

function Harness() {
  const [value, setValue] = useState("");
  return (
    <>
      <button>before</button>
      <CurrentPasswordInput
        aria-label="current"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </>
  );
}

describe("CurrentPasswordInput", () => {
  test("stays read-only while only the dialog has focused it, so nothing can fill it", () => {
    render(<Harness />);
    const field = screen.getByLabelText("current");
    field.focus();
    expect(field).toHaveAttribute("readonly");
    // 有些扩展不管只读，直接写值再派发事件。
    fireEvent.change(field, { target: { value: "Saved-By-Browser-1!" } });
    expect(field).toHaveValue("");
  });

  test("takes the very first key the user types without a click", async () => {
    render(<Harness />);
    const field = screen.getByLabelText("current");
    field.focus();
    await userEvent.keyboard("Typed-1!");
    expect(field).toHaveValue("Typed-1!");
  });

  test("tapping it unlocks it", () => {
    render(<Harness />);
    const field = screen.getByLabelText("current");
    fireEvent.pointerDown(field);
    expect(field).not.toHaveAttribute("readonly");
  });

  test("tabbing into it unlocks it before anything is typed", async () => {
    render(<Harness />);
    screen.getByRole("button", { name: "before" }).focus();
    await userEvent.tab();
    expect(screen.getByLabelText("current")).toHaveFocus();
    expect(screen.getByLabelText("current")).not.toHaveAttribute("readonly");
  });
});
