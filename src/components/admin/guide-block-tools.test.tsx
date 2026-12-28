import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

const searchRecordingsAction = vi.fn(async () => ({ ok: true, data: [{ id: 7, label: "SBD recording #7 of 1961-05-02" }] }));
const listenChoiceAction = vi.fn();
vi.mock("@/app/admin/picker-action", () => ({ searchRecordingsAction: () => searchRecordingsAction(), listenChoiceAction: (input: unknown) => listenChoiceAction(input) }));

import { GuideBlockTools } from "@/components/admin/guide-block-tools";

// jsdom has no native dialog.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterEach(cleanup);

async function pickAndAdd() {
  fireEvent.click(screen.getByRole("button", { name: "Add a recording" }));
  fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Search recording by show date" }), { target: { value: "1961-05-02" } });
  fireEvent.click(await screen.findByRole("option", { name: /1961-05-02/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add the recording" }));
}

it("puts a Listen block for the picked recording in the text", async () => {
  listenChoiceAction.mockResolvedValue({ ok: true, data: { show: "1961-05-02", item: "invented.item" } });
  const insert = vi.fn();
  render(<GuideBlockTools insert={insert} />);
  await pickAndAdd();
  await waitFor(() => expect(insert).toHaveBeenCalledWith(expect.stringContaining("```listen\n[[1961-05-02]] invented.item\n")));
  expect(listenChoiceAction).toHaveBeenCalledWith({ recordingId: 7 });
});

it("says why a recording cannot be played, and changes nothing", async () => {
  listenChoiceAction.mockResolvedValue({ ok: true, data: null });
  const insert = vi.fn();
  render(<GuideBlockTools insert={insert} />);
  await pickAndAdd();
  expect((await screen.findByRole("alert")).textContent).toContain("no Live Music Archive item");
  expect(insert).not.toHaveBeenCalled();
});
