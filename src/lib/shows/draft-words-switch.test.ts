import { describe, expect, it } from "vitest";
import { countedChanges } from "@/lib/order/row-changes";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { liveEntries } from "./draft-lyrics";
import { placeSwitches, setPlaceState } from "./draft-words-switch";
import type { EditSegment } from "./edit-types";
import { editSegment, editShowData } from "./test-objects";

// HSA-534: the words-sung switch writes the row's portion (item 190). Invented data only.

const SEG = "seg-30";
const VERSE_1 = { id: 7, label: "Verse 1" };
const CHORUS = { id: 8, label: "Chorus" };
const VERSE_2 = { id: 9, label: "Verse 2" };
/** The words version's places: verse 1, chorus, verse 2, chorus. */
const PLACES = [VERSE_1, CHORUS, VERSE_2, CHORUS];

const open = (over: Partial<EditSegment> = {}) =>
  draftOfData(editShowData({ status: "TOOK_PLACE", sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [editSegment(over)] }] }));
const row = (doc: DraftDoc) => doc.sets[0].segments[0];
const states = (doc: DraftDoc) => placeSwitches(row(doc), PLACES)?.map((one) => one.state);
const changes = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }]);
const count = (base: DraftDoc, work: DraftDoc) => countedChanges(changes(base, work), []).count;
const portion = (doc: DraftDoc) => liveEntries(row(doc)).map((entry) => `${entry.passage.label}${entry.notHeard ? " (not heard)" : ""}`);

describe("the words-sung switch", () => {
  it("cycles a place not sung → sung → not heard → not sung, one change while it differs", () => {
    const base = open();
    expect(states(base)).toEqual(["notSung", "notSung", "notSung", "notSung"]);
    const sung = setPlaceState(base, SEG, PLACES, 2, "sung");
    expect(states(sung)).toEqual(["notSung", "notSung", "sung", "notSung"]);
    expect(count(base, sung)).toBe(1);
    const notHeard = setPlaceState(sung, SEG, PLACES, 2, "notHeard");
    expect(portion(notHeard)).toEqual(["Verse 2 (not heard)"]);
    expect(changes(base, notHeard).flatMap((c) => c.edits)).toEqual([{ op: "create", type: "PortionEntry", ref: "pe-new1", fields: { segmentId: 30, position: 1, passageId: 9, notHeard: true } }]);
    const notSung = setPlaceState(notHeard, SEG, PLACES, 2, "notSung");
    expect(notSung.sets).toEqual(base.sets);
  });

  it("puts a new entry in the version's order, after the entries of the places before it", () => {
    let doc = open();
    for (const at of [3, 0, 2]) doc = setPlaceState(doc, SEG, PLACES, at, "sung");
    expect(portion(doc)).toEqual(["Verse 1", "Verse 2", "Chorus"]);
    expect(states(doc)).toEqual(["sung", "notSung", "sung", "sung"]);
  });

  it("brings a stored entry back, so a full cycle of a stored passage leaves no change", () => {
    const base = open({ portion: [{ id: 50, rev: 1, position: 1, passage: VERSE_1, notHeard: false, pageText: "", publicMark: true }, { id: 51, rev: 1, position: 2, passage: CHORUS, notHeard: false, pageText: "", publicMark: true }] });
    const notHeard = setPlaceState(base, SEG, PLACES, 0, "notHeard");
    expect(changes(base, notHeard).flatMap((c) => c.edits)).toEqual([{ op: "update", type: "PortionEntry", id: 50, rev: 1, fields: { notHeard: true } }]);
    const notSung = setPlaceState(notHeard, SEG, PLACES, 0, "notSung");
    expect(changes(base, notSung).flatMap((c) => c.edits)).toEqual([{ op: "delete", type: "PortionEntry", id: 50, rev: 1, withParts: true }]);
    expect(count(base, notSung)).toBe(1);
    const back = setPlaceState(notSung, SEG, PLACES, 0, "sung");
    expect(changes(base, back)).toEqual([]);
  });

  it("changes nothing when the portion does not follow the version's order", () => {
    const base = open({ portion: [{ id: 50, rev: 1, position: 1, passage: CHORUS, notHeard: false, pageText: "", publicMark: true }, { id: 51, rev: 1, position: 2, passage: VERSE_1, notHeard: false, pageText: "", publicMark: true }] });
    expect(placeSwitches(row(base), [VERSE_1, CHORUS])).toBeNull();
    expect(setPlaceState(base, SEG, [VERSE_1, CHORUS], 0, "notSung")).toBe(base);
  });
});
