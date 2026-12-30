import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { Select } from "../../primitives/Select";
import { TextInput } from "../../primitives/Input";
import { ConfirmModal } from "../ConfirmModal";
import { Drawer } from "../Drawer";
import { ImagePreviewOverlay } from "../ImagePreviewOverlay";
import { Modal } from "../Modal";
import { Icon } from "satin-ui/react";
import i18n from "@code-proxy/i18n";

/** 弹窗用原生 `<dialog>` 自身接管 `::backdrop` 点击；抽屉用独立的 `[data-overlay-backdrop]`。 */
const modalBackdrop = () => document.querySelector<HTMLDialogElement>("dialog[data-modal-dialog]")!;
const drawerBackdrop = () => document.querySelector<HTMLButtonElement>("[data-overlay-backdrop]")!;

describe("Modal keyboard and dismissal", () => {
  test("Escape closes only the topmost of two nested dialogs", async () => {
    const outerClose = vi.fn();
    const innerClose = vi.fn();
    render(
      <>
        <Modal open title="Outer" onClose={outerClose}>
          outer body
        </Modal>
        <Modal open title="Inner" onClose={innerClose}>
          inner body
        </Modal>
      </>,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(innerClose).toHaveBeenCalledTimes(1);
    expect(outerClose).not.toHaveBeenCalled();
  });

  test("a dialog opened from another one takes its place, and gives it back", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [inner, setInner] = useState(false);
      const [asking, setAsking] = useState(false);
      return (
        <>
          <Modal open title="Manage keys" onClose={() => {}}>
            <TextInput aria-label="Search" />
            <button type="button" onClick={() => setInner(true)}>
              Edit
            </button>
          </Modal>
          <Modal open={inner} title="Edit key" onClose={() => setInner(false)}>
            <button type="button" onClick={() => setAsking(true)}>
              Delete
            </button>
          </Modal>
          <ConfirmModal open={asking} title="Delete it?" description="" confirmText="Delete" onConfirm={() => {}} onClose={() => setAsking(false)} />
        </>
      );
    }
    render(<Harness />);
    const dialog = (name: string) => screen.getByRole("dialog", { name });
    const covered = () => ["Manage keys", "Edit key"].filter((name) => dialog(name).hasAttribute("data-covered"));

    await user.type(within(dialog("Manage keys")).getByRole("textbox", { name: "Search" }), "laptop");
    expect(dialog("Manage keys")).not.toHaveAttribute("data-nested");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(covered()).toEqual(["Manage keys"]);
    expect(dialog("Edit key")).toHaveAttribute("data-nested");

    // 三层也只露一层；确认框不写「返回」，它有取消。
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(covered()).toEqual(["Manage keys", "Edit key"]);
    expect(within(dialog("Delete it?")).queryByRole("button", { name: /Back to/ })).toBeNull();
    await user.click(within(dialog("Delete it?")).getByRole("button", { name: i18n.t("common.cancel") }));
    expect(covered()).toEqual(["Manage keys"]);

    await user.click(within(dialog("Edit key")).getByRole("button", { name: i18n.t("common.back_to", { name: "Manage keys" }) }));
    expect(dialog("Manage keys")).not.toHaveAttribute("data-covered");
    expect(within(dialog("Manage keys")).getByRole("textbox", { name: "Search" })).toHaveValue("laptop");
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus());
  });

  test("Escape with a dropdown open only closes the dropdown, and dropdown mounts inside modal Top Layer host", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    function Harness() {
      const [value, setValue] = useState("a");
      return (
        <Modal open title="With select" onClose={onClose}>
          <Select
            aria-label="Fruit"
            value={value}
            onChange={setValue}
            options={[
              { value: "a", label: "Apple" },
              { value: "b", label: "Banana" },
            ]}
          />
        </Modal>
      );
    }
    render(<Harness />);

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    const bananaOption = await screen.findByRole("option", { name: "Banana" });
    expect(bananaOption).toBeInTheDocument();
    // 弹窗内 Select 必须挂进当前 <dialog> 的 Top Layer 宿主，避免被原生 showModal() 遮挡。
    const dialog = modalBackdrop();
    const portalHost = dialog.querySelector("[data-modal-portal-host]");
    expect(portalHost).not.toBeNull();
    expect(portalHost?.contains(bananaOption)).toBe(true);

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("option", { name: "Banana" })).toBeNull());

    // 下拉已经收起，再按一次 Esc 才关闭弹窗。
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("clicking the backdrop closes an untouched dialog", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Plain" onClose={onClose}>
        <TextInput aria-label="Name" />
      </Modal>,
    );
    fireEvent.click(modalBackdrop());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("after typing, the backdrop nudges instead of closing; the close button still works", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open title="Form" onClose={onClose}>
        <TextInput aria-label="Name" />
      </Modal>,
    );
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Ada");
    fireEvent.click(modalBackdrop());
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveAttribute("data-nudging", "true"));

    // Esc 是明确的关闭意图：没有显式 dirty 时照常关闭。
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /close|关闭/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test("an explicitly dirty dialog also ignores Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Dirty" dirty onClose={onClose}>
        body
      </Modal>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(modalBackdrop());
    expect(onClose).not.toHaveBeenCalled();
  });

  test("a non-closable dialog hides the close button and reports blocked dismissals", () => {
    const onClose = vi.fn();
    const onBlockedClose = vi.fn();
    render(
      <Modal open title="Forced" closable={false} onBlockedClose={onBlockedClose} onClose={onClose}>
        body
      </Modal>,
    );
    expect(screen.queryByRole("button", { name: /close|关闭/i })).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(modalBackdrop());
    expect(onClose).not.toHaveBeenCalled();
    expect(onBlockedClose).toHaveBeenCalledTimes(2);
  });

  test("supports Satin header dragging and double-click reset", () => {
    render(
      <Modal open title="Draggable" onClose={() => undefined}>
        body
      </Modal>,
    );
    const dialog = modalBackdrop();
    const header = dialog.querySelector<HTMLElement>(".sn-hd")!;
    expect(header).not.toBeNull();

    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
      left: 300,
      top: 200,
      right: 700,
      bottom: 500,
      width: 400,
      height: 300,
      x: 300,
      y: 200,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(header, { button: 0, pointerId: 1, clientX: 350, clientY: 220 });
    fireEvent.pointerMove(dialog, { pointerId: 1, clientX: 430, clientY: 260 });
    expect(dialog).toHaveClass("sn-dragging");
    expect(dialog.style.translate).toBe("80px 40px");

    fireEvent.pointerUp(dialog, { pointerId: 1, clientX: 430, clientY: 260 });
    expect(dialog).not.toHaveClass("sn-dragging");

    fireEvent.doubleClick(header);
    expect(dialog.style.translate).toBe("");
  });

  test("focuses the first field on open and returns focus to the trigger on close", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Modal open={open} title="Create" onClose={() => setOpen(false)}>
            <TextInput aria-label="Display name" />
          </Modal>
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Open" });
    await user.click(trigger);
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Display name" })).toHaveFocus(),
    );

    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  test("Tab wraps inside the dialog", async () => {
    const user = userEvent.setup();
    render(
      <Modal open title="Wrap" onClose={() => undefined} footer={<button type="button">Save</button>}>
        <TextInput aria-label="First" />
      </Modal>,
    );
    const first = screen.getByRole("textbox", { name: "First" });
    await waitFor(() => expect(first).toHaveFocus());
    await user.tab();
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
    await user.tab();
    // 关闭按钮在头部、是面板里第一个可聚焦元素：从最后一个 Tab 出去回到它。
    expect(screen.getByRole("button", { name: /close|关闭/i })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
  });

  test("Cmd/Ctrl + Enter runs the submit shortcut", () => {
    const onSubmit = vi.fn();
    render(
      <Modal open title="Shortcut" onSubmitShortcut={onSubmit} onClose={() => undefined}>
        body
      </Modal>,
    );
    fireEvent.keyDown(window, { key: "Enter", metaKey: true });
    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  test("renders the icon tile and links the description", () => {
    render(
      <Modal
        open
        title="Create user"
        description="They can sign in right away."
        icon={<svg data-testid="icon" />}
        onClose={() => undefined}
      >
        body
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Create user" });
    expect(dialog).toHaveAccessibleDescription("They can sign in right away.");
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  test("maps size tiers to fixed integer widths and hides decorative header icons", () => {
    const cases = [
      ["sm", "max-w-[400px]"],
      ["md", "max-w-[560px]"],
      ["lg", "max-w-[720px]"],
      ["xl", "max-w-[960px]"],
    ] as const;
    for (const [size, cls] of cases) {
      const { unmount } = render(
        <Modal
          open
          size={size}
          title={`Size ${size}`}
          icon={<Icon name="info" size={20} />}
          onClose={() => undefined}
        >
          body
        </Modal>,
      );
      const dialog = screen.getByRole("dialog", { name: `Size ${size}` });
      expect(dialog).toHaveClass(cls);
      expect(dialog.querySelector(".sn-hd h2 svg.sn-ic")).toBeNull();
      unmount();
    }
  });

  test("snaps dialog center position to integer pixels on open", () => {
    const origInnerWidth = window.innerWidth;
    const origInnerHeight = window.innerHeight;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1281 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 721 });
    const origW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    const origH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 560 });
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 300 });
    try {
      render(
        <Modal open size="md" title="Centered" onClose={() => undefined}>
          body
        </Modal>,
      );
      const dialog = modalBackdrop();
      expect(dialog.style.left).toBe("361px");
      expect(dialog.style.top).toBe("211px");
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: origInnerWidth });
      Object.defineProperty(window, "innerHeight", { configurable: true, value: origInnerHeight });
      if (origW) Object.defineProperty(HTMLElement.prototype, "offsetWidth", origW);
      if (origH) Object.defineProperty(HTMLElement.prototype, "offsetHeight", origH);
    }
  });
});

describe("ConfirmModal", () => {
  test("shows the subject and consequences and gates on the typed phrase", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <ConfirmModal
        open
        title="Delete tenant"
        description="This cannot be undone."
        subject={<strong>acme-prod</strong>}
        consequences={["All keys stop working", "Usage history is removed"]}
        confirmPhrase="acme-prod"
        confirmText="Delete"
        onConfirm={onConfirm}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByText("acme-prod", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("All keys stop working")).toBeInTheDocument();

    const confirm = screen.getByRole("button", { name: "Delete" });
    expect(confirm).toBeDisabled();
    const input = screen.getByRole("textbox");
    await user.type(input, "acme-pro");
    expect(confirm).toBeDisabled();
    await user.type(input, "d{Enter}");
    expect(confirm).toBeEnabled();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("a plain confirm does not auto-focus the destructive button", async () => {
    render(
      <ConfirmModal
        open
        title="Remove"
        description="Remove it?"
        confirmText="Remove"
        cancelText="Cancel"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByRole("button", { name: "Remove" })).not.toHaveFocus();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel).toHaveClass("sn-btn");
    expect(cancel).not.toHaveClass("sn-ghost");
    expect(cancel.closest("[data-slot='overlay-footer']")).not.toBeNull();
  });
});

describe("Drawer dismissal", () => {
  test("after typing, the backdrop nudges instead of closing; Escape and the close button still work", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Drawer open title="Menu" onClose={onClose}>
        <TextInput aria-label="Code" />
      </Drawer>,
    );
    fireEvent.click(drawerBackdrop());
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.type(screen.getByRole("textbox", { name: "Code" }), "system.config");
    fireEvent.click(drawerBackdrop());
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveAttribute("data-nudging", "true"));

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: /close|关闭/i }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  test("an explicitly dirty drawer also ignores Escape", () => {
    const onClose = vi.fn();
    const onBlockedClose = vi.fn();
    render(
      <Drawer open title="Menu" dirty onBlockedClose={onBlockedClose} onClose={onClose}>
        body
      </Drawer>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(drawerBackdrop());
    expect(onClose).not.toHaveBeenCalled();
    expect(onBlockedClose).toHaveBeenCalledTimes(2);
  });
});

describe("ImagePreviewOverlay inside a dialog", () => {
  test("Escape closes only the preview, and focus returns to the image that opened it", async () => {
    const user = userEvent.setup();
    const onDialogClose = vi.fn();
    function Harness() {
      const [preview, setPreview] = useState(false);
      return (
        <Modal open title="Log content" onClose={onDialogClose}>
          <button type="button" onClick={() => setPreview(true)}>
            Open image
          </button>
          <ImagePreviewOverlay
            open={preview}
            imageSrc="data:image/png;base64,iVBORw0KGgo="
            imageAlt="Generated"
            title="Preview"
            onClose={() => setPreview(false)}
          />
        </Modal>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Open image" });
    await user.click(trigger);
    const previewDialog = screen.getByRole("dialog", { name: "Preview" });
    expect(previewDialog).toBeInTheDocument();
    expect(previewDialog.tagName).toBe("DIALOG");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Preview" })).toBeNull());
    expect(onDialogClose).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger).toHaveFocus());

    // 预览关了之后，Esc 又归弹窗管。
    await user.keyboard("{Escape}");
    expect(onDialogClose).toHaveBeenCalledTimes(1);
  });
});
