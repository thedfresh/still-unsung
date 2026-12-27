import "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { editShowData } from "@/lib/shows/test-objects";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { countLine, openShow } from "./show-editor-screen";

// HSA-628: the "Tapes we're looking for" card of "About this show": the three choices, the line
// that says what Automatic does now, the check box "A tape is known to exist" (HSA-646), the
// private reason and the public note. Invented data only.

afterEach(cleanup);
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
});

const open = (over: Partial<ShowEditData> = {}) => openShow(editShowData({ status: "TOOK_PLACE", tapeWantFacts: { hasSongs: true, allFromMemory: false, hasRecording: false, hasYear: true }, ...over }));
const card = () => within(screen.getByRole("region", { name: "Tapes we're looking for" }));

describe("the Tapes we're looking for card", () => {
  it("offers the three choices as radio buttons, Automatic picked, with what Automatic does now", () => {
    open();
    const group = within(card().getByRole("radiogroup", { name: "On the tapes page" }));
    const radios = group.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.map((radio) => radio.labels?.[0]?.textContent)).toEqual(["Automatic", "Always list it", "Never list it"]);
    expect(radios.map((radio) => radio.checked)).toEqual([true, false, false]);
    expect(card().getByText("Automatic now: Listed: a setlist and no recording.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Automatic" }).getAttribute("aria-describedby")).toBeTruthy();
    // The reason is for a manual choice only; the note is always there.
    expect(card().queryByLabelText("Reason")).toBeNull();
    expect(card().getByLabelText(/Note on the tapes page/)).toBeTruthy();
  });

  it("says what Automatic does for a show with a recording, and for one with neither a setlist nor a year", () => {
    open({ tapeWantFacts: { hasSongs: true, allFromMemory: false, hasRecording: true, hasYear: true } });
    expect(card().getByText("Automatic now: Not listed: it has a recording.")).toBeTruthy();
    cleanup();
    open({ tapeWantFacts: { hasSongs: false, allFromMemory: false, hasRecording: false, hasYear: false } });
    expect(card().getByText("Automatic now: Not listed: no known songs and no year.")).toBeTruthy();
  });

  it("shows the reason for a manual choice, and puts each change into the one draft", () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Never list it" }));
    expect(countLine()).toBe("1 unsaved change");
    const reason = card().getByLabelText("Reason") as HTMLInputElement;
    fireEvent.change(reason, { target: { value: "Setlist from a review" } });
    expect(reason.value).toBe("Setlist from a review");
    fireEvent.change(card().getByLabelText(/Note on the tapes page/), { target: { value: "A public note." } });
    // One record, one change.
    expect(countLine()).toBe("1 unsaved change");
    // Back to Automatic with no note: nothing to save.
    fireEvent.click(screen.getByRole("radio", { name: "Automatic" }));
    fireEvent.change(card().getByLabelText(/Note on the tapes page/), { target: { value: "" } });
    expect(card().queryByLabelText("Reason")).toBeNull();
    expect(countLine()).toBe("No unsaved changes");
  });

  it("has the check box \"A tape is known to exist\", not ticked; ticking it is one change, and what Automatic does follows it (HSA-646)", () => {
    open();
    const box = card().getByRole("checkbox", { name: "A tape is known to exist" }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    expect(box.checked).toBe(true);
    expect(countLine()).toBe("1 unsaved change");
    expect(card().getByText('Automatic now: Listed under "Tapes we know exist": a tape is known and no recording.')).toBeTruthy();
    fireEvent.click(box);
    expect(countLine()).toBe("No unsaved changes");
  });

  it("opens with the stored choice, reason and note", () => {
    open({ tapeWant: { id: 70, rev: 1, choice: "ALWAYS", reason: "Partial tape known", note: "Ask the taper.", tapeKnown: true } });
    expect((screen.getByRole("radio", { name: "Always list it" }) as HTMLInputElement).checked).toBe(true);
    expect((card().getByRole("checkbox", { name: "A tape is known to exist" }) as HTMLInputElement).checked).toBe(true);
    expect((card().getByLabelText("Reason") as HTMLInputElement).value).toBe("Partial tape known");
    expect((card().getByLabelText(/Note on the tapes page/) as HTMLTextAreaElement).value).toBe("Ask the taper.");
  });
});
