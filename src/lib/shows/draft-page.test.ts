import { describe, expect, it } from "vitest";
import { draftOfData, type DraftDoc, type DraftSet } from "./draft";
import { buildChanges } from "./draft-changes";
import { fillSegmentValues, fillSetFields, patchValues } from "./draft-details";
import { addSegment, addSet, patchSet } from "./draft-ops";
import { BLANK_SEGMENT, type SegmentDraft, type ShowDraft } from "./edit-edits";
import type { EditSegment, EditSet, ShowEditData } from "./edit-types";
import { editSegment, editShowExtras } from "./test-objects";

// HSA-351: the record footer of the show, a set and a segment: its page text and public mark.
// Invented data only.

const SET_TYPES = [{ id: 1, label: "Set" }];
const storedSet = (over: Partial<EditSet> = {}, segment: Partial<EditSegment> = {}): EditSet => ({
  id: 20, rev: 3, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [],
  segments: [editSegment(segment)],
  ...over,
});
const show = (set: EditSet = storedSet()): ShowEditData => ({
  id: 1, rev: 4, title: "Show", year: 1980, month: 2, day: 4, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: null, status: "TOOK_PLACE",
  bill: [], lineup: [], lineupBands: [], instruments: [], sets: [set], setTypes: SET_TYPES, incompleteReasons: [], defaultWorkKindId: 1, publicHref: null, legacy: null,
  ...editShowExtras(),
});
const changesOf = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, SET_TYPES, 1);
const editShow = (doc: DraftDoc, patch: Partial<ShowDraft>): DraftDoc => ({ ...doc, show: { ...doc.show, fields: { ...doc.show.fields, ...patch } } });
const editRow = (doc: DraftDoc, patch: Partial<SegmentDraft>) => patchValues(doc, "set-20", "seg-30", patch);
const only = (base: DraftDoc, work: DraftDoc) => {
  const changes = changesOf(base, work);
  expect(changes).toHaveLength(1);
  expect(changes[0].error).toBeUndefined();
  return changes[0];
};

describe("the show's record footer", () => {
  it("sets and clears the page text; the review lists it", () => {
    const base = draftOfData(show());
    expect(base.show.fields.pageText).toBe("");
    const set = only(base, editShow(base, { pageText: "  Read **this** first.\n" }));
    expect(set.edits).toEqual([{ op: "update", type: "Show", id: 1, rev: 4, fields: { pageText: "Read **this** first." } }]);
    expect(set.lines).toEqual([{ field: "Page text", before: null, after: "Read **this** first." }]);
    const stored = draftOfData({ ...show(), ...editShowExtras({ pageText: "Old words." }) });
    expect(only(stored, editShow(stored, { pageText: " " })).edits[0].fields).toEqual({ pageText: null });
    expect(changesOf(stored, editShow(stored, { pageText: "Old words." }))).toEqual([]);
  });
});

describe("a set's record footer", () => {
  it("opens with the stored values and writes only what changed", () => {
    const base = draftOfData(show(storedSet({ pageText: "About set 1.", publicMark: false })));
    expect(base.sets[0]).toMatchObject({ pageText: "About set 1.", publicMark: false });
    const change = only(base, patchSet(base, "set-20", { publicMark: true }));
    expect(change.edits).toEqual([{ op: "update", type: "Set", id: 20, rev: 3, fields: { isPublic: true } }]);
    expect(change.lines).toEqual([{ field: "Who sees it", before: "Private", after: "Public" }]);
    const cleared = only(base, patchSet(base, "set-20", { pageText: "" }));
    expect(cleared.edits[0].fields).toEqual({ pageText: null });
    expect(cleared.lines).toEqual([{ field: "Page text", before: "About set 1.", after: null }]);
  });

  it("a new set writes the footer only when it differs from a new record's", () => {
    const base = draftOfData(show());
    const plain = addSet(base, 1);
    expect(changesOf(base, plain)[0].edits[0].fields).toEqual({ showId: 1, position: 2, setTypeId: 1 });
    const key = plain.sets[1].key;
    const marked = patchSet(plain, key, { publicMark: false, pageText: "A set with words." });
    const change = changesOf(base, marked)[0];
    expect(change.edits[0].fields).toEqual({ showId: 1, position: 2, setTypeId: 1, pageText: "A set with words.", isPublic: false });
    expect(change.lines).toEqual([
      { field: "Set type", before: null, after: "Set" },
      { field: "Page text", before: null, after: "A set with words." },
      { field: "Who sees it", before: null, after: "Private" },
    ]);
  });

  it("a draft kept before the footer opens with the stored set's values, so nothing reads as changed", () => {
    const stored = draftOfData(show(storedSet({ pageText: "Kept words.", publicMark: false })));
    const strip = (set: DraftSet) => Object.fromEntries(Object.entries(set).filter(([name]) => name !== "pageText" && name !== "publicMark")) as unknown as DraftSet;
    const old = { ...stored, sets: stored.sets.map(strip) };
    const filled = fillSetFields(old, stored);
    expect(filled.sets[0]).toMatchObject({ pageText: "Kept words.", publicMark: false });
    expect(changesOf(stored, filled)).toEqual([]);
  });
});

describe("a segment's record footer", () => {
  it("sets the page text and makes the row private, as one update", () => {
    const base = draftOfData(show());
    expect(base.sets[0].segments[0].values).toMatchObject({ pageText: "", publicMark: true });
    const change = only(base, editRow(base, { pageText: "Why this one matters.", publicMark: false }));
    expect(change.edits).toEqual([{ op: "update", type: "Segment", id: 30, rev: 1, fields: { pageText: "Why this one matters.", isPublic: false } }]);
    expect(change.lines).toEqual([
      { field: "Page text", before: null, after: "Why this one matters." },
      { field: "Who sees it", before: "Public", after: "Private" },
    ]);
  });

  it("clears a stored page text and makes the row public again", () => {
    const base = draftOfData(show(storedSet({}, { pageText: "Stored words.", publicMark: false })));
    expect(only(base, editRow(base, { pageText: "", publicMark: true })).edits[0].fields).toEqual({ pageText: null, isPublic: true });
  });

  it("a new row names neither field unless it differs from a new record's", () => {
    const base = draftOfData(show());
    const plain = addSegment(base, "set-20", { kind: "end" }, { ...BLANK_SEGMENT, workId: 4 }, "Song");
    const create = (doc: DraftDoc) => changesOf(base, doc).find((c) => c.kind === "new")!.edits[0].fields!;
    expect(create(plain)).not.toHaveProperty("isPublic");
    expect(create(plain)).not.toHaveProperty("pageText");
    const key = plain.sets[0].segments[1].key;
    const marked = patchValues(plain, "set-20", key, { publicMark: false, pageText: "New row words." });
    expect(create(marked)).toMatchObject({ isPublic: false, pageText: "New row words." });
  });

  it("a draft kept before the footer opens with the stored segment's values", () => {
    const stored = draftOfData(show(storedSet({}, { pageText: "Row words.", publicMark: false })));
    const strip = (doc: DraftDoc): DraftDoc => ({
      ...doc,
      sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map((s) => ({ ...s, values: Object.fromEntries(Object.entries(s.values).filter(([name]) => name !== "pageText" && name !== "publicMark")) as SegmentDraft })) })),
    });
    const filled = fillSegmentValues(strip(stored), stored);
    expect(filled.sets[0].segments[0].values).toMatchObject({ pageText: "Row words.", publicMark: false });
    expect(changesOf(stored, filled)).toEqual([]);
  });
});
