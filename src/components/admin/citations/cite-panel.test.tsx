import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import { Card, RecordShell } from "@/components/admin/ui/record-shell";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";
import type { PanelCitation } from "@/lib/citations/cite";

// HSA-539: citing takes over the right panel, with "Back" to the record; the source in hand is a
// blue bar with "Put it down". It replaces the cite popover's test (HSA-501). Invented data only.

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

const stored: PanelCitation = { key: "cite-1", id: 1, rev: 0, aspect: "SHOW_DATE", sourceId: 9, recordingId: null, contributorId: null, label: 'source "Stored Flyer"', sourceTitle: "Stored Flyer", place: "p. 1", citedOn: "", excerpt: "", note: "", removed: false };

const HAND = { sourceId: 4, title: "Invented Notebook", place: "p. 12", excerpt: "a line", note: "" };
const inHand = (hand: object = HAND) => sessionStorage.setItem("su-source-in-hand", JSON.stringify(hand));

/** A show's screen: the list card, and the panel with one card that holds a cite mark and the save bar. */
function screenOf(onAdd = vi.fn(), citations: PanelCitation[] = [], pending = false) {
  const mark = <CiteMark name="the show" aspect="SHOW_DATE" citations={citations} evidence={OWN_KNOWLEDGE} recent={[]} recordings={[]} pending={pending} onAdd={onAdd} onEdit={() => {}} onRemove={() => {}} stored={async (id) => ((await sourceExistsAction({ sourceId: id })) as { data: boolean }).data} />;
  return (
    <SourceInHandProvider>
      <SourceStrip />
      <RecordShell
        list={{ kind: "Comfort", name: "1978-03-17", summary: "", tone: "facts", about: { noun: "show", href: "/admin/shows/1" }, aboutSelected: true, children: <p>The setlist</p> }}
        panel={{
          context: "About this show",
          name: "1978-03-17",
          foot: <p>No unsaved changes</p>,
          children: (
            <Card id="when" title="When">
              <p>The date {mark}</p>
            </Card>
          ),
        }}
      />
    </SourceInHandProvider>
  );
}

const panel = () => document.querySelector<HTMLElement>("[data-cite-panel]");
const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

describe("the cite form in the right panel", () => {
  it("takes the place of the panel's cards, opens no popover, and Back brings the cards back", async () => {
    render(screenOf());
    const button = screen.getByRole("button", { name: "Cite the date of the show" });
    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
    const form = panel()!;
    expect(within(form).getByRole("heading", { name: "The date of the show" })).toBeTruthy();
    expect(within(form).getByText("Cite a fact")).toBeTruthy();
    expect(within(form).getByText("The citation joins the show's unsaved changes")).toBeTruthy();
    // The card and the save bar are gone; the list card stays.
    expect(screen.queryByRole("heading", { name: "When" })).toBeNull();
    expect(screen.getByText("No unsaved changes").closest("[hidden]")).not.toBeNull();
    expect(screen.getByText("The setlist").closest("[hidden]")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(within(form).getByRole("heading", { name: "The date of the show" })));
    fireEvent.click(within(form).getByRole("button", { name: "Back to the show" }));
    expect(panel()).toBeNull();
    expect(screen.getByRole("heading", { name: "When" })).toBeTruthy();
    expect(screen.getByText("No unsaved changes").closest("[hidden]")).toBeNull();
    await frame();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cite the date of the show" }));
  });

  it("closes on Escape and on Cancel, and adds nothing", () => {
    const onAdd = vi.fn();
    render(screenOf(onAdd));
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show" }));
    fireEvent.keyDown(panel()!, { key: "Escape" });
    expect(panel()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the new citation of the date of the show" }));
    expect(panel()).toBeNull();
    expect(screen.getByRole("heading", { name: "When" })).toBeTruthy();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("offers the three supports as chips, and lists the fact's citations in their own card", () => {
    render(screenOf(vi.fn(), [stored]));
    fireEvent.click(screen.getByRole("button", { name: /^Cited 1: / }));
    const form = panel()!;
    expect(within(form).getAllByRole("radio").map((r) => r.parentElement?.textContent)).toEqual(["A source", "A recording", "Someone told us"]);
    expect(within(form).getByRole("heading", { name: "Supported by" })).toBeTruthy();
    expect(within(form).getByRole("heading", { name: "Details, all optional" })).toBeTruthy();
    expect(within(form).getByRole("list", { name: "Citations of the date of the show" }).textContent).toContain("Stored Flyer");
  });
});

describe("the source in hand", () => {
  it("shows no bar and cites by the form while no source is in hand", () => {
    render(screenOf());
    expect(screen.queryByText(/Source in hand:/)).toBeNull();
    expect(screen.getByRole("button", { name: "Cite the date of the show" })).toBeTruthy();
  });

  it("shows the blue bar, cites the source in one tap with the last page, and Put it down clears it", async () => {
    inHand();
    const onAdd = vi.fn();
    render(screenOf(onAdd));
    const bar = await screen.findByRole("status");
    expect(bar.textContent).toBe("Source in hand: Invented Notebook · every cite button uses it in one tapPut it down");
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(panel()).toBeNull();
    expect(onAdd).toHaveBeenCalledWith("SHOW_DATE", expect.objectContaining({ by: expect.objectContaining({ sourceId: 4, sourceTitle: "Invented Notebook" }), place: "p. 12", excerpt: "a line" }));
    fireEvent.click(screen.getByRole("button", { name: "Put it down" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(sessionStorage.getItem("su-source-in-hand")).toBeNull();
    expect(screen.getByRole("button", { name: "Cite the date of the show" })).toBeTruthy();
  });

  it("keeps the via source with the source in hand (item 201)", async () => {
    inHand({ ...HAND, via: { id: 5, title: "Invented Site" } });
    const onAdd = vi.fn();
    render(screenOf(onAdd));
    await screen.findByRole("status");
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][1].by).toMatchObject({ sourceId: 4, viaSourceId: 5, viaSourceTitle: "Invented Site", label: 'source "Invented Notebook", via source "Invented Site"' });
  });

  it("clears the hand and says so when the source is gone, and adds nothing", async () => {
    inHand();
    vi.mocked(sourceExistsAction).mockResolvedValueOnce({ ok: true, data: false });
    const onAdd = vi.fn();
    render(screenOf(onAdd));
    await screen.findByRole("status");
    fireEvent.click(screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }));
    expect((await screen.findByRole("alert")).textContent).toContain("no longer exists");
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("blocks the one-tap cite while a save is pending", async () => {
    inHand();
    const onAdd = vi.fn();
    render(screenOf(onAdd, [], true));
    await screen.findByRole("status");
    const button = screen.getByRole("button", { name: "Cite the date of the show from Invented Notebook" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("opens the form, not a one-tap cite, on a fact that is cited already, and marks the source in hand there", async () => {
    inHand({ ...HAND, sourceId: 9, title: "Stored Flyer" });
    const onAdd = vi.fn();
    render(screenOf(onAdd, [stored]));
    await screen.findByRole("status");
    fireEvent.click(screen.getByRole("button", { name: /^Cited 1: / }));
    expect(onAdd).not.toHaveBeenCalled();
    const form = panel()!;
    expect(within(form).getByRole("checkbox", { name: "Keep this source in hand" })).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: /^Edit the citation / }));
    expect(within(form).getByText("in hand")).toBeTruthy();
  });
});
