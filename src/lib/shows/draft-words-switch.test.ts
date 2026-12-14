import { describe, expect, it } from "vitest";
import { countedChanges } from "@/lib/order/row-changes";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { liveEntries } from "./draft-lyrics";
import { placeStates } from "@/lib/data/progress/rules";
import { draftSquares, fillFromVersion, placeSwitches, portionMarks, setPlaceState } from "./draft-words-switch";
import type { EditSegment } from "./edit-types";
import { editSegment, editSegmentDetails, editShowData } from "./test-objects";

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

  describe("a stored portion that repeats the chorus (verse 1, chorus, verse 2, chorus)", () => {
    const entry = (id: number, position: number, passage: typeof VERSE_1, notHeard = false) => ({ id, rev: 1, position, passage, notHeard, pageText: "", publicMark: true });
    const rendition = { id: 70, rev: 1, description: "sings the second chorus twice", passage: CHORUS, portionEntryId: 53, change: "CHANGED", wording: "", firstKnownFrom: null, origin: null, originCertainty: "CONFIRMED", pageText: "", publicMark: true };
    const repeated = () => open({ portion: [entry(50, 1, VERSE_1), entry(51, 2, CHORUS), entry(52, 3, VERSE_2), entry(53, 4, CHORUS, true)], renditions: [rendition] });
    const ids = (doc: DraftDoc) => liveEntries(row(doc)).map((one) => one.id);
    const renditionEntry = (doc: DraftDoc) => row(doc).lyrics!.renditions[0].entryKey;

    it.each([
      ["chorus 1 off, chorus 2 off, chorus 1 on, chorus 2 on", [[1, "notSung"], [3, "notSung"], [1, "sung"], [3, "notHeard"]]],
      ["chorus 1 off, chorus 2 off, chorus 2 on, chorus 1 on", [[1, "notSung"], [3, "notSung"], [3, "notHeard"], [1, "sung"]]],
      ["chorus 2 off, chorus 1 off, chorus 1 on, chorus 2 on", [[3, "notSung"], [1, "notSung"], [1, "sung"], [3, "notHeard"]]],
      ["chorus 2 off, chorus 1 off, chorus 2 on, chorus 1 on", [[3, "notSung"], [1, "notSung"], [3, "notHeard"], [1, "sung"]]],
      ["every place off, then every place on from the end", [[0, "notSung"], [1, "notSung"], [2, "notSung"], [3, "notSung"], [3, "notHeard"], [2, "sung"], [1, "sung"], [0, "sung"]]],
    ] as const)("brings each entry back to its own place: %s", (_, steps) => {
      const base = repeated();
      let doc = base;
      for (const [at, state] of steps) doc = setPlaceState(doc, SEG, PLACES, at, state);
      expect(ids(doc)).toEqual([50, 51, 52, 53]);
      expect(renditionEntry(doc)).toBe("pe-53");
      expect(changes(base, doc)).toEqual([]);
      expect(count(base, doc)).toBe(0);
    });

    it("fills in from the words version by bringing back the stored entries, so the rendition keeps its entry", () => {
      const base = repeated();
      let doc = base;
      for (const at of [0, 1, 2, 3]) doc = setPlaceState(doc, SEG, PLACES, at, "notSung");
      expect(renditionEntry(doc)).toBeNull();
      doc = fillFromVersion(doc, SEG, PLACES);
      expect(ids(doc)).toEqual([50, 51, 52, 53]);
      expect(states(doc)).toEqual(["sung", "sung", "sung", "notHeard"]);
      expect(renditionEntry(doc)).toBe("pe-53");
      expect(changes(base, doc)).toEqual([]);
    });

    it("adds a new entry only at a place where no stored entry was taken off", () => {
      const base = open({ portion: [entry(51, 2, CHORUS)] });
      const off = setPlaceState(base, SEG, PLACES, 1, "notSung");
      const filled = fillFromVersion(off, SEG, PLACES);
      expect(liveEntries(row(filled)).map((one) => one.key)).toEqual(["pe-new1", "pe-51", "pe-new2", "pe-new3"]);
    });
  });

  it("changes nothing when the portion does not follow the version's order", () => {
    const base = open({ portion: [{ id: 50, rev: 1, position: 1, passage: CHORUS, notHeard: false, pageText: "", publicMark: true }, { id: 51, rev: 1, position: 2, passage: VERSE_1, notHeard: false, pageText: "", publicMark: true }] });
    expect(placeSwitches(row(base), [VERSE_1, CHORUS])).toBeNull();
    expect(setPlaceState(base, SEG, [VERSE_1, CHORUS], 0, "notSung")).toBe(base);
  });
});

describe("the squares of a song's performance (HSA-535)", () => {
  /** The stored portion as the song's list reads it: each entry's passage and its not-heard mark, in order. */
  const stored = (entries: Array<{ passage: { id: number; label: string }; notHeard: boolean }>) => entries.map((entry) => ({ passageId: entry.passage.id, notHeard: entry.notHeard }));
  const entry = (id: number, position: number, passage: { id: number; label: string }, notHeard = false) => ({ id, rev: 1, position, passage, notHeard, pageText: "", publicMark: true });
  const places = PLACES.map((place) => ({ passageId: place.id }));

  it("read the same states as the panel's switches: both lay the portion on the places with one rule", () => {
    const portion = [entry(50, 1, VERSE_1, true), entry(51, 2, VERSE_2)];
    const base = open({ portion });
    expect(placeStates(places, stored(portion))).toEqual(states(base));
    expect(placeStates(places, stored(portion))).toEqual(["notHeard", "notSung", "sung", "notSung"]);
    // After a switch, the draft's own portion reads the same through the rule.
    const changed = setPlaceState(base, SEG, PLACES, 3, "sung");
    expect(placeStates(places, portionMarks(row(changed)))).toEqual(states(changed));
  });

  it("read the draft's own portion for the open row, and say when the draft names another words version", () => {
    const portion = [entry(50, 1, VERSE_1, true)];
    const base = open({ portion, details: { ...editSegmentDetails(), wordsVersion: { id: 3, label: "Standard version" } } });
    const version = { id: 3, places: PLACES.map((place) => place.id) };
    expect(draftSquares(row(open({ portion })), version)).toBeNull();
    const changed = setPlaceState(base, SEG, PLACES, 2, "sung");
    expect(draftSquares(row(changed), version)).toEqual(states(changed));
    expect(draftSquares(row(changed), { ...version, id: version.id + 1 })).toBe("new version");
    expect(draftSquares(row(changed), null)).toBe("new version");
  });

  it("are none when the portion leaves the version's order or repeats a passage, where the panel shows the ordered list", () => {
    const portion = [entry(50, 1, CHORUS), entry(51, 2, VERSE_1, true)];
    expect(placeSwitches(row(open({ portion })), [VERSE_1, CHORUS])).toBeNull();
    expect(placeStates([VERSE_1, CHORUS].map((place) => ({ passageId: place.id })), stored(portion))).toBeNull();
    // A chorus sung twice where the version has it once.
    const repeated = [entry(50, 1, VERSE_1), entry(51, 2, CHORUS), entry(52, 3, CHORUS)];
    expect(placeStates([VERSE_1, CHORUS].map((place) => ({ passageId: place.id })), stored(repeated))).toBeNull();
  });
});
