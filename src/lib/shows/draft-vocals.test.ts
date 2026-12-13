import { describe, expect, it } from "vitest";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { inheritedAt } from "./draft-inherited";
import { addGuest, patchEntry, toggleAbsent } from "./draft-lineup";
import { addSinger, addVocal, clashesAsSaved, leadsOf, removeVocal, setVocalDelivery, setVocalRole, setVocalScope, typeVocalNote } from "./draft-vocals";
import type { EditLineupBand, EditSegment, ShowEditData } from "./edit-types";
import { chipsOf } from "./setlist-row";
import { editSegmentDetails, editShowExtras, leadAs } from "./test-objects";

const segment: EditSegment = {
  id: 30, rev: 1, sortKey: "a", number: "1", workId: 4, workTitle: "Song", delivery: null, extent: "COMPLETE", joinsNext: false, portionNote: null, summary: null,
  workDefaultDelivery: null, cutAtStart: false, cutAtEnd: false, hasGaps: false, details: editSegmentDetails(), lineup: [], vocals: [], portion: [], variantTicks: [], renditions: [], attached: [], pageText: "", publicMark: true,
};
const bands: EditLineupBand[] = [{ id: 5, label: "Band", members: [{ personId: 1, name: "Ann Member", instruments: [], instrumentIds: [] }, { personId: 2, name: "Ben Member", instruments: [], instrumentIds: [] }] }];
const show = (over: Partial<EditSegment> = {}, lineup: ShowEditData["lineup"] = []): ShowEditData => ({
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: { id: 5, label: "Band" }, status: "TOOK_PLACE",
  bill: [], lineup, lineupBands: bands, instruments: [],
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [{ ...segment, ...over }] }],
  setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: null, publicHref: null, legacy: null,
  ...editShowExtras(),
});
/** A stored entry of the whole row, with the row's delivery. */
const WHOLE_ROW = { delivery: null, passage: null, scopeNote: null };
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }]);
const memberIds = new Set([1, 2]);
const SEG = "seg-30";
const open = () => draftOfData(show());

describe("the inherited lineup of a song, from the draft", () => {
  it("is the band's members less the show's absences, plus the show's and the set's guests", () => {
    const stored = (id: number, personId: number, personName: string, absent: boolean) => ({ id, rev: 1, personId, personName, absent, sings: false, certainty: "CONFIRMED", instruments: [] });
    const doc = draftOfData(show({}, [stored(70, 1, "Ann Member", true), stored(71, 3, "Cy Guest", false)]));
    const withSet = addGuest(doc, "set-20", { id: 4, label: "Di Guest" }, []);
    expect(inheritedAt(withSet, bands, "set-20").map((p) => p.name)).toEqual(["Ben Member", "Cy Guest", "Di Guest"]);
  });
});

describe("the chips of who played and sang", () => {
  it("shows nothing for the plain lineup", () => {
    expect(chipsOf(open().sets[0].segments[0], memberIds)).toEqual([]);
  });

  it("shows only the exceptions: a guest, a guest who sings, a member not on the song, a lead vocal", () => {
    let doc = toggleAbsent(open(), SEG, { id: 2, label: "Ben Member" });
    doc = addGuest(doc, SEG, { id: 9, label: "Gus Guest" }, []);
    doc = patchEntry(doc, SEG, "lu-new2", { sings: true });
    doc = leadAs(doc, SEG, { id: 8, label: "Sue Singer" });
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual(["+ Gus Guest", "Gus Guest sings", "− Ben Member", "lead: Sue Singer"]);
  });

  it("calls a band member's entry a member, not a guest, and drops a taken-back lead", () => {
    let doc = addGuest(open(), SEG, { id: 1, label: "Ann Member" }, []);
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual([]);
    doc = leadAs(doc, SEG, { id: 8, label: "Sue Singer" });
    doc = leadAs(doc, SEG, null);
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual([]);
  });

  it("says 'unknown' for a stored lead singer who is not known", () => {
    const doc = draftOfData(show({ vocals: [{ id: 5, rev: 1, personId: null, personName: null, role: "LEAD", ...WHOLE_ROW }] }));
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual(["lead: unknown"]);
  });
});

describe("the vocal entries of a song in the draft", () => {
  it("makes no entry for a blank lead, and one for a person", () => {
    const base = open();
    expect(leadsOf(base.sets[0].segments[0])).toEqual([]);
    expect(build(base, leadAs(base, SEG, null))).toEqual([]);
    const [created] = build(base, leadAs(base, SEG, { id: 8, label: "Sue Singer" }));
    expect(created).toMatchObject({ kind: "new", edits: [{ op: "create", type: "VocalEntry", fields: { segmentId: 30, personId: 8, role: "LEAD" } }] });
    expect(created.needs).toEqual([]);
  });

  it("changes, then removes, a stored lead; harmony and backing are separate entries", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW }] }));
    // Another person: the old entry goes with what hangs from it, and a new entry is made (HSA-352).
    const swapped = build(base, leadAs(base, SEG, { id: 9, label: "Gus Guest" }));
    expect(swapped.map((c) => c.kind).sort()).toEqual(["new", "removed"]);
    expect(swapped.find((c) => c.kind === "removed")).toMatchObject({ edits: [{ op: "delete", type: "VocalEntry", id: 5, rev: 2, withParts: true }] });
    expect(swapped.find((c) => c.kind === "new")).toMatchObject({ edits: [{ op: "create", type: "VocalEntry", fields: { personId: 9, role: "LEAD" } }] });
    // The same person again changes nothing; a role change is still an update.
    expect(build(base, leadAs(base, SEG, { id: 8, label: "Sue Singer" }))).toEqual([]);
    const [changed] = build(base, setVocalRole(base, SEG, "vo-5", "HARMONY"));
    expect(changed).toMatchObject({ kind: "changed", edits: [{ op: "update", type: "VocalEntry", id: 5, rev: 2, fields: { role: "HARMONY" } }] });
    const [gone] = build(base, leadAs(base, SEG, null));
    expect(gone).toMatchObject({ kind: "removed", edits: [{ op: "delete", type: "VocalEntry", id: 5, rev: 2, withParts: true }] });
    expect(build(base, leadAs(leadAs(base, SEG, null), SEG, { id: 8, label: "Sue Singer" }))).toEqual([]);
    const backing = addVocal(base, SEG, { id: 7, label: "Pat Harmony" }, "BACKING");
    expect(build(base, backing)).toMatchObject([{ kind: "new", title: "Backing of \"Song\" (set 1): Pat Harmony", edits: [{ fields: { role: "BACKING", personId: 7 } }] }]);
    expect(build(base, removeVocal(backing, SEG, "vo-new1"))).toEqual([]);
  });

  it("picking another lead and then the stored one again is no change (HSA-352)", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW }] }));
    const [sue, gus, pat] = [{ id: 8, label: "Sue Singer" }, { id: 9, label: "Gus Guest" }, { id: 7, label: "Pat Harmony" }];
    expect(build(base, leadAs(leadAs(base, SEG, gus), SEG, sue))).toEqual([]);
    expect(build(base, leadAs(leadAs(leadAs(leadAs(base, SEG, gus), SEG, pat), SEG, sue), SEG, sue))).toEqual([]);
    const back = leadAs(leadAs(leadAs(base, SEG, gus), SEG, pat), SEG, sue);
    expect(build(base, back)).toEqual([]);
    expect(back.sets[0].segments[0].vocals).toHaveLength(1);
    // Another person at the end: still one removal and one creation.
    const other = build(base, leadAs(leadAs(base, SEG, gus), SEG, pat));
    expect(other.map((c) => c.kind).sort()).toEqual(["new", "removed"]);
    expect(other.find((c) => c.kind === "new")).toMatchObject({ edits: [{ fields: { personId: 7 } }] });
  });

  it("removing the lead, adding another, removing that one and adding the first again is no change (HSA-353)", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW }] }));
    const [sue, gus] = [{ id: 8, label: "Sue Singer" }, { id: 9, label: "Gus Guest" }];
    const take = (doc: DraftDoc, person: typeof sue | null, role = "LEAD") => {
      const out = addSinger(doc, SEG, person, role);
      if ("refusal" in out) throw new Error(out.refusal);
      return out.doc;
    };
    let doc = removeVocal(base, SEG, "vo-5");
    doc = take(doc, gus);
    doc = removeVocal(doc, SEG, "vo-new1");
    doc = take(doc, sue);
    expect(build(base, doc)).toEqual([]);
    expect(doc.sets[0].segments[0].vocals).toHaveLength(1);
    expect(doc.sets[0].segments[0].vocals?.[0]).toMatchObject({ key: "vo-5", removed: false });
    // A removed stored singer who is not known comes back the same way.
    const unknown = draftOfData(show({ vocals: [{ id: 6, rev: 1, personId: null, personName: null, role: "BACKING", ...WHOLE_ROW }] }));
    expect(build(unknown, take(removeVocal(unknown, SEG, "vo-6"), null, "BACKING"))).toEqual([]);
  });

  it("refuses a repeat of the same person, role and scope when a removed entry is added or kept again", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW }] }));
    const withSue = addVocal(removeVocal(base, SEG, "vo-5"), SEG, { id: 8, label: "Sue Singer" }, "LEAD");
    expect(addSinger(withSue, SEG, { id: 8, label: "Sue Singer" }, "LEAD")).toMatchObject({ refusal: expect.stringContaining("already in the vocals") });
    expect(removeVocal(withSue, SEG, "vo-5", false)).toBe(withSue);
    // Another role of the same person is fine, and so is another lead of the whole row (item 157).
    expect(addSinger(withSue, SEG, { id: 8, label: "Sue Singer" }, "HARMONY")).toHaveProperty("doc");
    expect(addSinger(withSue, SEG, { id: 9, label: "Gus Guest" }, "LEAD")).toHaveProperty("doc");
    expect(removeVocal(removeVocal(base, SEG, "vo-5"), SEG, "vo-5", false).sets[0].segments[0].vocals?.[0].removed).toBe(false);
  });

  it("counts a saved empty description as the whole row, but not while the box is open (HSA-353)", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW }, { id: 6, rev: 1, personId: 8, personName: "Sue Singer", role: "HARMONY", ...WHOLE_ROW }] }));
    // The harmony can be a lead while its description box is open, empty or blank; a blurred empty box then repeats the first.
    const described = setVocalScope(base, SEG, "vo-6", { note: "  " });
    const lead = setVocalRole(described, SEG, "vo-6", "LEAD");
    expect(lead).not.toBe(described);
    expect(clashesAsSaved(lead, SEG, "vo-6")).toBe(true);
    // With text, it is part of the song and does not repeat.
    const text = setVocalScope(lead, SEG, "vo-6", { note: "last chorus" });
    expect(clashesAsSaved(text, SEG, "vo-6")).toBe(false);
    // Clearing the box to retype it is allowed on each key, and the retyped text does not repeat.
    const cleared = setVocalScope(text, SEG, "vo-6", { note: "" });
    expect(cleared).not.toBe(text);
    expect(clashesAsSaved(setVocalScope(cleared, SEG, "vo-6", { note: "l" }), SEG, "vo-6")).toBe(false);
    // A lead of one passage may switch to "A description" (an empty note); back to the whole row is refused.
    const onPassage = setVocalScope(lead, SEG, "vo-6", { passage: { id: 42, label: "bridge" } });
    const switched = setVocalScope(onPassage, SEG, "vo-6", { note: "" });
    expect(switched).not.toBe(onPassage);
    expect(setVocalScope(switched, SEG, "vo-6", null)).toBe(switched);
  });

  it("keeps every keystroke of a description, even one that matches another entry's for a moment (HSA-459)", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW, scopeNote: "last chorus" }, { id: 6, rev: 1, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW, scopeNote: "last chorus onl" }] }));
    // Typing "last chorus only" passes through "last chorus": the box keeps the text, and blur says it repeats.
    const back = typeVocalNote(base, SEG, "vo-6", "last chorus");
    expect(back).not.toBe(base);
    expect(clashesAsSaved(back, SEG, "vo-6")).toBe(true);
    const done = typeVocalNote(back, SEG, "vo-6", "last chorus only");
    expect(clashesAsSaved(done, SEG, "vo-6")).toBe(false);
  });

  it("adds a singer who is not known, as any role, and saves the entry with no person (HSA-353)", () => {
    const base = open();
    const [created] = build(base, addVocal(base, SEG, null, "BACKING"));
    expect(created).toMatchObject({ kind: "new", title: "Backing of \"Song\" (set 1): Unknown singer", edits: [{ op: "create", type: "VocalEntry", fields: { segmentId: 30, personId: null, role: "BACKING" } }] });
    expect(created.edits[0]).not.toHaveProperty("fields.passageId");
    expect(created.lines).toEqual([
      { field: "Role", before: null, after: "Backing" },
      { field: "Person", before: null, after: "Unknown singer" },
      { field: "Scope", before: null, after: "whole row" },
      { field: "Delivery", before: null, after: "as the row" },
    ]);
  });

  it("sets, changes and removes a singer's passage, description and delivery (HSA-353)", () => {
    const base = draftOfData(show({ vocals: [{ id: 6, rev: 3, personId: 7, personName: "Pat Harmony", role: "HARMONY", ...WHOLE_ROW }] }));
    const chorus = { id: 41, label: "chorus" };
    let work = setVocalScope(base, SEG, "vo-6", { passage: chorus });
    work = setVocalDelivery(work, SEG, "vo-6", "SPOKEN");
    const [changed] = build(base, work);
    expect(changed).toMatchObject({ kind: "changed", title: "Harmony of \"Song\" (set 1): Pat Harmony (passage: chorus)", edits: [{ op: "update", type: "VocalEntry", id: 6, rev: 3, fields: { passageId: 41, delivery: "SPOKEN" } }] });
    expect(changed.lines).toEqual([
      { field: "Scope", before: "whole row", after: "passage: chorus" },
      { field: "Delivery", before: "as the row", after: "spoken" },
    ]);
    // A description clears the passage; the save gets it trimmed.
    const described = setVocalScope(work, SEG, "vo-6", { note: "  last chorus only " });
    expect(build(base, described)[0].edits[0]).toMatchObject({ fields: { scopeNote: "last chorus only", delivery: "SPOKEN" } });
    expect(build(base, described)[0].edits[0]).not.toHaveProperty("fields.passageId");
    // An empty description, the whole row and the row's delivery again: no change.
    expect(build(base, setVocalDelivery(setVocalScope(described, SEG, "vo-6", { note: " " }), SEG, "vo-6", null))).toEqual([]);
    expect(build(base, setVocalDelivery(setVocalScope(described, SEG, "vo-6", null), SEG, "vo-6", null))).toEqual([]);

    // A stored entry of a passage loads as one, and goes back to the whole row.
    const stored = draftOfData(show({ vocals: [{ id: 6, rev: 3, personId: 7, personName: "Pat Harmony", role: "HARMONY", delivery: "PLAYED", passage: chorus, scopeNote: null }] }));
    const [whole] = build(stored, setVocalDelivery(setVocalScope(stored, SEG, "vo-6", null), SEG, "vo-6", null));
    expect(whole.edits[0]).toMatchObject({ fields: { passageId: null, delivery: null } });
  });

  it("allows several leads of the whole row, and a lead for each of two passages (item 157)", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 1, personId: 8, personName: "Sue Singer", role: "LEAD", ...WHOLE_ROW }] }));
    let work = addVocal(base, SEG, { id: 9, label: "Gus Guest" }, "HARMONY");
    work = setVocalRole(work, SEG, "vo-new1", "LEAD");
    expect(leadsOf(work.sets[0].segments[0]).map((v) => v.personLabel)).toEqual(["Sue Singer", "Gus Guest"]);
    expect(build(base, work)).toMatchObject([{ kind: "new", edits: [{ fields: { personId: 9, role: "LEAD" } }] }]);
    // Each of two singers leads a passage of their own.
    let parts = setVocalScope(work, SEG, "vo-new1", { passage: { id: 42, label: "bridge" } });
    parts = setVocalScope(parts, SEG, "vo-5", { passage: { id: 43, label: "verse" } });
    expect(leadsOf(parts.sets[0].segments[0])).toEqual([]);
    expect(chipsOf(parts.sets[0].segments[0], memberIds)).toEqual(["lead: Sue Singer (passage: verse)", "lead: Gus Guest (passage: bridge)"]);
  });

  it("writes a segment's own guest with the segment's ID", () => {
    const base = open();
    const [entry] = build(base, addGuest(base, SEG, { id: 9, label: "Gus Guest" }, []));
    expect(entry.edits[0]).toMatchObject({ fields: { segmentId: 30, personId: 9 } });
    expect(entry.title).toBe("Also on \"Song\" (set 1): Gus Guest");
  });
});
