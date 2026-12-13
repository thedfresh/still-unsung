import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the pickers of the cite form search through it.
vi.mock("@/app/admin/picker-action", () => ({
  searchPickerAction: vi.fn().mockResolvedValue({ ok: true, data: [] }),
  searchRecordingsAction: vi.fn().mockResolvedValue({ ok: true, data: [] }),
  sourceExistsAction: vi.fn().mockResolvedValue({ ok: true, data: true }),
}));
import { sourceExistsAction } from "@/app/admin/picker-action";

import { CiteMark } from "@/components/admin/citations/cite-mark";
import { SourceInHandProvider, SourceStrip } from "@/components/admin/citations/source-in-hand";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";
import type { PanelCitation } from "@/lib/citations/cite";

// HSA-501: the cite popover and the source in hand. Invented data only.

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

const stored: PanelCitation = { key: "cite-1", id: 1, rev: 0, aspect: "SHOW_DATE", sourceId: 9, recordingId: null, contributorId: null, label: 'source "Stored Flyer"', sourceTitle: "Stored Flyer", place: "p. 1", citedOn: "", excerpt: "", note: "", removed: false };

function mark(onAdd = vi.fn(), citations: PanelCitation[] = [], pending = false) {
  return (
    <SourceInHandProvider>
      <SourceStrip />
      <CiteMark name="the show" aspect="SHOW_DATE" citations={citations} evidence={OWN_KNOWLEDGE} recent={[]} recordings={[]} pending={pending} onAdd={onAdd} onEdit={() => {}} onRemove={() => {}} />
    </SourceInHandProvider>
  );
}

describe("the cite popover", () => {
  it("opens the one cite form by the fact, moves focus in, and Escape closes it back to the mark", async () => {
    render(mark());
    const button = screen.getByRole("button", { name: "Cite the date of the show" });
    fireEvent.click(button);
    const popover = screen.getByRole("dialog", { name: "Cite the date of the show" });
    expect(popover.getAttribute("aria-modal")).toBeNull();
    expect(popover.closest("dialog")).toBeNull();
    await waitFor(() => expect(popover.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(popover, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("closes with its × button, in its top-right corner, named by its title", () => {
    render(mark());
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show" }));
    const close = screen.getByRole("button", { name: /^Close: / });
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toBe(close.getAttribute("aria-label")?.replace(/^Close: /, ""));
    expect(close.className).toContain("absolute right-1 top-1");
    fireEvent.click(close);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the source in hand", () => {
  it("shows no strip and cites by the form while no source is in hand", () => {
    render(mark());
    expect(screen.queryByText(/Citing:/)).toBeNull();
    expect(screen.getByRole("button", { name: "Cite the date of the show" })).toBeTruthy();
  });

  it("shows the blue strip, cites the source in one click with the last page, and stops", async () => {
    sessionStorage.setItem("su-source-in-hand", JSON.stringify({ sourceId: 4, title: "Invented Notebook", place: "p. 12", excerpt: "a line", note: "" }));
    const onAdd = vi.fn();
    render(mark(onAdd));
    expect(await screen.findByText("Invented Notebook")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Citing: Invented Notebook");
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onAdd).toHaveBeenCalledWith("SHOW_DATE", expect.objectContaining({ by: expect.objectContaining({ sourceId: 4, sourceTitle: "Invented Notebook" }), place: "p. 12", excerpt: "a line" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop citing it" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(sessionStorage.getItem("su-source-in-hand")).toBeNull();
    expect(screen.getByRole("button", { name: "Cite the date of the show" })).toBeTruthy();
  });

  it("clears the hand and says so when the source is gone, and adds nothing", async () => {
    sessionStorage.setItem("su-source-in-hand", JSON.stringify({ sourceId: 4, title: "Invented Notebook", place: "", excerpt: "", note: "" }));
    vi.mocked(sourceExistsAction).mockResolvedValueOnce({ ok: true, data: false });
    const onAdd = vi.fn();
    render(mark(onAdd));
    await screen.findByText("Invented Notebook");
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }));
    expect((await screen.findByRole("alert")).textContent).toContain("no longer exists");
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
    expect(sessionStorage.getItem("su-source-in-hand")).toBeNull();
  });

  it("blocks the one-click cite while a save is pending", async () => {
    sessionStorage.setItem("su-source-in-hand", JSON.stringify({ sourceId: 4, title: "Invented Notebook", place: "", excerpt: "", note: "" }));
    const onAdd = vi.fn();
    render(mark(onAdd, [], true));
    await screen.findByText("Invented Notebook");
    const button = screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("opens the popover, not a one-click cite, on a fact that is already cited", async () => {
    sessionStorage.setItem("su-source-in-hand", JSON.stringify({ sourceId: 4, title: "Invented Notebook", place: "", excerpt: "", note: "" }));
    const onAdd = vi.fn();
    render(mark(onAdd, [stored]));
    await screen.findByText("Invented Notebook");
    fireEvent.click(screen.getByRole("button", { name: /^Cited 1: / }));
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("offers to keep a source in hand in the cite form", () => {
    render(mark());
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show" }));
    expect(screen.getByRole("checkbox", { name: "Keep this source in hand" })).toBeTruthy();
  });
});
