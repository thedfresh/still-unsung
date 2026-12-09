import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { UserRemove } from "@/components/admin/user-remove";
import { KEEP_USER_WORDS, REMOVE_USER_NOTE, removeUserTitleWords, removeUserWords } from "@/lib/data/wording/record-delete";

// HSA-402, HSA-472: the trash icon of a user opens a confirm step, as every delete in the admin does.
// Only the "Remove …" button inside the modal sends the form. It replaces the browser test of the
// settings pages. The removal itself is in `tests/db/write-roles.test.ts`.

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterEach(cleanup);

const EMAIL = "invented.user@example.test";

describe("removing a user", () => {
  it("asks first: the icon opens the modal, and nothing is sent", () => {
    const action = vi.fn(async () => {});
    render(<UserRemove userId="u1" email={EMAIL} action={action} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: removeUserWords(EMAIL) }));
    const dialog = screen.getByRole("dialog", { name: removeUserTitleWords(EMAIL) });
    expect(within(dialog).getByText(REMOVE_USER_NOTE)).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("closes with the keep button, and sends nothing", () => {
    const action = vi.fn(async () => {});
    render(<UserRemove userId="u1" email={EMAIL} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: removeUserWords(EMAIL) }));
    fireEvent.click(screen.getByRole("button", { name: KEEP_USER_WORDS }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("sends the user's ID only from the Remove button inside the modal", () => {
    render(<UserRemove userId="u1" email={EMAIL} action={async () => {}} />);
    fireEvent.click(screen.getByRole("button", { name: removeUserWords(EMAIL) }));
    const dialog = screen.getByRole("dialog");
    const form = dialog.querySelector("form")!;
    expect((form.querySelector("input[name=userId]") as HTMLInputElement).value).toBe("u1");
    const remove = within(dialog).getByRole("button", { name: removeUserWords(EMAIL) });
    expect(remove.getAttribute("type")).toBe("submit");
    expect(form.contains(remove)).toBe(true);
  });
});
