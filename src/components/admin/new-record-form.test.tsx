import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the save of the new record.
const createRecordAction = vi.fn();
vi.mock("@/app/admin/(frame)/[kind]/new-record-action", () => ({ createRecordAction: (input: unknown) => createRecordAction(input) }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }), usePathname: () => "/admin/works", useSearchParams: () => new URLSearchParams("new=1") }));

import { NewRecordForm } from "@/components/admin/new-record-form";

// HSA-401, HSA-472: the "+ New …" form of the catalogue. It names what the save does, refuses a blank
// name before it asks, and opens the new record's editor after a save.

beforeEach(() => {
  createRecordAction.mockReset();
  push.mockReset();
});
afterEach(cleanup);

describe("the new record form", () => {
  it("says the new record starts public, as every new record does", () => {
    render(<NewRecordForm kind="band" word="band" editorPath="/admin/bands" recent={[]} />);
    expect(screen.getByText(/The new band starts public, as every new record does\./)).toBeTruthy();
  });

  it("asks for a title for a song and a name for a band, and refuses a blank one without a save", () => {
    render(<NewRecordForm kind="work" word="song" editorPath="/admin/works" recent={[]} />);
    expect(screen.getByRole("textbox", { name: "Title" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save the new song" }));
    expect(screen.getByRole("alert").textContent).toContain("Give the title.");
    expect(createRecordAction).not.toHaveBeenCalled();
    cleanup();
    render(<NewRecordForm kind="band" word="band" editorPath="/admin/bands" recent={[]} />);
    expect(screen.getByRole("textbox", { name: "Name" })).toBeTruthy();
  });

  it("starts with the name the list's search gave", () => {
    render(<NewRecordForm kind="band" word="band" editorPath="/admin/bands" recent={[]} initialName="Invented Nobody" />);
    expect((screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement).value).toBe("Invented Nobody");
  });

  it("sends the name with the chosen evidence, and opens the new record's editor", async () => {
    createRecordAction.mockResolvedValue({ ok: true, data: { status: "saved", recordId: 77, changesetId: 3 } });
    render(<NewRecordForm kind="band" word="band" editorPath="/admin/bands" recent={[]} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Invented Band" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the new band" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/bands/77"));
    expect(createRecordAction).toHaveBeenCalledWith({ kind: "band", name: "Invented Band", evidence: { ownKnowledge: true } });
  });

  it("shows the save's refusal in the form and stays", async () => {
    createRecordAction.mockResolvedValue({ ok: true, data: { status: "blocked", messages: ["Invented refusal."] } });
    render(<NewRecordForm kind="band" word="band" editorPath="/admin/bands" recent={[]} initialName="Invented Band" />);
    fireEvent.click(screen.getByRole("button", { name: "Save the new band" }));
    await screen.findByText("Invented refusal.");
    expect(push).not.toHaveBeenCalled();
  });
});
