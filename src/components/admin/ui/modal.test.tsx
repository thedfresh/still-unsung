import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Modal } from "@/components/admin/ui/modal";

// HSA-408, HSA-472: the one frame of the admin's overlays. jsdom has no native dialog, so the test
// gives it showModal and close as a browser does; the cancel event is the Escape key.

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(cleanup);

const dialog = () => document.querySelector("dialog")!;
const escape = () => fireEvent(dialog(), new Event("cancel", { cancelable: true }));

describe("the modal", () => {
  it("fits the visible height, and keeps its title and actions in view while a long body scrolls", () => {
    render(
      <Modal title="Review the changes" onClose={() => {}} actions={<button type="button" data-autofocus>Save</button>}>
        <p>A long preview</p>
      </Modal>,
    );
    // dvh, not vh: on an iPad, vh counts the space under Safari's bars, and the foot was out of reach.
    expect(dialog().className).toContain("max-h-[90dvh]");
    expect(dialog().className).toContain("overflow-y-auto");
    expect(document.querySelector("[data-modal-head]")!.className).toContain("sticky");
    const actions = document.querySelector("[data-modal-actions]")!;
    expect(actions.className).toContain("sticky");
    expect(actions.contains(screen.getByRole("button", { name: "Save" }))).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save" }));
  });

  it("opens with its title and its body, and focuses the control marked data-autofocus", () => {
    render(
      <Modal title="Review the changes" onClose={() => {}}>
        <input aria-label="First field" />
        <button type="button" data-autofocus>
          Main action
        </button>
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Review the changes" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Main action" }));
  });

  it("closes with the × Close button and with Escape, and keeps the dialog open on Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal title="Test" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close: Test" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    const prevented = !fireEvent(dialog(), new Event("cancel", { cancelable: true }));
    // The owner decides: Escape never closes the native dialog by itself.
    expect(prevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("does not close while busy: the × is disabled and Escape does nothing", () => {
    const onClose = vi.fn();
    render(
      <Modal title="Test" onClose={onClose} busy>
        <p>Body</p>
      </Modal>,
    );
    expect((screen.getByRole("button", { name: "Close: Test" }) as HTMLButtonElement).disabled).toBe(true);
    escape();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens again when the browser closes the dialog while busy, so a save's errors are never hidden", () => {
    const onClose = vi.fn();
    render(
      <Modal title="Test" onClose={onClose} busy>
        <p>Body</p>
      </Modal>,
    );
    dialog().close();
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("tells the owner when the browser closes the dialog while it is not busy", () => {
    const onClose = vi.fn();
    render(
      <Modal title="Test" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    dialog().close();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("returns the focus to the button that opened it when it unmounts", () => {
    function Owner() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Opener
          </button>
          {open ? (
            <Modal title="Test" onClose={() => setOpen(false)}>
              <button type="button" data-autofocus>
                Inside
              </button>
            </Modal>
          ) : null}
        </>
      );
    }
    render(<Owner />);
    const opener = screen.getByRole("button", { name: "Opener" });
    fireEvent.click(opener);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Inside" }));
    fireEvent.click(screen.getByRole("button", { name: "Close: Test" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
