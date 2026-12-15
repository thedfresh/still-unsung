import { address, edge, resetAddress } from "@/components/admin/editor-edge-mocks";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { editSegment, editSegmentDetails, editShowOfRows } from "@/lib/shows/test-objects";
import { countLine, openShow, panelReads, PLACES, rowOf } from "./show-editor-screen";

// HSA-534: the segment panel as four open cards, with one words-sung switch per place of the words
// version. Invented data only.

const { VERSE_1, CHORUS } = PLACES;
const STANDARD = { id: 3, label: "Standard version" };
const OTHER = { id: 6, label: "Other version" };

// Each words version sings verse 1, the chorus and verse 2.
panelReads(edge);

afterEach(() => {
  cleanup();
  resetAddress();
});

const entry = (id: number, position: number, passage: { id: number; label: string }) => ({ id, rev: 1, position, passage, notHeard: false, pageText: "", publicMark: true });

const open = () =>
  openShow(
    editShowOfRows("TOOK_PLACE", [
      editSegment({ id: 30, sortKey: "a", number: "1", workId: 4, workTitle: "Song", details: { ...editSegmentDetails(), wordsVersion: STANDARD } }),
      // The chorus comes twice: more often than the version has it.
      editSegment({ id: 31, sortKey: "b", number: "2", workId: 5, workTitle: "Other Song", details: { ...editSegmentDetails(), wordsVersion: OTHER }, portion: [entry(50, 1, VERSE_1), entry(51, 2, CHORUS), entry(52, 3, CHORUS)] }),
      editSegment({ id: 32, sortKey: "c", number: "3", workId: 4, workTitle: "Song", details: { ...editSegmentDetails(), wordsVersion: STANDARD } }),
    ]),
  );
const cards = () => [...document.querySelectorAll("#segment-panel [data-card] h2")].map((heading) => heading.textContent);
const ROW_1 = "Song, row 1, set 1";
const ROW_2 = "Other Song, row 2, set 1";
const ROW_3 = "Song, row 3, set 1";
const CARDS = ["How it was played", "Words sung", "Notes", "Sources · 0"];
/** Any words-sung switch: named by its passage and its state ("Verse 1: Not sung"), never by its place number (HSA-538). */
const PLACE_SWITCH = /^[^:]+: (Sung|Not heard|Not sung)$/;

describe("the segment panel's cards", () => {
  it("shows the four cards in order, with no closed group", async () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    expect(cards()).toEqual(CARDS);
    expect(document.querySelector("#segment-panel [data-record-group]")).toBeNull();
    expect(document.querySelector("#segment-panel [aria-expanded='false'] + p")).toBeNull();
    expect(screen.getByText("Segment 1 of 3 · Set 1")).toBeTruthy();
    expect(document.getElementById("segment-panel-title")?.textContent).toBe("Song");
    // The words version's picker is in the words card's strip.
    const words = screen.getByRole("region", { name: "Words sung" });
    expect(within(words).getByText("Standard version")).toBeTruthy();
    expect(await within(words).findByRole("button", { name: "Verse 1: Not sung" })).toBeTruthy();
  });

  it("renders the same cards from a song's performances (?work=)", async () => {
    address.query = "work=4";
    open();
    // The show opens at its first row of the song.
    expect(document.getElementById("segment-panel-title")?.textContent).toBe("Song");
    expect(screen.getByText("Performance 1 of 2 in this show · Set 1")).toBeTruthy();
    expect(cards()).toEqual(CARDS);
    expect(await screen.findByRole("button", { name: "Chorus: Not sung" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Next performance/ }));
    expect(screen.getByText("Performance 2 of 2 in this show · Set 1")).toBeTruthy();
    expect(cards()).toEqual(CARDS);
  });
});

describe("the words-sung switch", () => {
  it("cycles Sung → Not heard → Not sung → Sung; each step changes the draft, and only that row turns green", async () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    const place = (state: string) => screen.getByRole("button", { name: `Verse 2: ${state}` });
    fireEvent.click(await screen.findByRole("button", { name: "Verse 2: Not sung" }));
    expect(place("Sung").textContent).toBe("Sung");
    expect(countLine()).toBe("1 unsaved change");
    expect(rowOf(ROW_1).dataset.change).toBe("changed");
    expect(rowOf(ROW_2).dataset.change).toBeUndefined();
    expect(rowOf(ROW_3).dataset.change).toBeUndefined();
    fireEvent.click(place("Sung"));
    expect(place("Not heard")).toBeTruthy();
    expect(countLine()).toBe("1 unsaved change");
    // Another place is one more change.
    fireEvent.click(screen.getByRole("button", { name: "Verse 1: Not sung" }));
    expect(countLine()).toBe("2 unsaved changes");
    fireEvent.click(place("Not heard"));
    expect(place("Not sung")).toBeTruthy();
    expect(countLine()).toBe("1 unsaved change");
    fireEvent.click(place("Not sung"));
    expect(place("Sung")).toBeTruthy();
    expect(countLine()).toBe("2 unsaved changes");
  });

  it("shows the ordered list, not the switches, when the portion repeats the chorus", async () => {
    open();
    fireEvent.click(rowOf(ROW_2));
    expect(await screen.findByText(/repeat a passage or leave the words version's order/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PLACE_SWITCH })).toBeNull();
    expect(screen.getByRole("list", { name: `Passages covered, in order, on ${ROW_2}` })).toBeTruthy();
  });

  it("gives a passage that is not in the words version its own note", async () => {
    openShow(editShowOfRows("TOOK_PLACE", [editSegment({ id: 30, sortKey: "a", number: "1", workId: 4, workTitle: "Song", details: { ...editSegmentDetails(), wordsVersion: STANDARD }, portion: [entry(50, 1, VERSE_1), entry(51, 2, { id: 99, label: "Bridge" })] })]));
    fireEvent.click(rowOf(ROW_1));
    expect(await screen.findByText(/a passage that is not in this version/)).toBeTruthy();
    expect(screen.queryByText(/repeat a passage or leave the words version's order/)).toBeNull();
    expect(screen.queryByRole("button", { name: PLACE_SWITCH })).toBeNull();
  });

  it("keeps the ordered-list view to its own row: the next row shows its switches", async () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    expect(await screen.findByRole("button", { name: "Verse 1: Not sung" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit the passages as an ordered list" }));
    expect(screen.queryByRole("button", { name: PLACE_SWITCH })).toBeNull();
    // ‹ › to row 2, which shows its list with its own note, then to row 3.
    const next = () => fireEvent.click(screen.getByRole("button", { name: /^Next \w+: / }));
    next();
    expect(await screen.findByText(/repeat a passage or leave the words version's order/)).toBeTruthy();
    next();
    expect(document.getElementById("segment-panel-title")?.textContent).toBe("Song");
    expect(await screen.findByRole("button", { name: "Verse 1: Not sung" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit the passages as an ordered list" })).toBeTruthy();
  });
});

describe("How it was played", () => {
  it("toggles Cut at the start and Gaps as chips, into the draft", () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    const how = within(screen.getByRole("region", { name: "How it was played" }));
    const cut = how.getByRole("button", { name: "Cut at the start" });
    expect(cut.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(cut);
    expect(how.getByRole("button", { name: "Cut at the start" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(how.getByRole("button", { name: "Gaps" }));
    expect(how.getByRole("button", { name: "Gaps" }).getAttribute("aria-pressed")).toBe("true");
    expect(countLine()).toBe("1 unsaved change");
    // The selected row folds its tags to their count (HSA-541); the count's name lists them.
    expect(within(rowOf(ROW_1)).getByRole("button", { name: /^cut at start, gaps: open them/ }).textContent).toBe("+2");
    // "Sung by" opens who sang and played in the card.
    expect(how.queryByRole("heading", { name: "Who sang and played" })).toBeNull();
    fireEvent.click(how.getByRole("button", { name: /^Sung by the lineup/ }));
    expect(how.getByRole("heading", { name: "Who sang and played" })).toBeTruthy();
  });

  it("opens a row from its tag: the focus on the tag does not select the row first and fold the tag away", () => {
    open();
    fireEvent.click(rowOf(ROW_1));
    fireEvent.click(within(screen.getByRole("region", { name: "How it was played" })).getByRole("button", { name: "Cut at the start" }));
    fireEvent.click(rowOf(ROW_3));
    expect(rowOf(ROW_1).getAttribute("aria-current")).toBeNull();
    // A mouse press focuses the tag before its click arrives.
    const tag = within(rowOf(ROW_1)).getByRole("button", { name: /^cut at start: open it in the details/ });
    act(() => tag.focus());
    expect(rowOf(ROW_1).getAttribute("aria-current")).toBeNull();
    fireEvent.click(tag);
    expect(rowOf(ROW_1).getAttribute("aria-current")).toBe("true");
    expect(document.getElementById("segment-panel-title")?.textContent).toBe("Song");
  });
});
