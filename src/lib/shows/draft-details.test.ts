import { describe, expect, it } from "vitest";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { fillSegmentValues, patchValues, setDelivery, setSpeaker, setWork } from "./draft-details";
import { addSegment } from "./draft-ops";
import { BLANK_SEGMENT } from "./edit-edits";
import type { EditSegment, ShowEditData } from "./edit-types";
import { chipsOf, rowState } from "./setlist-row";
import { editSegmentDetails, editShowExtras } from "./test-objects";

// HSA-229: the opened row of a setlist. Invented data only.

const HUNTER = 99;
const segment = (over: Partial<EditSegment> = {}): EditSegment => ({
  id: 30, rev: 1, sortKey: "a", number: "1", workId: 4, workTitle: "Song", delivery: null, extent: "COMPLETE", joinsNext: false, portionNote: null, summary: null,
  workDefaultDelivery: null, cutAtStart: false, cutAtEnd: false, hasGaps: false, details: editSegmentDetails(), lineup: [], vocals: [], portion: [], variantTicks: [], renditions: [], attached: [], pageText: "", publicMark: true,
  ...over,
});
const show = (over: Partial<EditSegment> = {}): ShowEditData => ({
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: null, status: "TOOK_PLACE",
  bill: [], lineup: [], lineupBands: [], instruments: [], setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: 1, publicHref: null, legacy: null,
  ...editShowExtras(),
  sets: [{ id: 10, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [segment(over)] }],
});
const KEY = "seg-30";
const SET = "set-10";
const changesOf = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }], 1);
const row = (doc: DraftDoc) => doc.sets[0].segments[0];

describe("the opened row's changes", () => {
  it("counts net differences: three extents in a row are one change, and setting it back is none", () => {
    const base = draftOfData(show());
    const partial = patchValues(base, SET, KEY, { extent: "PARTIAL" });
    const aborted = patchValues(patchValues(partial, SET, KEY, { extent: "FRAGMENT" }), SET, KEY, { extent: "ABORTED" });
    const changes = changesOf(base, aborted);
    expect(changes).toHaveLength(1);
    expect(changes[0].lines).toEqual([{ field: "Extent", before: "Complete", after: "Aborted" }]);
    expect(changes[0].edits).toEqual([{ op: "update", type: "Segment", id: 30, rev: 1, fields: { extent: "ABORTED" } }]);
    expect(changesOf(base, patchValues(aborted, SET, KEY, { extent: "COMPLETE" }))).toEqual([]);
  });

  it("writes words from and tune from as works with how sure, and the cuts, gaps and words", () => {
    const base = draftOfData(show());
    const work = patchValues(base, SET, KEY, {
      wordsFrom: { id: 7, label: "Old Ballad" },
      wordsFromCertainty: "PROBABLE",
      tuneFrom: { id: 8, label: "Old Air" },
      cutAtStart: true,
      hasGaps: true,
      wordsAsHeard: "the words",
      transcribedBy: { id: 5, label: "Tess Scribe" },
      wordsPublic: true,
    });
    const [change] = changesOf(base, work);
    expect(change.edits[0].fields).toEqual({ wordsFromWorkId: 7, wordsFromCertainty: "PROBABLE", tuneFromWorkId: 8, cutAtStart: true, hasGaps: true, wordsAsHeard: "the words", transcribedById: 5, wordsPublic: true });
    expect(change.lines.map((line) => line.field)).toEqual([
      "Words from",
      "How sure of where the words come from",
      "Tune from",
      "Cut at the start",
      "Gaps",
      "Words as heard (private)",
      "Transcribed by",
      "Words may be shown publicly",
    ]);
  });

  it("gives a new row only the fields that differ from a blank segment", () => {
    const base = draftOfData(show());
    const values = { ...BLANK_SEGMENT, workId: 4, playedCertainty: "PROBABLE", deliveredBy: { id: 6, label: "Pat Speaker" } };
    const work = addSegment(base, SET, { kind: "end" }, values, "Song");
    const added = changesOf(base, work).find((c) => c.kind === "new")!;
    const create = added.edits.find((e) => e.type === "Segment")!;
    expect(create.fields).toEqual({ setId: 10, sortKey: expect.any(String), workId: 4, playedCertainty: "PROBABLE", deliveredById: 6 });
    expect(added.lines.map((line) => [line.field, line.after])).toEqual([
      ["Place in the set", "2"],
      ["Work", "Song"],
      ["Spoken by", "Pat Speaker"],
      ["Played", "Probable"],
      ["Extent", "Complete"],
    ]);
  });
});

describe("the row's chips follow the opened row", () => {
  it("shows words from, tune from, how sure and a speaker other than Hunter", () => {
    const base = draftOfData(show());
    const work = patchValues(base, SET, KEY, {
      wordsFrom: { id: 7, label: "Old Ballad" },
      tuneFrom: { id: 8, label: "Old Air" },
      tuneFromCertainty: "POSSIBLE",
      playedCertainty: "PROBABLE",
      workCertainty: "UNKNOWN",
      cutAtEnd: true,
    });
    expect(chipsOf(row(work))).toEqual(["cut at end", "played (probable)", "work (not known)", "words from Old Ballad", "tune from Old Air (possible)"]);
    const spoken = setSpeaker(setDelivery(work, SET, KEY, "SPOKEN"), SET, KEY, { id: 6, label: "Pat Speaker" });
    expect(chipsOf(row(spoken))).toContain("spoken by Pat Speaker");
  });

  it("names no speaker for Hunter, whether stored as no person or by name; a speaker not sure still shows", () => {
    const base = draftOfData(show());
    expect(chipsOf(row(base), new Set(), HUNTER)).toEqual([]);
    // The import names Hunter on stage talk: such a row opens clean and names nobody.
    const named = patchValues(base, SET, KEY, { deliveredBy: { id: HUNTER, label: "Robert Hunter" } });
    expect(chipsOf(row(named), new Set(), HUNTER)).toEqual([]);
    expect(changesOf(named, setSpeaker(named, SET, KEY, { id: HUNTER, label: "Robert Hunter" }))).toEqual([]);
    const unsure = patchValues(base, SET, KEY, { deliveredByCertainty: "PROBABLE" });
    expect(chipsOf(row(unsure), new Set(), HUNTER)).toEqual(["speaker (probable)"]);
    expect(chipsOf(row(patchValues(named, SET, KEY, { deliveredByCertainty: "PROBABLE" })), new Set(), HUNTER)).toEqual(["speaker (probable)"]);
  });

  it("keeps the extent of a recitation and drops it for talk", () => {
    const talk = draftOfData(show({ workId: null, workTitle: null, delivery: "SPOKEN", extent: "COMPLETE" }));
    expect(rowState(row(talk))).toBe("talk");
    const recites = patchValues(setWork(talk, SET, KEY, { id: 4, label: "A Poem" }), SET, KEY, { extent: "FRAGMENT" });
    expect(rowState(row(recites))).toBe("work");
    expect(row(recites).values.delivery).toBe("SPOKEN");
    expect(chipsOf(row(recites))).toContain("fragment");
    expect(changesOf(talk, recites)[0].edits[0].fields).toEqual({ workId: 4, extent: "FRAGMENT" });
    // Talk has no extent: a hidden one is never saved.
    expect(changesOf(talk, patchValues(talk, SET, KEY, { extent: "FRAGMENT" }))).toEqual([]);
  });
});

describe("a change of the row's work (HSA-348)", () => {
  const versioned = editSegmentDetails({ workCertainty: "PROBABLE", wordsVersion: { id: 41, label: "Studio words" }, tuneVersion: { id: 42, label: "Studio tune" } });
  const tick = { id: 80, rev: 1, variant: { id: 90, label: "Second verse, live" } };

  it("resets how sure of the work and clears its versions and variant ticks when the work is cleared", () => {
    const base = draftOfData(show({ details: versioned, variantTicks: [tick] }));
    const cleared = setWork(base, SET, KEY, null);
    expect(row(cleared).values).toMatchObject({ workId: null, workCertainty: "CONFIRMED", wordsVersion: null, tuneVersion: null });
    expect(row(cleared).lyrics?.ticks).toEqual([expect.objectContaining({ id: 80, removed: true })]);
    const edits = changesOf(base, cleared).flatMap((change) => change.edits);
    expect(edits).toContainEqual(expect.objectContaining({ type: "Segment", fields: { workId: null, workCertainty: "CONFIRMED", wordsVersionId: null, tuneVersionId: null } }));
    expect(edits).toContainEqual(expect.objectContaining({ op: "delete", type: "SegmentVariant", id: 80 }));
  });

  it("does the same when another work is picked, and nothing when the same work is picked again", () => {
    const base = draftOfData(show({ details: versioned }));
    expect(row(setWork(base, SET, KEY, { id: 5, label: "Other Song" })).values).toMatchObject({ workId: 5, workCertainty: "CONFIRMED", wordsVersion: null, tuneVersion: null });
    expect(changesOf(base, setWork(base, SET, KEY, { id: 4, label: "Song" }))).toEqual([]);
  });

  it("keeps the versions when the words or tune come from another work: they may be of that work", () => {
    const base = draftOfData(show({ details: { ...versioned, wordsFrom: { id: 7, label: "Old Ballad" } }, variantTicks: [tick] }));
    const moved = setWork(base, SET, KEY, { id: 5, label: "Other Song" });
    expect(row(moved).values).toMatchObject({ workCertainty: "CONFIRMED", wordsVersion: { id: 41, label: "Studio words" } });
    expect(row(moved).lyrics?.ticks).toEqual([expect.objectContaining({ id: 80, removed: false })]);
  });
});

describe("a draft kept before the opened row", () => {
  it("fills the missing fields from the stored segment, so nothing reads as changed", () => {
    const stored = draftOfData(show({ cutAtStart: true, details: editSegmentDetails({ playedCertainty: "PROBABLE" }) }));
    const { cutAtStart, playedCertainty, ...older } = row(stored).values;
    expect([cutAtStart, playedCertainty]).toEqual([true, "PROBABLE"]);
    const kept: DraftDoc = { ...stored, sets: [{ ...stored.sets[0], segments: [{ ...row(stored), values: { ...older, summary: "kept" } as never }] }] };
    const filled = fillSegmentValues(kept, stored);
    expect(row(filled).values).toMatchObject({ cutAtStart: true, playedCertainty: "PROBABLE", summary: "kept" });
    expect(changesOf(stored, filled).map((c) => c.lines)).toEqual([[{ field: "Summary", before: null, after: "kept" }]]);
  });
});
