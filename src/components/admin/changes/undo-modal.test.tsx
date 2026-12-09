import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answers are the edge: the trial run of the undo and the undo itself.
const checkUndoAction = vi.fn();
const undoInPlaceAction = vi.fn();
vi.mock("@/app/admin/(frame)/changes/undo-action", () => ({
  checkUndoAction: (input: unknown) => checkUndoAction(input),
  undoInPlaceAction: (input: unknown) => undoInPlaceAction(input),
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

import { UndoModal } from "@/components/admin/changes/undo-modal";

// HSA-438, HSA-472: Undo asks in the modal, and Cancel leaves the change as it is.

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
beforeEach(() => {
  checkUndoAction.mockReset().mockResolvedValue({ ok: true, data: [] });
  undoInPlaceAction.mockReset();
  push.mockReset();
});
afterEach(cleanup);

describe("the undo modal", () => {
  it("asks to confirm, and Cancel closes it without an undo", async () => {
    render(<UndoModal id={42} />);
    fireEvent.click(screen.getByRole("button", { name: /^Undo\s*change 42$/ }));
    await screen.findByRole("dialog", { name: /^Undo\s*change 42$/ });
    expect(screen.getByRole("button", { name: "Confirm undo of change 42" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(undoInPlaceAction).not.toHaveBeenCalled();
  });

  it("undoes the change on Confirm, and opens the undo in the log", async () => {
    undoInPlaceAction.mockResolvedValue({ ok: true, data: { status: "undone", changesetId: 43 } });
    render(<UndoModal id={42} />);
    fireEvent.click(screen.getByRole("button", { name: /^Undo\s*change 42$/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm undo of change 42" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/changes?change=43"));
    expect(undoInPlaceAction).toHaveBeenCalledWith({ changesetId: 42 });
  });

  it("shows a refusal in plain words, with Close and no Confirm", async () => {
    checkUndoAction.mockResolvedValue({ ok: true, data: ["A later change touched this record."] });
    render(<UndoModal id={42} />);
    fireEvent.click(screen.getByRole("button", { name: /^Undo\s*change 42$/ }));
    await screen.findByText("A later change touched this record.");
    expect(screen.queryByRole("button", { name: "Confirm undo of change 42" })).toBeNull();
    fireEvent.click(screen.getByText("Close", { selector: "button:not([aria-label])" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
