import { describe, expect, it } from "vitest";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import {
  addEntry,
  addNewPassage,
  addOtherNewPassage,
  nextPassageLabel,
  takenLabels,
  addRendition,
  fillLyrics,
  liveEntries,
  lyricsOf,
  moveEntry,
  moveEntryTo,
  patchRendition,
  keepEntry,
  leaveOut,
  removeRendition,
  setNotHeard,
  storedLabels,
  tickVariant,
  whichTimes,
  wordsVersionLocked,
} from "./draft-lyrics";
import type { EditRendition, EditSegment } from "./edit-types";
import { setWork } from "./draft-details";
import { chipsOf } from "./setlist-row";
import { fillFromVersion } from "./draft-words-switch";
import { editSegment, editShowData } from "./test-objects";

// HSA-372: what a row records of the words sung, in the opened row's Words & notes band. Invented data only.

const SEG = "seg-30";
const VERSE_1 = { id: 7, label: "verse 1" };
const CHORUS = { id: 8, label: "chorus" };
const VERSE_2 = { id: 9, label: "verse 2" };
const TEST_CHANGE = { id: 40, label: "Test change" };
const WORK_PASSAGES = [
  { ...VERSE_1, role: "VERSE" },
  { ...CHORUS, role: "CHORUS" },
  { ...VERSE_2, role: "VERSE" },
];

const rendition = (over: Partial<EditRendition> = {}): EditRendition => ({
  id: 70, rev: 1, description: "sings line one of verse one twice", passage: VERSE_1, portionEntryId: 52, change: "CHANGED", wording: "",
  firstKnownFrom: null, origin: null, originCertainty: "CONFIRMED", pageText: "", publicMark: true, ...over,
});

/** The stored row: verse 1, chorus, verse 1 again; it ticks one variant and has one rendition on the second verse 1. */
const stored: Partial<EditSegment> = {
  details: { ...editSegment().details, wordsVersion: { id: 3, label: "Book text" } },
  portion: [
    { id: 50, rev: 1, position: 1, passage: VERSE_1, notHeard: false, pageText: "", publicMark: true },
    { id: 51, rev: 1, position: 2, passage: CHORUS, notHeard: true, pageText: "", publicMark: true },
    { id: 52, rev: 1, position: 3, passage: VERSE_1, notHeard: false, pageText: "", publicMark: true },
  ],
  variantTicks: [{ id: 60, rev: 1, variant: TEST_CHANGE }],
  renditions: [rendition()],
};

const open = (over: Partial<EditSegment> = {}) =>
  draftOfData(editShowData({ status: "TOOK_PLACE", sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [editSegment(over)] }] }));
const row = (doc: DraftDoc) => doc.sets[0].segments[0];
const changes = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }]);
const edits = (base: DraftDoc, work: DraftDoc) => changes(base, work).flatMap((c) => c.edits);

describe("the variants used", () => {
  it("ticks and unticks a variant; a stored tick taken off and ticked again is no change", () => {
    const base = open();
    const ticked = tickVariant(base, SEG, TEST_CHANGE, true);
    expect(edits(base, ticked)).toEqual([{ op: "create", type: "SegmentVariant", ref: "tick-new1", fields: { segmentId: 30, variantId: 40 } }]);
    expect(changes(base, ticked)[0].title).toBe("Variant used on \"Song\" (set 1): Test change");
    expect(tickVariant(ticked, SEG, TEST_CHANGE, false).sets).toEqual(base.sets);

    const saved = open(stored);
    const off = tickVariant(saved, SEG, TEST_CHANGE, false);
    expect(edits(saved, off)).toEqual([{ op: "delete", type: "SegmentVariant", id: 60, rev: 1, withParts: true }]);
    expect(changes(saved, tickVariant(off, SEG, TEST_CHANGE, true))).toEqual([]);
  });

  it("locks the words version while the row ticks a variant", () => {
    expect(wordsVersionLocked(row(open(stored)))).toBe(true);
    expect(wordsVersionLocked(row(tickVariant(open(stored), SEG, TEST_CHANGE, false)))).toBe(false);
  });
});

describe("the passages covered", () => {
  it("fills in from the words version only while the list is empty, numbering the new entries in order", () => {
    const base = open();
    const filled = fillFromVersion(base, SEG, [VERSE_1, CHORUS, VERSE_2, CHORUS]);
    expect(liveEntries(row(filled)).map((e) => e.passage.label)).toEqual(["verse 1", "chorus", "verse 2", "chorus"]);
    expect(fillFromVersion(filled, SEG, [VERSE_1])).toBe(filled);
    expect(edits(base, filled).map((e) => e.fields)).toEqual([
      { segmentId: 30, position: 1, passageId: 7 },
      { segmentId: 30, position: 2, passageId: 8 },
      { segmentId: 30, position: 3, passageId: 9 },
      { segmentId: 30, position: 4, passageId: 8 },
    ]);
    expect(changes(base, filled)[1].lines).toEqual([
      { field: "Passage", before: null, after: "chorus" },
      { field: "Place in the order", before: null, after: "2" },
    ]);
  });

  it("reorders by Alt ↑ and by drag; a stored entry never moves onto a number another still holds", () => {
    const base = open(stored);
    const up = moveEntry(base, SEG, "pe-52", -1);
    expect(liveEntries(row(up)).map((e) => e.key)).toEqual(["pe-50", "pe-52", "pe-51"]);
    expect(moveEntry(base, SEG, "pe-50", -1)).toBe(base);
    expect(liveEntries(row(moveEntryTo(base, SEG, "pe-52", 0))).map((e) => e.key)).toEqual(["pe-52", "pe-50", "pe-51"]);
    // Out of order: every entry is numbered above the highest stored number.
    expect(edits(base, up)).toEqual([
      { op: "update", type: "PortionEntry", id: 50, rev: 1, fields: { position: 4 } },
      { op: "update", type: "PortionEntry", id: 52, rev: 1, fields: { position: 5 } },
      { op: "update", type: "PortionEntry", id: 51, rev: 1, fields: { position: 6 } },
    ]);
    expect(changes(base, up)[1].lines).toEqual([{ field: "Place in the order", before: "3", after: "2" }]);
  });

  it("marks a passage covered as not heard and heard again (item 190); a new not-heard entry saves its mark", () => {
    const base = open(stored);
    expect(lyricsOf(row(base)).portion.map((e) => e.notHeard)).toEqual([false, true, false]);
    const marked = setNotHeard(base, SEG, "pe-50", true);
    expect(edits(base, marked)).toEqual([{ op: "update", type: "PortionEntry", id: 50, rev: 1, fields: { notHeard: true } }]);
    expect(changes(base, marked)[0].lines).toEqual([{ field: "Words sung", before: "Sung", after: "Not heard" }]);
    expect(changes(base, setNotHeard(marked, SEG, "pe-50", false))).toEqual([]);
    expect(edits(base, setNotHeard(base, SEG, "pe-51", false))).toEqual([{ op: "update", type: "PortionEntry", id: 51, rev: 1, fields: { notHeard: false } }]);

    const added = addEntry(base, SEG, { ref: "p-9", label: "verse 2" }, true);
    expect(edits(base, added)).toEqual([{ op: "create", type: "PortionEntry", ref: "pe-new1", fields: { segmentId: 30, position: 4, passageId: 9, notHeard: true } }]);
    expect(changes(base, added)[0].lines).toContainEqual({ field: "Words sung", before: null, after: "Not heard" });
    // A draft kept before the mark existed has no `notHeard`: it reads as heard, with no change.
    const kept = { ...base, sets: base.sets.map((set) => ({ ...set, segments: set.segments.map((s) => ({ ...s, lyrics: s.lyrics && { ...s.lyrics, portion: s.lyrics.portion.map((e) => ({ ...e, notHeard: undefined })) } })) })) };
    expect(changes(kept, setNotHeard(kept, SEG, "pe-52", false))).toEqual([]);
  });

  it("removes an entry as left out; a rendition that named it as which time lets go first, and the review lists it", () => {
    const base = open(stored);
    const removed = leaveOut(base, SEG, "pe-52");
    expect(lyricsOf(row(removed)).renditions[0].entryKey).toBeNull();
    const list = changes(base, removed);
    expect(list.map((c) => c.key)).toEqual(["rd-70", "pe-52"]);
    expect(list[0].edits).toEqual([{ op: "update", type: "Rendition", id: 70, rev: 1, fields: { portionEntryId: null } }]);
    expect(list[1]).toMatchObject({ kind: "removed", needs: ["rd-70"], edits: [{ op: "delete", type: "PortionEntry", id: 52, rev: 1, withParts: true }] });
    expect(list[1].lines).toContainEqual({ field: "Which time of a rendition", before: '"sings line one of verse one twice"', after: null });
    // A new entry goes at once.
    expect(leaveOut(addEntry(base, SEG, { ref: "p-9", label: "verse 2" }), SEG, "pe-new1").sets).toEqual(base.sets);
  });

  it("gives a rendition its which time back when the removed entry is kept", () => {
    const base = open(stored);
    const kept = keepEntry(leaveOut(base, SEG, "pe-52"), SEG, "pe-52");
    expect(lyricsOf(row(kept)).renditions[0].entryKey).toBe("pe-52");
    expect(changes(base, kept)).toEqual([]);
  });

  it("does not give a rendition a time of its old passage when its passage changed before Keep (HSA-394)", () => {
    const base = open(stored);
    // The rendition names the 2nd verse 1; × that entry, point the rendition at the chorus, then Keep.
    const cleared = leaveOut(base, SEG, "pe-52");
    const chorus = patchRendition(cleared, SEG, "rd-70", { passage: { ref: "p-8", label: "chorus" } });
    const kept = keepEntry(chorus, SEG, "pe-52");
    expect(lyricsOf(row(kept)).renditions[0]).toMatchObject({ passage: { ref: "p-8" }, entryKey: null });
    expect(lyricsOf(row(kept)).renditions[0].clearedEntryKey).toBeUndefined();
    // A change of another field keeps the time to give back.
    const described = patchRendition(cleared, SEG, "rd-70", { description: "sings it once" });
    expect(lyricsOf(row(keepEntry(described, SEG, "pe-52"))).renditions[0].entryKey).toBe("pe-52");
  });

  it("makes a plain passage on first use, labelled the next of its role, in the same save", () => {
    const base = open();
    const made = addNewPassage(base, SEG, "VERSE", WORK_PASSAGES);
    expect(lyricsOf(row(made)).newPassages).toEqual([{ key: "psg-new1", label: "verse 3", role: "VERSE" }]);
    expect(edits(base, made)).toEqual([
      { op: "create", type: "Passage", ref: "psg-new1", fields: { workId: 4, label: "verse 3", role: "VERSE" } },
      { op: "create", type: "PortionEntry", ref: "pe-new2", fields: { segmentId: 30, position: 1, passageId: { ref: "psg-new1" } } },
    ]);
    expect(changes(base, made)[1].needs).toEqual(["psg-new1"]);
    expect(lyricsOf(row(addNewPassage(base, SEG, "CHORUS", WORK_PASSAGES))).newPassages[0].label).toBe("chorus 2");
    expect(lyricsOf(row(addNewPassage(base, SEG, "BRIDGE", WORK_PASSAGES))).newPassages[0].label).toBe("bridge");
    // Removing its only entry drops the passage too.
    expect(changes(base, leaveOut(made, SEG, "pe-new2"))).toEqual([]);
  });

  it("takes no label that another row of the same work, or a stored motif, already holds", () => {
    const one = open();
    const two = { ...one, sets: one.sets.map((set) => ({ ...set, segments: [...set.segments, { ...set.segments[0], key: "seg-31", id: 31 }] })) };
    // Row 30 makes "verse 3"; row 31 of the same work must take the next one.
    const first = addNewPassage(two, SEG, "VERSE", WORK_PASSAGES);
    const second = addNewPassage(first, "seg-31", "VERSE", WORK_PASSAGES);
    expect(lyricsOf(second.sets[0].segments[1]).newPassages.map((p) => p.label)).toEqual(["verse 4"]);
    // A stored motif named "chorus" is taken, so the next chorus is "chorus 2".
    const motif = [...WORK_PASSAGES.filter((p) => p.role !== "CHORUS"), { id: 99, label: "Chorus" }];
    expect(nextPassageLabel(two, two.sets[0].segments[0], "CHORUS", motif)).toBe("chorus 2");
    // Another row of another work does not count.
    const other = { ...first, sets: first.sets.map((set) => ({ ...set, segments: set.segments.map((s) => (s.key === "seg-31" ? { ...s, values: { ...s.values, workId: 5 } } : s)) })) };
    expect(takenLabels(other, other.sets[0].segments[1], []).map((p) => p.label)).toEqual([]);
  });

  it("takes no label of a motif of a work picked in this session, which the page did not load (HSA-394)", () => {
    const base = open();
    // Work 4 was picked after the page loaded: the page loaded the passages of work 5 only.
    const loaded = [{ id: 90, workId: 5, label: "chorus" }];
    const read = { passages: WORK_PASSAGES.filter((p) => p.role === "VERSE"), motifs: [{ label: "Chorus", role: null }] };
    const labels = storedLabels(4, read, loaded);
    expect(labels.map((p) => p.label)).toEqual(["verse 1", "verse 2", "Chorus"]);
    expect(nextPassageLabel(base, row(base), "CHORUS", labels)).toBe("chorus 2");
    expect(nextPassageLabel(base, row(base), "VERSE", labels)).toBe("verse 3");
    // A passage the page loaded for the row's work counts once, beside the read.
    expect(storedLabels(5, { passages: [], motifs: [] }, loaded).map((p) => p.label)).toEqual(["chorus"]);
    expect(storedLabels(4, { passages: [{ id: 90, label: "chorus" }], motifs: [] }, [{ id: 90, workId: 4, label: "chorus" }])).toHaveLength(1);
  });

  it("flags two new passages of one work with one label in the review", () => {
    const one = open();
    const two = { ...one, sets: one.sets.map((set) => ({ ...set, segments: [...set.segments, { ...set.segments[0], key: "seg-31", id: 31 }] })) };
    // Each row made "verse 3" before the other, as two curators' stale drafts would; here by hand.
    const first = addNewPassage(two, SEG, "VERSE", WORK_PASSAGES);
    const clash = { ...first, sets: first.sets.map((set) => ({ ...set, segments: set.segments.map((s) => (s.key === "seg-31" ? { ...s, lyrics: { ...lyricsOf(s), newPassages: [{ key: "psg-new9", label: " Verse 3 ", role: "VERSE" as const }], portion: [{ key: "pe-new9", id: null, rev: 0, position: 0, passage: { ref: "psg-new9", label: " Verse 3 " }, removed: false }] } } : s)) })) };
    const flagged = changes(two, clash).filter((c) => c.key.startsWith("psg-"));
    expect(flagged.map((c) => c.error)).toEqual(['Two passages of one work both have the label "verse 3". Give one of them another label.', 'Two passages of one work both have the label "Verse 3". Give one of them another label.']);
    // The same passage on two rows is no clash, and a lone one is clean.
    expect(changes(two, first).filter((c) => c.key.startsWith("psg-")).every((c) => c.error === undefined)).toBe(true);
  });

  it("offers another row's new passage, and the save makes it once", () => {
    const one = open();
    const two = { ...one, sets: one.sets.map((set) => ({ ...set, segments: [...set.segments, { ...set.segments[0], key: "seg-31", id: 31 }] })) };
    const first = addNewPassage(two, SEG, "VERSE", []);
    const shared = addOtherNewPassage(first, "seg-31", "psg-new1");
    expect(liveEntries(shared.sets[0].segments[1]).map((e) => e.passage.ref)).toEqual(["psg-new1"]);
    expect(edits(two, shared).filter((e) => e.type === "Passage")).toHaveLength(1);
    // The first row drops its entry: the passage stays while the second row covers it.
    expect(edits(two, leaveOut(shared, SEG, "pe-new2")).filter((e) => e.type === "Passage")).toHaveLength(1);
  });

  it("names a new work's verse 1 by the work's ref, and waits for the row that makes the work", () => {
    const base = open({ workId: null, workTitle: null });
    const work = { ...base, sets: base.sets.map((set) => ({ ...set, segments: set.segments.map((s) => ({ ...s, newWork: true, workLabel: "Test Song" })) })) };
    const made = addNewPassage(work, SEG, "VERSE", []);
    const passage = changes(base, made).find((c) => c.key === "psg-new1")!;
    expect(passage.edits[0].fields).toEqual({ workId: { ref: `work-${SEG}` }, label: "verse 1", role: "VERSE" });
    expect(passage.needs).toEqual([SEG]);
  });
});

describe("the renditions", () => {
  it("needs a description, and the review says so; a description is enough", () => {
    const base = open();
    const blank = addRendition(base, SEG);
    expect(changes(base, blank)[0].error).toBe("A rendition needs a description: say in a few words what changed.");
    const described = patchRendition(blank, SEG, "rd-new1", { description: "  a spoken aside  " });
    expect(edits(base, described)).toEqual([{ op: "create", type: "Rendition", ref: "rd-new1", fields: { segmentId: 30, description: "a spoken aside" } }]);
    expect(changes(base, described)[0].error).toBeUndefined();
    expect(chipsOf(row(described))).toEqual(["1 rendition"]);
    expect(changes(base, removeRendition(described, SEG, "rd-new1"))).toEqual([]);
  });

  it("asks which time only for a passage covered more than once, and names a new entry by its ref", () => {
    const base = open();
    let doc = fillFromVersion(base, SEG, [VERSE_1, CHORUS, VERSE_1]);
    expect(whichTimes(row(doc), { ref: "p-8", label: "chorus" })).toEqual([]);
    expect(whichTimes(row(doc), { ref: "p-7", label: "verse 1" })).toEqual([
      { key: "pe-new1", label: "1st time" },
      { key: "pe-new3", label: "2nd time" },
    ]);
    doc = addRendition(doc, SEG);
    doc = patchRendition(doc, SEG, "rd-new4", { description: "a new line", passage: { ref: "p-7", label: "verse 1" }, entryKey: "pe-new3", change: "CHANGED", wording: "line one\nline two", origin: { id: 5, label: "Test Person" }, originCertainty: "POSSIBLE", firstKnownFrom: { kind: "band", id: 6, label: "Test Band" } });
    const made = changes(base, doc).find((c) => c.key === "rd-new4")!;
    expect(made.edits[0].fields).toEqual({ segmentId: 30, description: "a new line", passageId: 7, portionEntryId: { ref: "pe-new3" }, change: "CHANGED", wording: "line one\nline two", firstKnownFromBandId: 6, originId: 5, originCertainty: "POSSIBLE" });
    expect(made.needs).toEqual(["pe-new3"]);
    expect(made.lines).toContainEqual({ field: "Which time", before: null, after: "2nd time" });
    expect(made.lines).toContainEqual({ field: "Words as sung", before: null, after: "line one …" });
    // Another passage drops "which time"; a cleared origin clears its how sure.
    const moved = patchRendition(doc, SEG, "rd-new4", { passage: { ref: "p-8", label: "chorus" }, origin: null });
    expect(lyricsOf(row(moved)).renditions[0]).toMatchObject({ entryKey: null, originCertainty: "CONFIRMED" });
  });

  it("updates and removes a stored rendition", () => {
    const base = open(stored);
    expect(edits(base, patchRendition(base, SEG, "rd-70", { change: "ADDED", firstKnownFrom: { kind: "person", id: 5, label: "Test Person" } }))).toEqual([
      { op: "update", type: "Rendition", id: 70, rev: 1, fields: { change: "ADDED", firstKnownFromId: 5 } },
    ]);
    expect(edits(base, removeRendition(base, SEG, "rd-70"))).toEqual([{ op: "delete", type: "Rendition", id: 70, rev: 1, withParts: true }]);
  });
});

describe("a kept draft", () => {
  it("opens with the stored lyric records when it was kept before they were edited here", () => {
    const fresh = open(stored);
    const old: DraftDoc = { ...fresh, sets: fresh.sets.map((set) => ({ ...set, segments: set.segments.map((s) => ({ ...s, lyrics: undefined })) })) };
    expect(changes(fresh, fillLyrics(old, fresh))).toEqual([]);
  });
});

describe("a change of the row's work", () => {
  const SET = "set-20";
  const loose = rendition({ id: 71, passage: null, portionEntryId: null, description: "sings it faster" });
  const own = { workId: 4, workTitle: "Test Song", ...stored, renditions: [rendition(), loose] };

  it("removes the passages covered and the renditions of a passage, and keeps a rendition with none", () => {
    const base = open(own);
    const moved = setWork(base, SET, SEG, { id: 5, label: "Other Test Song" });
    expect(liveEntries(row(moved))).toEqual([]);
    expect(row(moved).lyrics?.renditions.filter((r) => !r.removed).map((r) => r.id)).toEqual([71]);
    const all = edits(base, moved);
    expect(all).toContainEqual(expect.objectContaining({ op: "delete", type: "PortionEntry", id: 50 }));
    expect(all).toContainEqual(expect.objectContaining({ op: "delete", type: "Rendition", id: 70 }));
    expect(all).not.toContainEqual(expect.objectContaining({ type: "Rendition", id: 71 }));
  });

  it("drops the new passages and new entries of the old work", () => {
    const withNew = addNewPassage(addNewPassage(open(own), SEG, "VERSE", WORK_PASSAGES), SEG, "VERSE", WORK_PASSAGES);
    expect(lyricsOf(row(withNew)).newPassages.length).toBeGreaterThan(0);
    const moved = setWork(withNew, SET, SEG, { id: 5, label: "Other Test Song" });
    expect(lyricsOf(row(moved)).newPassages).toEqual([]);
    expect(lyricsOf(row(moved)).portion.every((e) => e.removed)).toBe(true);
  });

  it("changes nothing when the same work is picked again", () => {
    const base = open(own);
    const same = setWork(base, SET, SEG, { id: 4, label: "Test Song" });
    expect(lyricsOf(row(same))).toEqual(lyricsOf(row(base)));
    expect(changes(base, same)).toEqual([]);
  });
});
